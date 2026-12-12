import 'package:flutter/material.dart';
import '../../../../core/api/puestito_api.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';
import 'export_csv.dart';
import 'notifications_page.dart';

/// Pedidos del puesto — Figma `Puestito · Pedidos del puesto` (node 68:205).
/// Transiciones: PENDING → CONFIRMED/REJECTED → READY → COMPLETED.
class OrdersPage extends StatefulWidget {
  final bool embedded;

  const OrdersPage({super.key, this.embedded = false});

  @override
  State<OrdersPage> createState() => _OrdersPageState();
}

class _OrdersPageState extends State<OrdersPage> {
  final _repo = MerchantRepository();
  List<MarketplaceOrder> _orders = [];
  String? _stallId;
  int _segment = 0; // 0: Pendientes, 1: Listos, 2: Entregados
  bool _loading = true;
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
      final orders = await _repo.orders(stallId: _stallId);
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
      if (mounted) {
        final msg = switch (status) {
          'CONFIRMED' => 'Pedido aceptado',
          'READY' => 'Pedido marcado como listo',
          'COMPLETED' => 'Entrega confirmada',
          'REJECTED' => 'Pedido rechazado',
          _ => 'Pedido actualizado',
        };
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(msg)));
      }
      _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  List<MarketplaceOrder> get _pendingOrders => _orders
      .where((o) => o.status == 'PENDING' || o.status == 'CONFIRMED')
      .toList();

  List<MarketplaceOrder> get _readyOrders =>
      _orders.where((o) => o.status == 'READY').toList();

  List<MarketplaceOrder> get _completedOrders => _orders
      .where((o) =>
          o.status == 'COMPLETED' ||
          o.status == 'CANCELLED' ||
          o.status == 'REJECTED')
      .toList();

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final pending = _pendingOrders;
    final visible = switch (_segment) {
      0 => pending,
      1 => _readyOrders,
      _ => _completedOrders,
    };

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
                    icon: Icons.ios_share_rounded,
                    tooltip: 'Exportar CSV',
                    onTap: () => shareCsvExport(
                      context,
                      _repo,
                      'orders',
                      stallId: _stallId,
                      subject: 'Pedidos Puestito',
                    ),
                  ),
                  PuestitoIconWell(
                    icon: Icons.notifications_outlined,
                    tooltip: 'Notificaciones',
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => const NotificationsPage(),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Pedidos', style: PuestitoText.largeTitle(context)),
                  const SizedBox(height: 14),
                  Container(
                    padding: const EdgeInsets.all(4),
                    decoration: BoxDecoration(
                      color: p.fillCrema,
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Row(
                      children: [
                        _SegmentTab(
                          label: pending.isEmpty
                              ? 'Pendientes'
                              : 'Pendientes · ${pending.length}',
                          selected: _segment == 0,
                          onTap: () => setState(() => _segment = 0),
                        ),
                        _SegmentTab(
                          label: 'Listos',
                          selected: _segment == 1,
                          onTap: () => setState(() => _segment = 1),
                        ),
                        _SegmentTab(
                          label: 'Entregados',
                          selected: _segment == 2,
                          onTap: () => setState(() => _segment = 2),
                        ),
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
                          title: 'Error al cargar pedidos',
                          subtitle: _error!,
                          primaryActionLabel: 'Reintentar',
                          onPrimaryAction: _load,
                        )
                      : visible.isEmpty
                          ? PuestitoStateView(
                              title: 'Sin pedidos aquí',
                              subtitle: _segment == 0
                                  ? 'No tienes pedidos pendientes por atender.'
                                  : _segment == 1
                                      ? 'No hay pedidos listos para entrega.'
                                      : 'Aún no hay pedidos entregados.',
                            )
                          : RefreshIndicator(
                              onRefresh: _load,
                              child: ListView.separated(
                                padding: EdgeInsets.fromLTRB(
                                  20,
                                  0,
                                  20,
                                  widget.embedded ? 110 : 24,
                                ),
                                itemCount: visible.length,
                                separatorBuilder: (_, _) =>
                                    const SizedBox(height: 12),
                                itemBuilder: (_, i) => _OrderCard(
                                  order: visible[i],
                                  onStatus: (s) => _setStatus(visible[i], s),
                                ),
                              ),
                            ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SegmentTab extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _SegmentTab({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    return Expanded(
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 9),
          decoration: BoxDecoration(
            color: selected ? p.bgRaised : Colors.transparent,
            borderRadius: BorderRadius.circular(10),
          ),
          alignment: Alignment.center,
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: selected
                ? PuestitoText.footnoteSemibold(context)
                : PuestitoText.footnote(context),
          ),
        ),
      ),
    );
  }
}

class _OrderCard extends StatelessWidget {
  final MarketplaceOrder order;
  final ValueChanged<String> onStatus;

  const _OrderCard({required this.order, required this.onStatus});

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final badge = switch (order.status) {
      'PENDING' => PuestitoBadge(
          label: 'Nuevo',
          backgroundColor: p.fillTalaveraTint,
          textColor: p.labelPrimary,
        ),
      'CONFIRMED' => PuestitoBadge.mostaza(context, 'Preparando'),
      'READY' => PuestitoBadge.oliva(context, 'Listo'),
      'COMPLETED' => PuestitoBadge(
          label: 'Entregado',
          backgroundColor: p.fillCrema,
          textColor: p.labelSecondary,
        ),
      _ => PuestitoBadge.error(context, order.status),
    };

    final itemsSummary = order.items
        .map((i) => '${i['quantity']} ${i['name']}')
        .join(' · ');

    return PuestitoCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('Pedido ${order.number}',
                  style: PuestitoText.headline(context)),
              badge,
            ],
          ),
          const SizedBox(height: 6),
          Text(
            order.customerName ?? 'Cliente del mercado',
            style: PuestitoText.subheadSemibold(context),
          ),
          if (order.customerPhone != null)
            Text(
              'Tel: ${order.customerPhone}',
              style: PuestitoText.footnote(context),
            ),
          const SizedBox(height: 10),
          Divider(height: 1, color: p.separator),
          const SizedBox(height: 10),
          Text(
            itemsSummary.isEmpty
                ? '${order.items.length} producto(s)'
                : itemsSummary,
            style: PuestitoText.subhead(context, color: p.labelPrimary),
          ),
          const SizedBox(height: 10),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('Total', style: PuestitoText.subhead(context)),
              Text(
                '\$${order.total.toStringAsFixed(2)}',
                style: PuestitoText.title3(context),
              ),
            ],
          ),
          if (order.status == 'PENDING') ...[
            const SizedBox(height: 14),
            Row(
              children: [
                Expanded(
                  child: SizedBox(
                    height: 44,
                    child: ElevatedButton(
                      onPressed: () => onStatus('REJECTED'),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: p.fillCrema,
                        foregroundColor: p.labelPrimary,
                        elevation: 0,
                        shape: const StadiumBorder(),
                      ),
                      child: Text('Rechazar',
                          style: PuestitoText.subheadSemibold(context)),
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: SizedBox(
                    height: 44,
                    child: ElevatedButton(
                      onPressed: () => onStatus('CONFIRMED'),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: p.brandTerracota,
                        foregroundColor: p.onBrand,
                        elevation: 0,
                        shape: const StadiumBorder(),
                      ),
                      child: Text(
                        'Aceptar',
                        style: PuestitoText.subheadSemibold(context,
                            color: p.onBrand),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ] else if (order.status == 'CONFIRMED') ...[
            const SizedBox(height: 14),
            PuestitoTintedButton(
              label: 'Marcar como listo',
              onPressed: () => onStatus('READY'),
            ),
          ] else if (order.status == 'READY') ...[
            const SizedBox(height: 14),
            PuestitoPrimaryButton(
              label: 'Confirmar entrega',
              onPressed: () => onStatus('COMPLETED'),
            ),
          ],
        ],
      ),
    );
  }
}
