import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../../core/api/puestito_api.dart';
import '../../../../core/theme/app_theme.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';
import 'admin/markets_page.dart';
import 'analytics_page.dart';
import 'cash_page.dart';
import 'customers_page.dart';
import 'inventory_page.dart';
import 'marketplace_page.dart';
import 'merchant_auth_cubit.dart';
import 'merchant_login_page.dart';
import 'notifications_page.dart';
import 'orders_page.dart';
import 'pos_page.dart';
import 'products_page.dart';
import 'sales_page.dart';

/// Punto de entrada del módulo "Puesto": autenticación, selector de puesto
/// y accesos a Vender (POS), Productos, Inventario, Caja, Pedidos, Ventas
/// y Mercado. La navegación y las acciones se filtran por permisos RBAC
/// que entrega el backend en el login (/auth/me).
class MerchantHomePage extends StatelessWidget {
  const MerchantHomePage({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocProvider(
      create: (_) => MerchantAuthCubit()..restore(),
      child: const _MerchantHomeGate(),
    );
  }
}

class _MerchantHomeGate extends StatelessWidget {
  const _MerchantHomeGate();

  @override
  Widget build(BuildContext context) {
    return BlocBuilder<MerchantAuthCubit, MerchantAuthState>(
      builder: (context, state) {
        return switch (state) {
          MerchantAuthUnknown() => const Scaffold(
            body: Center(child: CircularProgressIndicator()),
          ),
          MerchantAuthUnauthenticated() => const MerchantLoginPage(),
          MerchantAuthAuthenticated(:final user) => _MerchantHome(user: user),
        };
      },
    );
  }
}

class _MerchantHome extends StatefulWidget {
  final PuestitoUser user;
  const _MerchantHome({required this.user});

  @override
  State<_MerchantHome> createState() => _MerchantHomeState();
}

class _MerchantHomeState extends State<_MerchantHome> {
  final _repo = MerchantRepository();
  DashboardData? _dashboard;
  String? _selectedStallId;
  String? _error;
  bool _loading = true;
  bool _offline = false;
  bool _stale = false;
  StreamSubscription<List<ConnectivityResult>>? _connSub;

  PuestitoUser get user => widget.user;

  @override
  void initState() {
    super.initState();
    _load();
    _connSub = Connectivity().onConnectivityChanged.listen((results) {
      final offline = results.every((r) => r == ConnectivityResult.none);
      if (mounted && offline != _offline) setState(() => _offline = offline);
    });
    Connectivity().checkConnectivity().then((results) {
      final offline = results.every((r) => r == ConnectivityResult.none);
      if (mounted) setState(() => _offline = offline);
    });
  }

  @override
  void dispose() {
    _connSub?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final saved = await PuestitoApi.selectedStallId();
      final dash = await _repo.dashboard();
      String? selected = saved;
      if (selected == null || !dash.stalls.any((s) => s.id == selected)) {
        selected = dash.stalls.isNotEmpty ? dash.stalls.first.id : null;
        if (selected != null) await PuestitoApi.selectStall(selected);
      }
      if (!mounted) return;
      setState(() {
        _dashboard = dash;
        _selectedStallId = selected;
        _stale = false;
        _loading = false;
      });
    } catch (e) {
      // Sin conexión: mostrar el último snapshot conocido si existe.
      final cached = await _repo.cachedDashboard();
      if (!mounted) return;
      if (cached != null) {
        final saved = await PuestitoApi.selectedStallId();
        final stalls = cached.stalls;
        var selected = saved;
        if (selected == null || !stalls.any((s) => s.id == selected)) {
          selected = stalls.isNotEmpty ? stalls.first.id : null;
        }
        setState(() {
          _dashboard = cached;
          _selectedStallId = selected;
          _stale = true;
          _error = null;
          _loading = false;
        });
      } else {
        setState(() {
          _error = e.toString();
          _loading = false;
        });
      }
    }
  }

  Future<void> _selectStall(String stallId) async {
    await PuestitoApi.selectStall(stallId);
    setState(() => _selectedStallId = stallId);
  }

