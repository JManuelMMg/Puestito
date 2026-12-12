import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../../core/api/puestito_api.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/theme/theme_cubit.dart';
import '../../../../core/widgets/puestito_tab_bar.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../../chat/presentation/canelito_chat_screen.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';
import 'admin/admin_hub_page.dart';
import 'admin/markets_page.dart';
import 'analytics_page.dart';
import 'bank_account_page.dart';
import 'cash_page.dart';
import 'customers_page.dart';
import 'inventory_page.dart';
import 'marketplace_page.dart';
import 'merchant_auth_cubit.dart';
import 'merchant_login_page.dart';
import 'notifications_page.dart';
import 'onboarding/merchant_onboarding_page.dart';
import 'orders_page.dart';
import 'pos_page.dart';
import 'products_page.dart';
import 'sales_page.dart';
import 'telegram_link_page.dart';

/// Punto de entrada del módulo "Puesto" (Comerciante).
/// Diseño Figma: `Puestito · Dashboard` (node 66:3) + 5-tab floating shell.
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
    final p = PuestitoPalette.of(context);
    return BlocBuilder<MerchantAuthCubit, MerchantAuthState>(
      builder: (context, state) {
        return switch (state) {
          MerchantAuthUnknown() => Scaffold(
              backgroundColor: p.bgCanvas,
              body: const Center(child: CircularProgressIndicator()),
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
  int _tabIndex = 0; // 0: Inicio, 1: Vender, 2: Inventario, 3: Pedidos, 4: Cuenta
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
  bool get _canProducts =>
      user.hasPermission('product:write') ||
      user.hasPermission('product:read');
  bool get _canInventory => user.hasPermission('inventory:read');
  bool get _canCash => user.hasPermission('cash:read');
  bool get _canOrders => user.hasPermission('order:read');
  bool get _canSales => user.hasPermission('sale:read');
  bool get _canAnalytics => user.hasPermission('analytics:read');
  bool get _canAdmin =>
      user.hasPermission('market:read') || user.hasPermission('stall:read');

  String get _greeting {
    final hour = DateTime.now().hour;
    if (hour < 12) return 'Buenos días';
    if (hour < 19) return 'Buenas tardes';
    return 'Buenas noches';
  }

  String get _firstName {
    final parts = user.name.trim().split(RegExp(r'\s+'));
    return parts.isNotEmpty && parts.first.isNotEmpty ? parts.first : 'Comerciante';
  }

  StallInfo? get _activeStall {
    final stalls = _dashboard?.stalls ?? const [];
    if (stalls.isEmpty) return null;
    for (final s in stalls) {
      if (s.id == _selectedStallId) return s;
    }
    return stalls.first;
  }

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);

    return Scaffold(
      backgroundColor: p.bgCanvas,
      extendBody: true,
      body: IndexedStack(
        index: _tabIndex,
        children: [
          _buildDashboardTab(context, p),
          PosPage(embedded: true, onSaleCompleted: _load),
          const InventoryPage(embedded: true),
          const OrdersPage(embedded: true),
          _buildAccountTab(context, p),
        ],
      ),
      floatingActionButton: _tabIndex == 1
          ? null
          : Padding(
              padding: const EdgeInsets.only(bottom: 4),
              child: CanelitoFloatingButton(
                onTap: () => _open(
                  CanelitoChatScreen(
                    chatContext: _canAdmin ? 'admin' : 'seller',
                    stallId: _selectedStallId,
                  ),
                ),
              ),
            ),
      bottomNavigationBar: PuestitoFloatingTabBar(
        currentIndex: _tabIndex,
        onTap: (i) => setState(() => _tabIndex = i),
        items: const [
          PuestitoTabItem(
            icon: Icons.home_outlined,
            activeIcon: Icons.home_rounded,
            label: 'Inicio',
          ),
          PuestitoTabItem(
            icon: Icons.shopping_bag_outlined,
            activeIcon: Icons.shopping_bag_rounded,
            label: 'Vender',
          ),
          PuestitoTabItem(
            icon: Icons.inventory_2_outlined,
            activeIcon: Icons.inventory_2_rounded,
            label: 'Inventario',
          ),
          PuestitoTabItem(
            icon: Icons.receipt_long_outlined,
            activeIcon: Icons.receipt_long_rounded,
            label: 'Pedidos',
          ),
          PuestitoTabItem(
            icon: Icons.person_outline_rounded,
            activeIcon: Icons.person_rounded,
            label: 'Cuenta',
          ),
        ],
      ),
    );
  }

  Widget _buildDashboardTab(BuildContext context, PuestitoPalette p) {
    final dash = _dashboard;
    final stall = _activeStall;

    return SafeArea(
      bottom: false,
      child: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? PuestitoStateView(
                  title: 'No pudimos cargar tu puesto',
                  subtitle: _error!,
                  primaryActionLabel: 'Reintentar',
                  onPrimaryAction: _load,
                )
              : dash == null || (dash.stalls.isEmpty && !_canAdmin)
                  ? PuestitoStateView(
                      title: 'Sin puestos asignados',
                      subtitle:
                          'Pide a tu administrador que te vincule a un puesto.',
                      primaryActionLabel: 'Explorar mercado',
                      onPrimaryAction: () => _open(const MarketplacePage()),
                    )
                  : RefreshIndicator(
                      onRefresh: _load,
                      child: ListView(
                        padding: const EdgeInsets.fromLTRB(20, 8, 20, 120),
                        children: [
                          PuestitoTopBar(
                            showWordmark: true,
                            trailing: [
                              PuestitoIconWell(
                                icon: Icons.notifications_outlined,
                                tooltip: 'Notificaciones',
                                onTap: () => _open(const NotificationsPage()),
                              ),
                              GestureDetector(
                                onTap: () => setState(() => _tabIndex = 4),
                                child: CircleAvatar(
                                  radius: 20,
                                  backgroundColor: p.fillTerracotaTint,
                                  child: Text(
                                    _firstName.substring(0, 1).toUpperCase(),
                                    style: PuestitoText.headline(
                                      context,
                                      color: p.brandTerracotaPressed,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          if (stall != null)
                            GestureDetector(
                              onTap: dash.stalls.length > 1
                                  ? () => _showStallPicker(dash.stalls)
                                  : null,
                              child: Row(
                                children: [
                                  Flexible(
                                    child: Text(
                                      stall.label.toUpperCase(),
                                      style: PuestitoText.footnoteSemibold(
                                        context,
                                        color: p.labelSecondary,
                                      ),
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                  if (dash.stalls.length > 1) ...[
                                    const SizedBox(width: 4),
                                    Icon(Icons.expand_more_rounded,
                                        size: 16, color: p.labelSecondary),
                                  ],
                                ],
                              ),
                            ),
                          const SizedBox(height: 4),
                          Text(
                            '$_greeting, $_firstName',
                            style: PuestitoText.largeTitle(context),
                          ),
                          if (_offline || _stale) ...[
                            const SizedBox(height: 12),
                            Container(
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: p.fillMostazaTint,
                                borderRadius: BorderRadius.circular(14),
                              ),
                              child: Row(
                                children: [
                                  Icon(Icons.wifi_off_rounded,
                                      size: 18, color: p.textMostaza),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      _offline
                                          ? 'Sin conexión. Las ventas y pagos requieren internet.'
                                          : 'Sin conexión. Mostrando la última información sincronizada.',
                                      style: PuestitoText.footnote(
                                        context,
                                        color: p.labelPrimary,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                          const SizedBox(height: 16),
                          if (dash.today != null)
                            _HeroSalesCard(today: dash.today!),
                          if (dash.openSession == null &&
                              _selectedStallId != null &&
                              user.hasPermission('cash:write')) ...[
                            const SizedBox(height: 12),
                            PuestitoCard(
                              color: p.fillMostazaTint,
                              padding: const EdgeInsets.all(14),
                              onTap: () => _open(const CashPage()),
                              child: Row(
                                children: [
                                  Icon(Icons.point_of_sale_rounded,
                                      color: p.textMostaza),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          'Caja cerrada',
                                          style: PuestitoText.subheadSemibold(
                                              context,
                                              color: p.textMostaza),
                                        ),
                                        Text(
                                          'Abre tu turno para registrar efectivo.',
                                          style: PuestitoText.footnote(context,
                                              color: p.labelPrimary),
                                        ),
                                      ],
                                    ),
                                  ),
                                  Text(
                                    'Abrir',
                                    style: PuestitoText.subheadSemibold(
                                      context,
                                      color: p.brandTerracota,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                          const SizedBox(height: 14),
                          Row(
                            children: [
                              if (_canSell)
                                Expanded(
                                  child: _QuickActionCard(
                                    icon: Icons.add_rounded,
                                    iconBg: p.fillTerracotaTint,
                                    iconFg: p.brandTerracota,
                                    label: 'Nueva venta',
                                    onTap: () => setState(() => _tabIndex = 1),
                                  ),
                                ),
                              if (_canSell) const SizedBox(width: 10),
                              if (_canSell)
                                Expanded(
                                  child: _QuickActionCard(
                                    icon: Icons.qr_code_2_rounded,
                                    iconBg: p.fillTalaveraTint,
                                    iconFg: p.labelPrimary,
                                    label: 'Cobrar CoDi',
                                    onTap: () => setState(() => _tabIndex = 1),
                                  ),
                                ),
                              if (_canInventory) ...[
                                const SizedBox(width: 10),
                                Expanded(
                                  child: _QuickActionCard(
                                    icon: Icons.inventory_2_outlined,
                                    iconBg: p.fillTurquesaTint,
                                    iconFg: p.textOliva,
                                    label: 'Inventario',
                                    onTap: () => setState(() => _tabIndex = 2),
                                  ),
                                ),
                              ],
                            ],
                          ),
                          const SizedBox(height: 20),
                          PuestitoSectionHeader(
                            title: 'Ritmo de ventas',
                            actionLabel: 'Hoy',
                            onAction: _canAnalytics
                                ? () => _open(const AnalyticsPage())
                                : null,
                          ),
                          const SizedBox(height: 10),
                          _SalesRhythmCard(today: dash.today),
                          const SizedBox(height: 20),
                          PuestitoSectionHeader(
                            title: 'Accesos del puesto',
                            actionLabel: _canSales ? 'Ver ventas' : null,
                            onAction: _canSales
                                ? () => _open(const SalesPage())
                                : null,
                          ),
                          const SizedBox(height: 10),
                          PuestitoCard(
                            padding: EdgeInsets.zero,
                            child: Column(
                              children: [
                                if (_canCash)
                                  _ModuleRow(
                                    icon: Icons.point_of_sale_outlined,
                                    title: 'Caja y cortes',
                                    subtitle: dash.openSession != null
                                        ? 'Abierta · \$${toDouble(dash.openSession?['openingFloat']).toStringAsFixed(0)} fondo'
                                        : 'Cerrada',
                                    onTap: () => _open(const CashPage()),
                                  ),
                                if (_canProducts) ...[
                                  Divider(height: 1, color: p.separator),
                                  _ModuleRow(
                                    icon: Icons.sell_outlined,
                                    title: 'Productos y precios',
                                    subtitle: 'Catálogo del puesto',
                                    onTap: () => _open(const ProductsPage()),
                                  ),
                                ],
                                if (_canSales) ...[
                                  Divider(height: 1, color: p.separator),
                                  _ModuleRow(
                                    icon: Icons.receipt_long_outlined,
                                    title: 'Historial de ventas',
                                    subtitle: 'Efectivo y CoDi',
                                    onTap: () => _open(const SalesPage()),
                                  ),
                                ],
                                if (_canAnalytics) ...[
                                  Divider(height: 1, color: p.separator),
                                  _ModuleRow(
                                    icon: Icons.bar_chart_rounded,
                                    title: 'Reportes',
                                    subtitle: 'Métricas e ingresos',
                                    onTap: () => _open(const AnalyticsPage()),
                                  ),
                                ],
                                if (_canOrders) ...[
                                  Divider(height: 1, color: p.separator),
                                  _ModuleRow(
                                    icon: Icons.people_outline_rounded,
                                    title: 'Clientes',
                                    subtitle: 'Compradores frecuentes',
                                    onTap: () => _open(const CustomersPage()),
                                  ),
                                ],
                                if (_canAdmin) ...[
                                  Divider(height: 1, color: p.separator),
                                  _ModuleRow(
                                    icon: Icons.admin_panel_settings_outlined,
                                    title: 'Panel de administración',
                                    subtitle: 'Organizaciones, mercados y reportes',
                                    onTap: () => _open(const AdminHubPage()),
                                  ),
                                  Divider(height: 1, color: p.separator),
                                  _ModuleRow(
                                    icon: Icons.store_mall_directory_outlined,
                                    title: 'Administración de mercados',
                                    subtitle: 'Mercados y puestos',
                                    onTap: () => _open(const MarketsPage()),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
    );
  }

  Future<void> _showStallPicker(List<StallInfo> stalls) async {
    final p = PuestitoPalette.of(context);
    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: p.bgSurface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Elegir puesto', style: PuestitoText.title3(ctx)),
              const SizedBox(height: 12),
              for (final s in stalls)
                ListTile(
                  leading: CircleAvatar(
                    backgroundColor: s.id == _selectedStallId
                        ? p.fillTerracotaTint
                        : p.fillCrema,
                    child: Icon(
                      Icons.storefront_rounded,
                      color: s.id == _selectedStallId
                          ? p.brandTerracota
                          : p.labelSecondary,
                    ),
                  ),
                  title: Text(s.name, style: PuestitoText.headline(ctx)),
                  subtitle: Text('Puesto ${s.number}',
                      style: PuestitoText.footnote(ctx)),
                  trailing: s.id == _selectedStallId
                      ? Icon(Icons.check_rounded, color: p.brandTerracota)
                      : null,
                  onTap: () {
                    _selectStall(s.id);
                    Navigator.pop(ctx);
                  },
                ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildAccountTab(BuildContext context, PuestitoPalette p) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return SafeArea(
      bottom: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 120),
        children: [
          const PuestitoTopBar(showWordmark: true),
          const SizedBox(height: 12),
          Text('Cuenta', style: PuestitoText.largeTitle(context)),
          const SizedBox(height: 16),
          PuestitoCard(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                CircleAvatar(
                  radius: 26,
                  backgroundColor: p.fillTerracotaTint,
                  child: Text(
                    _firstName.substring(0, 1).toUpperCase(),
                    style: PuestitoText.title2(
                      context,
                      color: p.brandTerracotaPressed,
                    ),
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(user.name, style: PuestitoText.headline(context)),
                      const SizedBox(height: 2),
                      Text(user.email, style: PuestitoText.footnote(context)),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          PuestitoCard(
            padding: EdgeInsets.zero,
            child: Column(
              children: [
                SwitchListTile(
                  secondary:
                      Icon(Icons.dark_mode_outlined, color: p.brandTerracota),
                  title:
                      Text('Modo oscuro', style: PuestitoText.headline(context)),
                  value: isDark,
                  onChanged: (_) => context.read<ThemeCubit>().toggleTheme(),
                ),
                Divider(height: 1, color: p.separator),
                _ModuleRow(
                  icon: Icons.storefront_outlined,
                  title: 'Explorar mercados',
                  subtitle: 'Ver vista de comprador',
                  onTap: () => _open(const MarketplacePage()),
                ),
                Divider(height: 1, color: p.separator),
                _ModuleRow(
                  icon: Icons.notifications_outlined,
                  title: 'Notificaciones',
                  subtitle: 'Avisos de ventas y pedidos',
                  onTap: () => _open(const NotificationsPage()),
                ),
                if (_canCash) ...[
                  Divider(height: 1, color: p.separator),
                  _ModuleRow(
                    icon: Icons.point_of_sale_outlined,
                    title: 'Caja y cortes',
                    subtitle: 'Administrar efectivo del puesto',
                    onTap: () => _open(const CashPage()),
                  ),
                ],
                Divider(height: 1, color: p.separator),
                _ModuleRow(
                  icon: Icons.account_balance_outlined,
                  title: 'Métodos de cobro (CLABE)',
                  subtitle: 'Cuenta bancaria para cobros CoDi',
                  onTap: () => _open(const BankAccountPage()),
                ),
                Divider(height: 1, color: p.separator),
                Divider(height: 1, color: p.separator),
                _ModuleRow(
                  icon: Icons.send_outlined,
                  title: 'Reportes y Telegram',
                  subtitle: 'Vincular bot de avisos del puesto',
                  onTap: () => _open(const TelegramLinkPage()),
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          PuestitoTintedButton(
            label: 'Cerrar sesión',
            isDanger: true,
            leadingIcon: Icons.logout_rounded,
            onPressed: () => context.read<MerchantAuthCubit>().logout(),
          ),
        ],
      ),
    );
  }
}

class _HeroSalesCard extends StatelessWidget {
  final DashboardToday today;

  const _HeroSalesCard({required this.today});

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: p.brandTerracota,
        borderRadius: BorderRadius.circular(PuestitoRadii.cardLg),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Ventas de hoy',
                style: PuestitoText.callout(context, color: p.onBrand),
              ),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: p.bgRaised,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.north_east_rounded,
                        size: 14, color: p.textOliva),
                    const SizedBox(width: 4),
                    Text(
                      'Hoy',
                      style: PuestitoText.footnoteSemibold(context,
                          color: p.textOliva),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            '\$${today.total.toStringAsFixed(0)}',
            style: PuestitoText.heroMetric(context, color: p.onBrand),
          ),
          const SizedBox(height: 14),
          Divider(height: 1, color: p.onBrand.withValues(alpha: 0.35)),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Efectivo',
                      style: PuestitoText.footnote(context, color: p.onBrand),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '\$${today.cash.toStringAsFixed(0)}',
                      style: PuestitoText.title2(context, color: p.onBrand),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Transacciones',
                      style: PuestitoText.footnote(context, color: p.onBrand),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${today.count}',
                      style: PuestitoText.title2(context, color: p.onBrand),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _QuickActionCard extends StatelessWidget {
  final IconData icon;
  final Color iconBg;
  final Color iconFg;
  final String label;
  final VoidCallback onTap;

  const _QuickActionCard({
    required this.icon,
    required this.iconBg,
    required this.iconFg,
    required this.label,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return PuestitoCard(
      padding: const EdgeInsets.all(12),
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 34,
            height: 34,
            decoration: BoxDecoration(color: iconBg, shape: BoxShape.circle),
            child: Icon(icon, size: 19, color: iconFg),
          ),
          const SizedBox(height: 8),
          Text(
            label,
            style: PuestitoText.footnoteSemibold(context),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
        ],
      ),
    );
  }
}

class _SalesRhythmCard extends StatelessWidget {
  final DashboardToday? today;

  const _SalesRhythmCard({this.today});

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    const bars = [
      ('8', 0.25, false),
      ('9', 0.42, false),
      ('10', 0.30, false),
      ('11', 0.58, false),
      ('12', 0.90, true),
      ('13', 0.52, false),
      ('14', 0.36, false),
    ];

    return PuestitoCard(
      padding: const EdgeInsets.fromLTRB(16, 18, 16, 14),
      child: SizedBox(
        height: 112,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            for (final (label, ratio, highlight) in bars)
              Expanded(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: [
                    Container(
                      width: 24,
                      height: 74 * ratio,
                      decoration: BoxDecoration(
                        color: highlight ? p.brandTerracota : p.fillCrema,
                        borderRadius: BorderRadius.circular(8),
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(label, style: PuestitoText.caption(context)),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _ModuleRow extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  const _ModuleRow({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
        child: Row(
          children: [
            Icon(icon, size: 22, color: p.brandTerracota),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: PuestitoText.headline(context)),
                  Text(subtitle, style: PuestitoText.footnote(context)),
                ],
              ),
            ),
            Icon(Icons.chevron_right_rounded, color: p.labelTertiary),
          ],
        ),
      ),
    );
  }
}
