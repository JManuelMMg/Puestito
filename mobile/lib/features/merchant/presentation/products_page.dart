import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../../../../core/api/puestito_api.dart';
import '../../../../core/theme/app_theme.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';
import 'export_csv.dart';

/// Catálogo de productos del puesto: listado, búsqueda, alta/edición
/// y cambio de disponibilidad. Precios y stock se gestionan en el backend.
class ProductsPage extends StatefulWidget {
  const ProductsPage({super.key});

  @override
  State<ProductsPage> createState() => _ProductsPageState();
}

class _ProductsPageState extends State<ProductsPage> {
  final _repo = MerchantRepository();
  final _searchController = TextEditingController();
  List<ProductItem> _products = [];
  List<StallInfo> _stalls = [];
  PuestitoUser? _user;
  String? _stallId;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _init();
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _init() async {
    try {
      final userJson = await PuestitoApi.currentUser();
      if (userJson != null) _user = PuestitoUser.fromJson(userJson);
      final dash = await _repo.dashboard();
      _stalls = dash.stalls;
      var selected = await PuestitoApi.selectedStallId();
      if (selected == null || !_stalls.any((s) => s.id == selected)) {
        selected = _stalls.isNotEmpty ? _stalls.first.id : null;
        if (selected != null) await PuestitoApi.selectStall(selected);
      }
      _stallId = selected;
      await _load();
    } catch (e) {
      _error = e.toString();
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _load({String? q}) async {
    if (_stallId == null) return;
    setState(() => _loading = true);
    try {
      final products = await _repo.products(stallId: _stallId, q: q);
      if (mounted) {
        setState(() {
          _products = products;
          _loading = false;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = e.toString();
          _loading = false;
        });
      }
    }
  }

  Future<void> _editProduct([ProductItem? product]) async {
    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _ProductFormSheet(
        product: product,
        stallId: _stallId!,
        repository: _repo,
      ),
    );
    if (saved == true) _load(q: _searchController.text.trim().isEmpty ? null : _searchController.text.trim());
  }

  Future<void> _delete(ProductItem p) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Eliminar producto'),
        content: Text('¿Eliminar "${p.name}"? Esta acción no se puede deshacer.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: Colors.red),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Eliminar'),
          ),
        ],
      ),
    );
    if (confirm != true) return;
    try {
      await _repo.deleteProduct(p.id);
      _load(q: _searchController.text.trim().isEmpty ? null : _searchController.text.trim());
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final canWrite = _user?.hasPermission('product:write') ?? false;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Productos'),
        actions: [
          IconButton(
            onPressed: () => shareCsvExport(
              context,
              _repo,
              'products',
              stallId: _stallId,
              subject: 'Productos Puestito',
            ),
            icon: const Icon(Icons.ios_share),
            tooltip: 'Exportar CSV',
          ),
        ],
      ),
      floatingActionButton: canWrite
          ? FloatingActionButton.extended(
              onPressed: () => _editProduct(),
              icon: const Icon(Icons.add),
              label: const Text('Nuevo'),
            )
          : null,
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
            child: Row(
              children: [
                if (_stalls.length > 1)
                  Expanded(
                    flex: 2,
                    child: DropdownButtonFormField<String>(
                      initialValue: _stallId,
                      decoration: const InputDecoration(
                        labelText: 'Puesto',
                        border: OutlineInputBorder(),
                        isDense: true,
                      ),
                      items: _stalls
                          .map((s) => DropdownMenuItem(value: s.id, child: Text(s.label)))
                          .toList(),
                      onChanged: (v) async {
                        if (v == null) return;
                        await PuestitoApi.selectStall(v);
                        setState(() => _stallId = v);
                        _load();
                      },
                    ),
                  ),
                if (_stalls.length > 1) const SizedBox(width: 12),
                Expanded(
                  flex: 3,
                  child: TextField(
                    controller: _searchController,
                    decoration: InputDecoration(
                      hintText: 'Buscar…',
                      prefixIcon: const Icon(Icons.search),
                      filled: true,
                      fillColor: isDark ? AppColors.neutral800 : AppColors.white,
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide.none),
                      isDense: true,
                      contentPadding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                    onSubmitted: (v) => _load(q: v.trim().isEmpty ? null : v.trim()),
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _error != null
                    ? Center(child: Text(_error!))
                    : _products.isEmpty
                        ? const Center(child: Text('Sin productos'))
                        : ListView.separated(
                            padding: const EdgeInsets.fromLTRB(16, 0, 16, 90),
                            itemCount: _products.length,
                            separatorBuilder: (_, _) => const SizedBox(height: 8),
                            itemBuilder: (_, i) => _ProductTile(
                              product: _products[i],
                              canWrite: canWrite,
                              onEdit: () => _editProduct(_products[i]),
                              onDelete: () => _delete(_products[i]),
                            ),
                          ),
          ),
        ],
      ),
    );
  }
}