  void _open(Widget page) {
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => page));
  }

  bool get _canSell => user.hasPermission('sale:write');
  bool get _canProducts => user.hasPermission('product:write') || user.hasPermission('product:read');
  bool get _canInventory => user.hasPermission('inventory:read');
  bool get _canCash => user.hasPermission('cash:read');
  bool get _canOrders => user.hasPermission('order:read');
  bool get _canSales => user.hasPermission('sale:read');
  bool get _canAnalytics => user.hasPermission('analytics:read');
  bool get _canAdmin =>
      user.hasPermission('market:read') || user.hasPermission('stall:read');

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final dash = _dashboard;

    return Scaffold(
      backgroundColor: isDark ? AppColors.neutral900 : AppColors.neutral50,
      appBar: AppBar(
        title: const Text('Mi puesto'),
        actions: [
          IconButton(
            icon: const Icon(Icons.notifications_outlined),
            tooltip: 'Notificaciones',
            onPressed: () => _open(const NotificationsPage()),
          ),
          IconButton(
            icon: const Icon(Icons.storefront_outlined),
            tooltip: 'Explorar mercado',
            onPressed: () => _open(const MarketplacePage()),
          ),
          IconButton(
            icon: const Icon(Icons.logout),
            tooltip: 'Cerrar sesión',
            onPressed: () => context.read<MerchantAuthCubit>().logout(),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? _ErrorState(message: _error!, onRetry: _load)
              : dash == null || (dash.stalls.isEmpty && !_canAdmin)
                  ? const _EmptyState(
                      icon: Icons.store_mall_directory_outlined,
                      message: 'No tienes puestos asignados.\nPide a tu administrador que te vincule a un puesto.',
                    )
                  : RefreshIndicator(
                      onRefresh: _load,
                      child: ListView(
                        padding: const EdgeInsets.all(16),
                        children: [
                          if (_offline || _stale)
                            Container(
                              margin: const EdgeInsets.only(bottom: 12),
                              padding: const EdgeInsets.all(10),
                              decoration: BoxDecoration(
                                color: Colors.orange.withValues(alpha: 0.12),
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Row(
                                children: [
                                  const Icon(Icons.wifi_off, size: 18, color: Colors.orange),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      _offline
                                          ? 'Sin conexión. Las ventas y pagos requieren internet.'
                                          : 'Sin conexión. Mostrando la última información sincronizada.',
                                      style: const TextStyle(fontSize: 12),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          if (dash.stalls.isNotEmpty) ...[
                            _StallSelector(
                              stalls: dash.stalls,
                              selectedId: _selectedStallId,
                              onSelect: _selectStall,
                            ),
                            const SizedBox(height: 16),
                          ],
                          if (dash.today != null) _TodayCard(today: dash.today!),
                          if (dash.openSession == null &&
                              _selectedStallId != null &&
                              user.hasPermission('cash:write')) ...[
                            const SizedBox(height: 12),
                            _OpenCashBanner(
                              stallId: _selectedStallId!,
                              onOpened: _load,
                            ),
                          ],
                          const SizedBox(height: 20),
                          _ModuleGrid(
                            canSell: _canSell,
                            canProducts: _canProducts,
                            canInventory: _canInventory,
                            canCash: _canCash,
                            canOrders: _canOrders,
                            canSales: _canSales,
                            canAnalytics: _canAnalytics,
                            canAdmin: _canAdmin,
                            onOpen: _open,
                          ),
                          if (dash.recentSales.isNotEmpty) ...[
                            const SizedBox(height: 24),
                            const Text(
                              'Ventas recientes',
                              style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                            ),
                            const SizedBox(height: 8),
                            ...dash.recentSales.take(5).map(
                                  (s) => _RecentSaleTile(sale: s),
                                ),
                          ],
                          const SizedBox(height: 24),
                        ],
                      ),
                    ),
    );
  }
}

class _StallSelector extends StatelessWidget {
  final List<StallInfo> stalls;
  final String? selectedId;
  final ValueChanged<String> onSelect;

  const _StallSelector({
    required this.stalls,
    required this.selectedId,
    required this.onSelect,
  });

  @override
  Widget build(BuildContext context) {
    if (stalls.length == 1) {
      return Chip(
        avatar: const Icon(Icons.storefront, size: 18),
        label: Text(stalls.first.label),
      );
    }
    return DropdownButtonFormField<String>(
      initialValue: selectedId,
      decoration: const InputDecoration(
        labelText: 'Puesto',
        border: OutlineInputBorder(),
        contentPadding: EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      ),
      items: stalls
          .map((s) => DropdownMenuItem(value: s.id, child: Text(s.label)))
          .toList(),
      onChanged: (v) {
        if (v != null) onSelect(v);
      },
    );
  }
}

class _TodayCard extends StatelessWidget {
  final DashboardToday today;
  const _TodayCard({required this.today});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Card(
      color: isDark ? AppColors.neutral800 : AppColors.white,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Hoy',
              style: TextStyle(
                fontSize: 13,
                color: isDark ? AppColors.neutral400 : AppColors.neutral500,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              '\$${today.total.toStringAsFixed(2)}',
              style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                _Stat(label: '${today.count} ventas', icon: Icons.receipt_long),
                _Stat(label: 'Efectivo \$${today.cash.toStringAsFixed(0)}', icon: Icons.payments_outlined),
                _Stat(label: 'CoDi \$${today.codi.toStringAsFixed(0)}', icon: Icons.qr_code_2),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              'Ayer: \$${today.yesterdayTotal.toStringAsFixed(2)} (${today.yesterdayCount} ventas)',
              style: TextStyle(
                fontSize: 12,
                color: isDark ? AppColors.neutral400 : AppColors.neutral500,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  final String label;
  final IconData icon;
  const _Stat({required this.label, required this.icon});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Expanded(
      child: Row(
        children: [
          Icon(icon, size: 16, color: AppColors.primary500),
          const SizedBox(width: 4),
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 12,
                color: isDark ? AppColors.neutral300 : AppColors.neutral700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _OpenCashBanner extends StatefulWidget {
  final String stallId;
  final VoidCallback onOpened;
  const _OpenCashBanner({required this.stallId, required this.onOpened});

  @override
  State<_OpenCashBanner> createState() => _OpenCashBannerState();
}

class _OpenCashBannerState extends State<_OpenCashBanner> {
  bool _busy = false;

  Future<void> _open() async {
    final controller = TextEditingController(text: '0');
    final amount = await showDialog<double>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Abrir caja'),
        content: TextField(
          controller: controller,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: const InputDecoration(labelText: 'Fondo inicial (\$)'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancelar')),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, double.tryParse(controller.text) ?? 0),
            child: const Text('Abrir'),
          ),
        ],
      ),
    );
    if (amount == null) return;
    setState(() => _busy = true);
    try {
      await MerchantRepository().openCash(stallId: widget.stallId, openingFloat: amount);
      widget.onOpened();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Card(
      color: AppColors.primary500.withValues(alpha: 0.08),
      child: ListTile(
        leading: const Icon(Icons.point_of_sale, color: AppColors.primary500),
        title: const Text('Caja cerrada'),
        subtitle: const Text('Abre tu caja para registrar ventas en efectivo'),
        trailing: _busy
            ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
            : FilledButton(onPressed: _open, child: const Text('Abrir')),
      ),
    );
  }
}

class _ModuleGrid extends StatelessWidget {
  final bool canSell, canProducts, canInventory, canCash, canOrders, canSales, canAnalytics, canAdmin;
  final void Function(Widget) onOpen;

  const _ModuleGrid({
    required this.canSell,
    required this.canProducts,
    required this.canInventory,
    required this.canCash,
    required this.canOrders,
    required this.canSales,
    required this.canAnalytics,
    required this.canAdmin,
    required this.onOpen,
  });

  @override
  Widget build(BuildContext context) {
    final modules = <_Module>[
      if (canSell)
        _Module(Icons.point_of_sale, 'Vender', AppColors.primary500, () => onOpen(const PosPage())),
      if (canProducts)
        _Module(Icons.inventory_2_outlined, 'Productos', Colors.blue, () => onOpen(const ProductsPage())),
      if (canInventory)
        _Module(Icons.warehouse_outlined, 'Inventario', Colors.teal, () => onOpen(const InventoryPage())),
      if (canCash)
        _Module(Icons.account_balance_wallet_outlined, 'Caja', Colors.green, () => onOpen(const CashPage())),
      if (canOrders)
        _Module(Icons.receipt_long_outlined, 'Pedidos', Colors.orange, () => onOpen(const OrdersPage())),
      if (canSales)
        _Module(Icons.history, 'Ventas', Colors.purple, () => onOpen(const SalesPage())),
      if (canSales)
        _Module(Icons.people_alt_outlined, 'Clientes', Colors.cyan.shade700, () => onOpen(const CustomersPage())),
      if (canAnalytics)
        _Module(Icons.insights_outlined, 'Analítica', Colors.indigo, () => onOpen(const AnalyticsPage())),
      if (canAdmin)
        _Module(Icons.admin_panel_settings_outlined, 'Admin', Colors.red.shade700, () => onOpen(const MarketsPage())),
      _Module(Icons.storefront_outlined, 'Mercado', Colors.brown, () => onOpen(const MarketplacePage())),
    ];

    return GridView.count(
      crossAxisCount: 2,
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      mainAxisSpacing: 12,
      crossAxisSpacing: 12,
      childAspectRatio: 1.4,
      children: modules.map((m) => _ModuleTile(module: m)).toList(),
    );
  }
}

class _Module {
  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback onTap;
  const _Module(this.icon, this.label, this.color, this.onTap);
}

class _ModuleTile extends StatelessWidget {
  final _Module module;
  const _ModuleTile({required this.module});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final isPos = module.label == 'Vender';
    return Card(
      color: isDark ? AppColors.neutral800 : AppColors.white,
      elevation: isPos ? 3 : 1,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: isPos ? BorderSide(color: AppColors.primary500, width: 1.5) : BorderSide.none,
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: module.onTap,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(module.icon, size: isPos ? 36 : 30, color: module.color),
            const SizedBox(height: 8),
            Text(
              module.label,
              style: TextStyle(
                fontWeight: isPos ? FontWeight.w700 : FontWeight.w500,
                fontSize: isPos ? 16 : 14,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _RecentSaleTile extends StatelessWidget {
  final Map<String, dynamic> sale;
  const _RecentSaleTile({required this.sale});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final number = sale['number']?.toString() ?? '';
    final total = toDouble(sale['total']);
    final status = sale['status']?.toString() ?? '';
    final created = sale['createdAt']?.toString() ?? '';
    return Card(
      color: isDark ? AppColors.neutral800 : AppColors.white,
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        dense: true,
        leading: const Icon(Icons.receipt, size: 20),
        title: Text(number, style: const TextStyle(fontWeight: FontWeight.w600)),
        subtitle: Text(
          '${status == 'PAID' ? 'Pagada' : status == 'PENDING_PAYMENT' ? 'Pendiente de pago' : status} · ${created.length > 10 ? created.substring(0, 10) : created}',
          style: TextStyle(fontSize: 12, color: isDark ? AppColors.neutral400 : AppColors.neutral500),
        ),
        trailing: Text(
          '\$${total.toStringAsFixed(2)}',
          style: const TextStyle(fontWeight: FontWeight.w700),
        ),
      ),
    );
  }
}

class _ErrorState extends StatelessWidget {
  final String message;
  final VoidCallback onRetry;
  const _ErrorState({required this.message, required this.onRetry});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.cloud_off, size: 48, color: Colors.redAccent),
            const SizedBox(height: 12),
            Text(message, textAlign: TextAlign.center),
            const SizedBox(height: 16),
            FilledButton(onPressed: onRetry, child: const Text('Reintentar')),
          ],
        ),
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  final IconData icon;
  final String message;
  const _EmptyState({required this.icon, required this.message});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 56, color: Colors.grey),
            const SizedBox(height: 12),
            Text(message, textAlign: TextAlign.center),
          ],
        ),
      ),
    );
  }
}
