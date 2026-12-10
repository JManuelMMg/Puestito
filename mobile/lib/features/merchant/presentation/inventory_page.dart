import 'package:flutter/material.dart';
import '../../../../core/api/puestito_api.dart';
import '../../../../core/theme/app_theme.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';

/// Inventario del puesto: existencias, alertas de stock bajo y
/// movimientos (entrada, salida, ajuste, merma).
class InventoryPage extends StatefulWidget {
  const InventoryPage({super.key});

  @override
  State<InventoryPage> createState() => _InventoryPageState();
}

class _InventoryPageState extends State<InventoryPage> {
  final _repo = MerchantRepository();
  List<InventoryItem> _items = [];
  String? _stallId;
  bool _loading = true;
  bool _onlyLow = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _init();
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
    final type = await showModalBottomSheet<String>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(Icons.add_circle_outline, color: Colors.green),
              title: const Text('Entrada de mercancía'),
              onTap: () => Navigator.pop(ctx, 'ENTRY'),
            ),
            ListTile(
              leading: const Icon(Icons.remove_circle_outline, color: Colors.orange),
              title: const Text('Salida / ajuste negativo'),
              onTap: () => Navigator.pop(ctx, 'EXIT'),
            ),
            ListTile(
              leading: const Icon(Icons.tune, color: Colors.blue),
              title: const Text('Ajuste de inventario'),
              onTap: () => Navigator.pop(ctx, 'ADJUSTMENT'),
            ),
            ListTile(
              leading: const Icon(Icons.delete_sweep_outlined, color: Colors.red),
              title: const Text('Merma / producto dañado'),
              onTap: () => Navigator.pop(ctx, 'MERMA'),
            ),
          ],
        ),
      ),
    );
    if (type == null) return;

    final qtyController = TextEditingController();
    final reasonController = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Movimiento: ${item.name}'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: qtyController,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: const InputDecoration(labelText: 'Cantidad'),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: reasonController,
              decoration: const InputDecoration(labelText: 'Motivo (opcional)'),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Aplicar')),
        ],
      ),
    );
    if (ok != true) return;
    final qty = double.tryParse(qtyController.text);
    if (qty == null || qty <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Cantidad inválida')));
      return;
    }
    try {
      await _repo.inventoryMovement(
        productId: item.productId,
        type: type,
        quantity: qty,
        reason: reasonController.text.trim().isEmpty ? null : reasonController.text.trim(),
      );
      _load();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final canWrite = true; // inventory:write — se valida en backend
    final visible = _onlyLow ? _items.where((i) => i.lowStock).toList() : _items;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Inventario'),
        actions: [
          FilterChip(
            label: const Text('Stock bajo'),
            selected: _onlyLow,
            onSelected: (v) => setState(() => _onlyLow = v),
          ),
          IconButton(onPressed: _load, icon: const Icon(Icons.refresh)),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text(_error!))
              : visible.isEmpty
                  ? Center(
                      child: Text(_onlyLow ? 'Sin productos con stock bajo' : 'Sin existencias registradas'),
                    )
                  : ListView.separated(
                      padding: const EdgeInsets.all(16),
                      itemCount: visible.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 8),
                      itemBuilder: (_, i) {
                        final item = visible[i];
                        return Card(
                          color: isDark ? AppColors.neutral800 : AppColors.white,
                          child: ListTile(
                            title: Text(item.name, maxLines: 1, overflow: TextOverflow.ellipsis),
                            subtitle: Text(
                              'Disponible: ${item.available.toStringAsFixed(1)} ${item.unit}'
                              '${item.stockMin != null ? ' · Mín: ${item.stockMin}' : ''}',
                            ),
                            trailing: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                if (item.lowStock)
                                  const Padding(
                                    padding: EdgeInsets.only(right: 8),
                                    child: Icon(Icons.warning_amber, color: Colors.orange),
                                  ),
                                if (canWrite)
                                  IconButton(
                                    icon: const Icon(Icons.swap_vert, color: AppColors.primary500),
                                    onPressed: () => _movement(item),
                                  ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
    );
  }
}
