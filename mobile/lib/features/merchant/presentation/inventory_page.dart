import 'package:flutter/material.dart';
import '../../../../core/api/puestito_api.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_form_field.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';

/// Inventario del puesto — Figma `Puestito · Inventario` (node 68:3).
class InventoryPage extends StatefulWidget {
  final bool embedded;

  const InventoryPage({super.key, this.embedded = false});

  @override
  State<InventoryPage> createState() => _InventoryPageState();
}

class _InventoryPageState extends State<InventoryPage> {
  final _repo = MerchantRepository();
  final _searchCtrl = TextEditingController();
  List<InventoryItem> _items = [];
  String? _stallId;
  bool _loading = true;
  String _filter = 'Todos';
  String? _error;

  @override
  void initState() {
    super.initState();
    _init();
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _init() async {
    try {
      _stallId = await PuestitoApi.selectedStallId();
      await _load();
    } catch (e) {
      _error = e.toString();
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final items = await _repo.inventory(stallId: _stallId);
      if (mounted) {
        setState(() {
          _items = items;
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

  Future<void> _movement(InventoryItem item) async {
    final p = PuestitoPalette.of(context);
    final type = await showModalBottomSheet<String>(
      context: context,
      backgroundColor: p.bgSurface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: p.separator,
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              const SizedBox(height: 14),
              Text(item.name, style: PuestitoText.title3(ctx)),
              const SizedBox(height: 4),
              Text(
                'Disponible: ${item.available.toStringAsFixed(0)} ${item.unit}',
                style: PuestitoText.subhead(ctx),
              ),
              const SizedBox(height: 14),
              ListTile(
                leading: CircleAvatar(
                  backgroundColor: p.fillOlivaTint,
                  child: Icon(Icons.add_rounded, color: p.textOliva),
                ),
                title: Text('Entrada de inventario',
                    style: PuestitoText.headline(ctx)),
                subtitle: Text('Registrar mercancía recibida',
                    style: PuestitoText.footnote(ctx)),
                onTap: () => Navigator.pop(ctx, 'ENTRY'),
              ),
              ListTile(
                leading: CircleAvatar(
                  backgroundColor: p.fillMostazaTint,
                  child:
                      Icon(Icons.remove_rounded, color: p.textMostaza),
                ),
                title: Text('Salida / ajuste negativo',
                    style: PuestitoText.headline(ctx)),
                onTap: () => Navigator.pop(ctx, 'EXIT'),
              ),
              ListTile(
                leading: CircleAvatar(
                  backgroundColor: p.fillTalaveraTint,
                  child: Icon(Icons.tune_rounded, color: p.labelPrimary),
                ),
                title: Text('Ajuste de inventario',
                    style: PuestitoText.headline(ctx)),
                onTap: () => Navigator.pop(ctx, 'ADJUSTMENT'),
              ),
              ListTile(
                leading: CircleAvatar(
                  backgroundColor: p.fillErrorTint,
                  child: Icon(Icons.delete_outline_rounded,
                      color: p.statusError),
                ),
                title: Text('Registrar merma',
                    style: PuestitoText.headline(ctx)),
                subtitle: Text('Producto dañado o caducado',
                    style: PuestitoText.footnote(ctx)),
                onTap: () => Navigator.pop(ctx, 'MERMA'),
              ),
            ],
          ),
        ),
      ),
    );
    if (type == null || !mounted) return;

    final qtyController = TextEditingController();
    final reasonController = TextEditingController();
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: p.bgSurface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(
          20,
          16,
          20,
          MediaQuery.of(ctx).viewInsets.bottom + 24,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Movimiento · ${item.name}', style: PuestitoText.title3(ctx)),
            const SizedBox(height: 16),
            PuestitoFormField(
              label: 'Cantidad (${item.unit})',
              hintText: '0',
              controller: qtyController,
              keyboardType:
                  const TextInputType.numberWithOptions(decimal: true),
            ),
            const SizedBox(height: 14),
            PuestitoFormField(
              label: 'Motivo (opcional)',
              hintText: 'Ej. Compra en central de abasto',
              controller: reasonController,
            ),
            const SizedBox(height: 20),
            PuestitoPrimaryButton(
              label: 'Guardar movimiento',
              onPressed: () => Navigator.pop(ctx, true),
            ),
          ],
        ),
      ),
    );
    if (ok != true) return;
    final qty = double.tryParse(qtyController.text);
    if (qty == null || qty <= 0) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Cantidad inválida')),
        );
      }
      return;
    }
    try {
      await _repo.inventoryMovement(
        productId: item.productId,
        type: type,
        quantity: qty,
        reason: reasonController.text.trim().isEmpty
            ? null
            : reasonController.text.trim(),
      );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Inventario actualizado')),
        );
      }
      _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  List<InventoryItem> get _filteredItems {
    final query = _searchCtrl.text.trim().toLowerCase();
    return _items.where((i) {
      if (_filter == 'Poco inventario' && !i.lowStock) return false;
      if (_filter == 'Agotados' && i.available > 0) return false;
      if (query.isNotEmpty && !i.name.toLowerCase().contains(query)) {
        return false;
      }
      return true;
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final lowCount = _items.where((i) => i.lowStock).length;
    final visible = _filteredItems;

    return Scaffold(
      backgroundColor: p.bgCanvas,
      body: SafeArea(
        bottom: !widget.embedded,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
              child: PuestitoTopBar(
                showWordmark: widget.embedded,
                trailing: [
                  PuestitoIconWell(
                    icon: Icons.refresh_rounded,
                    tooltip: 'Actualizar',
                    onTap: _load,
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Inventario', style: PuestitoText.largeTitle(context)),
                  const SizedBox(height: 4),
                  Text(
                    '${_items.length} productos · $lowCount con poco inventario',
                    style: PuestitoText.callout(context),
                  ),
                  const SizedBox(height: 14),
                  PuestitoSearchField(
                    controller: _searchCtrl,
                    hintText: 'Buscar en inventario',
                    onChanged: (_) => setState(() {}),
                  ),
                  const SizedBox(height: 12),
                  SizedBox(
                    height: 38,
                    child: ListView(
                      scrollDirection: Axis.horizontal,
                      children: [
                        for (final f in const [
                          'Todos',
                          'Poco inventario',
                          'Agotados'
                        ]) ...[
                          PuestitoChip(
                            label: f,
                            selected: _filter == f,
                            onTap: () => setState(() => _filter = f),
                          ),
                          const SizedBox(width: 8),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            Expanded(
              child: _loading
                  ? const Center(child: CircularProgressIndicator())
                  : _error != null
                      ? PuestitoStateView(
                          title: 'Error al cargar inventario',
                          subtitle: _error!,
                          primaryActionLabel: 'Reintentar',
                          onPrimaryAction: _load,
                        )
                      : visible.isEmpty
                          ? PuestitoStateView(
                              title: _filter == 'Poco inventario'
                                  ? 'Todo en orden'
                                  : 'Inventario vacío',
                              subtitle: _filter == 'Poco inventario'
                                  ? 'No tienes productos con poco inventario.'
                                  : 'Aún no hay existencias registradas en este puesto.',
                            )
                          : RefreshIndicator(
                              onRefresh: _load,
                              child: ListView(
                                padding: EdgeInsets.fromLTRB(
                                  20,
                                  0,
                                  20,
                                  widget.embedded ? 110 : 24,
                                ),
                                children: [
                                  PuestitoCard(
                                    padding: EdgeInsets.zero,
                                    child: Column(
                                      children: [
                                        for (int i = 0;
                                            i < visible.length;
                                            i++) ...[
                                          if (i > 0)
                                            Divider(
                                                height: 1, color: p.separator),
                                          _InventoryRow(
                                            item: visible[i],
                                            onTap: () => _movement(visible[i]),
                                          ),
                                        ],
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            ),
            ),
          ],
        ),
      ),
    );
  }
}

class _InventoryRow extends StatelessWidget {
  final InventoryItem item;
  final VoidCallback onTap;

  const _InventoryRow({required this.item, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final isOut = item.available <= 0;
    final badge = isOut
        ? PuestitoBadge.error(context, 'Agotado')
        : item.lowStock
            ? PuestitoBadge.mostaza(
                context, 'Quedan ${item.available.toStringAsFixed(0)}')
            : PuestitoBadge.oliva(context, 'Disponible');

    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        child: Row(
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: p.fillCrema,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(Icons.inventory_2_outlined,
                  size: 20, color: p.brandTerracota),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    item.name,
                    style: PuestitoText.headline(context),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  const SizedBox(height: 2),
                  Text(
                    '${item.available.toStringAsFixed(0)} ${item.unit}'
                    '${item.stockMin != null ? ' · Mín ${item.stockMin!.toStringAsFixed(0)}' : ''}',
                    style: PuestitoText.subhead(context),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            badge,
          ],
        ),
      ),
    );
  }
}
