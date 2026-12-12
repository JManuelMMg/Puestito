import 'package:flutter/material.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../data/merchant_repository.dart';

/// Notificaciones del usuario (pedidos nuevos, alertas de stock, etc.).
class NotificationsPage extends StatefulWidget {
  const NotificationsPage({super.key});

  @override
  State<NotificationsPage> createState() => _NotificationsPageState();
}

class _NotificationsPageState extends State<NotificationsPage> {
  final _repo = MerchantRepository();
  List<Map<String, dynamic>> _items = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final items = await _repo.notifications();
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

  IconData _iconFor(String type) => switch (type) {
        'order.created' => Icons.receipt_long,
        'stock.low' => Icons.warning_amber,
        'payment.confirmed' => Icons.payments,
        'cash.closed' => Icons.point_of_sale,
        _ => Icons.notifications_outlined,
      };

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);

    return Scaffold(
      backgroundColor: p.bgCanvas,
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
              child: PuestitoTopBar(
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
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
              child: Text('Notificaciones',
                  style: PuestitoText.largeTitle(context)),
            ),
            Expanded(
              child: _loading
                  ? const Center(child: CircularProgressIndicator())
                  : _error != null
                      ? PuestitoStateView(
                          title: 'Error al cargar avisos',
                          subtitle: _error!,
                          primaryActionLabel: 'Reintentar',
                          onPrimaryAction: _load,
                        )
                      : _items.isEmpty
                          ? const PuestitoStateView(
                              title: 'Sin notificaciones',
                              subtitle:
                                  'Aquí aparecerán tus avisos de ventas, pedidos y stock.',
                            )
                          : RefreshIndicator(
                              onRefresh: _load,
                              child: ListView(
                                padding:
                                    const EdgeInsets.fromLTRB(20, 0, 20, 24),
                                children: [
                                  PuestitoCard(
                                    padding: EdgeInsets.zero,
                                    child: Column(
                                      children: [
                                        for (int i = 0;
                                            i < _items.length;
                                            i++) ...[
                                          if (i > 0)
                                            Divider(
                                                height: 1, color: p.separator),
                                          ListTile(
                                            leading: CircleAvatar(
                                              backgroundColor: (_items[i]
                                                              ['readAt'] !=
                                                          null ||
                                                      _items[i]['read'] == true)
                                                  ? p.fillCrema
                                                  : p.fillTerracotaTint,
                                              child: Icon(
                                                _iconFor(_items[i]['type']
                                                        ?.toString() ??
                                                    ''),
                                                size: 20,
                                                color: (_items[i]['readAt'] !=
                                                            null ||
                                                        _items[i]['read'] ==
                                                            true)
                                                    ? p.labelSecondary
                                                    : p.brandTerracota,
                                              ),
                                            ),
                                            title: Text(
                                              _items[i]['title']?.toString() ??
                                                  '',
                                              style: PuestitoText.headline(
                                                  context),
                                            ),
                                            subtitle: Text(
                                              _items[i]['body']?.toString() ??
                                                  '',
                                              maxLines: 2,
                                              overflow: TextOverflow.ellipsis,
                                              style: PuestitoText.footnote(
                                                  context),
                                            ),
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