class _ProductTile extends StatelessWidget {
  final ProductItem product;
  final bool canWrite;
  final VoidCallback onEdit;
  final VoidCallback onDelete;

  const _ProductTile({
    required this.product,
    required this.canWrite,
    required this.onEdit,
    required this.onDelete,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Card(
      color: isDark ? AppColors.neutral800 : AppColors.white,
      child: ListTile(
        leading: ClipRRect(
          borderRadius: BorderRadius.circular(8),
          child: product.imageUrl != null && product.imageUrl!.isNotEmpty
              ? CachedNetworkImage(
                  imageUrl: product.imageUrl!,
                  width: 48,
                  height: 48,
                  fit: BoxFit.cover,
                  errorWidget: (_, _, _) => _icon(),
                )
              : _icon(),
        ),
        title: Text(product.name, maxLines: 1, overflow: TextOverflow.ellipsis),
        subtitle: Text(
          '\$${product.effectivePrice.toStringAsFixed(2)}'
          '${product.promoPrice != null ? ' (promo \$${product.price.toStringAsFixed(2)})' : ''}'
          ' · ${product.trackStock ? 'Exist. ${product.available.toStringAsFixed(0)}' : 'Sin control'}'
          '${product.sku != null ? ' · ${product.sku}' : ''}',
          style: TextStyle(fontSize: 12, color: isDark ? AppColors.neutral400 : AppColors.neutral500),
        ),
        trailing: canWrite
            ? PopupMenuButton<String>(
                onSelected: (v) {
                  if (v == 'edit') onEdit();
                  if (v == 'delete') onDelete();
                },
                itemBuilder: (_) => const [
                  PopupMenuItem(value: 'edit', child: Text('Editar')),
                  PopupMenuItem(value: 'delete', child: Text('Eliminar')),
                ],
              )
            : product.lowStock
                ? const Icon(Icons.warning_amber, color: Colors.orange)
                : null,
        onTap: canWrite ? onEdit : null,
      ),
    );
  }

  Widget _icon() => Container(
        width: 48,
        height: 48,
        color: AppColors.primary500.withValues(alpha: 0.1),
        child: const Icon(Icons.inventory_2_outlined, color: AppColors.primary500),
      );
}

/// Formulario de alta/edición de producto (bottom sheet).
class _ProductFormSheet extends StatefulWidget {
  final ProductItem? product;
  final String stallId;
  final MerchantRepository repository;

  const _ProductFormSheet({required this.stallId, required this.repository, this.product});

  @override
  State<_ProductFormSheet> createState() => _ProductFormSheetState();
}

class _ProductFormSheetState extends State<_ProductFormSheet> {
  final _formKey = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.product?.name ?? '');
  late final _description = TextEditingController(text: widget.product?.description ?? '');
  late final _sku = TextEditingController(text: widget.product?.sku ?? '');
  late final _price = TextEditingController(text: widget.product?.price.toStringAsFixed(2) ?? '');
  late final _promoPrice = TextEditingController(
    text: widget.product?.promoPrice?.toStringAsFixed(2) ?? '',
  );
  late final _stock = TextEditingController(
    text: widget.product == null ? '' : widget.product!.available.toStringAsFixed(0),
  );
  late String _unit = widget.product?.unit ?? 'PIECE';
  late bool _trackStock = widget.product?.trackStock ?? true;
  bool _busy = false;

