import 'package:flutter/material.dart';
import '../../../../core/api/puestito_api.dart';
import '../../../../core/theme/app_theme.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';
import 'export_csv.dart';

/// Pedidos de marketplace (recolección en el puesto).
/// Transiciones: PENDING → CONFIRMED/REJECTED → READY → COMPLETED.
class OrdersPage extends StatefulWidget {
  const OrdersPage({super.key});

  @override
  State<OrdersPage> createState() => _OrdersPageState();
}

class _OrdersPageState extends State<OrdersPage> {
  final _repo = MerchantRepository();
  List<MarketplaceOrder> _orders = [];
  String? _stallId;
  String? _statusFilter;
  bool _loading = true;
  String? _error;

  static const _filters = {
    '': 'Todos',
    'PENDING': 'Pendientes',
    'CONFIRMED': 'Confirmados',
    'READY': 'Listos',
    'COMPLETED': 'Completados',
    'CANCELLED': 'Cancelados',
  };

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
      final orders = await _repo.orders(
        stallId: _stallId,
        status: _statusFilter == null || _statusFilter!.isEmpty ? null : _statusFilter,
      );
      if (mounted) {
        setState(() {
          _orders = orders;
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

  Future<void> _setStatus(MarketplaceOrder order, String status) async {
    try {
      await _repo.updateOrderStatus(order.id, status);
      _load();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  Future<void> _exportCsv() => shareCsvExport(
        context,
        _repo,
        'orders',
        stallId: _stallId,
        subject: 'Pedidos Puestito',
      );

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Pedidos'),
        actions: [
          IconButton(
            onPressed: _exportCsv,
            icon: const Icon(Icons.ios_share),
            tooltip: 'Exportar CSV',
          ),
          IconButton(onPressed: _load, icon: const Icon(Icons.refresh)),
        ],
      ),
      body: Column(
        children: [
          SizedBox(
            height: 48,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              children: _filters.entries.map((e) {
                final selected = (_statusFilter ?? '') == e.key;
                return Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(e.value),
                    selected: selected,
                    onSelected: (_) {
                      setState(() => _statusFilter = e.key.isEmpty ? null : e.key);
                      _load();
                    },
                  ),
                );
              }).toList(),
            ),
          ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _error != null
                    ? Center(child: Text(_error!))
                    : _orders.isEmpty
                        ? const Center(child: Text('Sin pedidos'))
                        : ListView.separated(
                            padding: const EdgeInsets.all(16),
                            itemCount: _orders.length,
                            separatorBuilder: (_, _) => const SizedBox(height: 8),
                            itemBuilder: (_, i) => _OrderTile(
                              order: _orders[i],
                              isDark: isDark,
                              onStatus: (s) => _setStatus(_orders[i], s),
                            ),
                          ),
          ),
        ],
      ),
    );
  }
}

class _OrderTile extends StatelessWidget {
  final MarketplaceOrder order;
  final bool isDark;
  final ValueChanged<String> onStatus;

  const _OrderTile({required this.order, required this.isDark, required this.onStatus});

  Color _statusColor(String s) => switch (s) {
        'PENDING' => Colors.orange,
        'CONFIRMED' => Colors.blue,
        'READY' => Colors.purple,
        'COMPLETED' => Colors.green,
        'CANCELLED' || 'REJECTED' => Colors.red,
        _ => Colors.grey,
      };

  String _statusLabel(String s) => switch (s) {
        'PENDING' => 'Pendiente',
        'CONFIRMED' => 'Confirmado',
        'READY' => 'Listo',
        'COMPLETED' => 'Completado',
        'CANCELLED' => 'Cancelado',
        'REJECTED' => 'Rechazado',
        _ => s,
      };

  List<(String, String)> _actions() => switch (order.status) {
        'PENDING' => [('CONFIRMED', 'Confirmar'), ('REJECTED', 'Rechazar')],
        'CONFIRMED' => [('READY', 'Marcar listo'), ('CANCELLED', 'Cancelar')],
        'READY' => [('COMPLETED', 'Entregado'), ('CANCELLED', 'Cancelar')],
        _ => const [],
      };

  @override
  Widget build(BuildContext context) {
    final color = _statusColor(order.status);
    return Card(
      color: isDark ? AppColors.neutral800 : AppColors.white,
      child: ExpansionTile(
        leading: CircleAvatar(
          backgroundColor: color.withValues(alpha: 0.15),
          child: Icon(Icons.receipt_long, color: color, size: 20),
        ),
        title: Text(order.number, style: const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: Text(
          '${_statusLabel(order.status)} · \$${order.total.toStringAsFixed(2)} · '
          '${order.customerName ?? 'Cliente'} · ${order.items.length} producto(s)',
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
        ),
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                ...order.items.map(
                  (i) => Padding(
                    padding: const EdgeInsets.symmetric(vertical: 2),
                    child: Text(
                      '${i['quantity']} × ${i['name']} — \$${toDouble(i['total']).toStringAsFixed(2)}',
                      style: const TextStyle(fontSize: 13),
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                if (order.customerPhone != null)
                  Text('Tel: ${order.customerPhone}', style: const TextStyle(fontSize: 12)),
                if (_actions().isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    children: _actions()
                        .map(
                          (a) => FilledButton.tonal(
                            onPressed: () => onStatus(a.$1),
                            child: Text(a.$2),
                          ),
                        )
                        .toList(),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}
