import 'package:flutter/material.dart';
import '../../../../core/theme/app_theme.dart';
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
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Notificaciones'),
        actions: [IconButton(onPressed: _load, icon: const Icon(Icons.refresh))],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text(_error!))
              : _items.isEmpty
                  ? const Center(child: Text('Sin notificaciones'))
                  : ListView.separated(
                      padding: const EdgeInsets.all(16),
                      itemCount: _items.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 8),
                      itemBuilder: (_, i) {
                        final n = _items[i];
                        final read = n['readAt'] != null || n['read'] == true;
                        return Card(
                          color: isDark ? AppColors.neutral800 : AppColors.white,
                          child: ListTile(
                            leading: Icon(
                              _iconFor(n['type']?.toString() ?? ''),
                              color: read ? Colors.grey : AppColors.primary500,
                            ),
                            title: Text(
                              n['title']?.toString() ?? '',
                              style: TextStyle(
                                fontWeight: read ? FontWeight.w400 : FontWeight.w600,
                              ),
                            ),
                            subtitle: Text(
                              n['body']?.toString() ?? '',
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        );
                      },
                    ),
    );
  }
}