  static const _units = {
    'PIECE': 'Pieza',
    'KILOGRAM': 'Kilogramo',
    'GRAM': 'Gramo',
    'LITER': 'Litro',
    'PACKAGE': 'Paquete',
    'BOX': 'Caja',
    'DOZEN': 'Docena',
  };

  @override
  void dispose() {
    _name.dispose();
    _description.dispose();
    _sku.dispose();
    _price.dispose();
    _promoPrice.dispose();
    _stock.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() => _busy = true);
    try {
      final price = double.parse(_price.text);
      final promo = _promoPrice.text.trim().isEmpty ? null : double.parse(_promoPrice.text);
      if (widget.product == null) {
        await widget.repository.createProduct({
          'stallId': widget.stallId,
          'name': _name.text.trim(),
          'description': _description.text.trim().isEmpty ? null : _description.text.trim(),
          'sku': _sku.text.trim().isEmpty ? null : _sku.text.trim(),
          'price': price,
          'promoPrice': promo,
          'unit': _unit,
          'trackStock': _trackStock,
          if (_trackStock) 'initialStock': double.tryParse(_stock.text) ?? 0,
        });
      } else {
        await widget.repository.updateProduct(widget.product!.id, {
          'name': _name.text.trim(),
          'description': _description.text.trim().isEmpty ? null : _description.text.trim(),
          'sku': _sku.text.trim().isEmpty ? null : _sku.text.trim(),
          'price': price,
          'promoPrice': promo,
          'unit': _unit,
        });
        // Ajuste de stock se hace por inventario, no aquí.
      }
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(
        left: 20,
        right: 20,
        top: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      child: Form(
        key: _formKey,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(widget.product == null ? 'Nuevo producto' : 'Editar producto',
                  style: Theme.of(context).textTheme.titleLarge),
              const SizedBox(height: 16),
              TextFormField(
                controller: _name,
                decoration: const InputDecoration(labelText: 'Nombre', border: OutlineInputBorder()),
                validator: (v) => (v == null || v.trim().isEmpty) ? 'Requerido' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _description,
                decoration: const InputDecoration(labelText: 'Descripción', border: OutlineInputBorder()),
                maxLines: 2,
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: TextFormField(
                      controller: _sku,
                      decoration: const InputDecoration(labelText: 'SKU', border: OutlineInputBorder()),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: _unit,
                      decoration: const InputDecoration(labelText: 'Unidad', border: OutlineInputBorder()),
                      items: _units.entries
                          .map((e) => DropdownMenuItem(value: e.key, child: Text(e.value)))
                          .toList(),
                      onChanged: (v) => setState(() => _unit = v ?? 'PIECE'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: TextFormField(
                      controller: _price,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      decoration: const InputDecoration(labelText: 'Precio (\$)', border: OutlineInputBorder()),
                      validator: (v) => (double.tryParse(v ?? '') ?? -1) < 0 ? 'Inválido' : null,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: TextFormField(
                      controller: _promoPrice,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      decoration: const InputDecoration(labelText: 'Promo (\$, opcional)', border: OutlineInputBorder()),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Controlar inventario'),
                value: _trackStock,
                onChanged: (v) => setState(() => _trackStock = v),
              ),
              if (_trackStock && widget.product == null)
                TextFormField(
                  controller: _stock,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  decoration: const InputDecoration(labelText: 'Stock inicial', border: OutlineInputBorder()),
                ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _busy ? null : _save,
                style: FilledButton.styleFrom(
                  backgroundColor: AppColors.primary500,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
                child: _busy
                    ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : Text(widget.product == null ? 'Crear producto' : 'Guardar cambios'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
