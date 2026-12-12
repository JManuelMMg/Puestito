import '../../../account/presentation/pages/guest_eu_withdrawal_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../../core/constants/asset_constants.dart';
import '../../../../core/widgets/channel_logo.dart';
import '../../../../core/currency/currency_cubit.dart';
import '../../../../core/locale/locale_cubit.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../../../merchant/presentation/merchant_home_page.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../account/data/repository/account_repository.dart';
import '../../../account/presentation/bloc/account_dashboard_bloc.dart';
import '../../../account/presentation/pages/account_dashboard_page.dart';
import '../../../account/presentation/pages/preferences_bottom_sheet.dart';
import '../bloc/auth_bloc.dart';
import 'login_page.dart';
import 'sign_up_page.dart';

/// Account page — shows login/signup when unauthenticated,
/// and the full account dashboard when authenticated.
/// Figma: node-id=206-8238 (account-without-login)
/// Figma: node-id=220-6313 (account-dashboard)
class AccountPage extends StatefulWidget {
  final bool isActive;
  const AccountPage({super.key, this.isActive = false});

  @override
  State<AccountPage> createState() => _AccountPageState();
}

class _AccountPageState extends State<AccountPage> {
  AccountDashboardBloc? _dashboardBloc;
  String? _currentToken;

  @override
  void didUpdateWidget(AccountPage oldWidget) {
    super.didUpdateWidget(oldWidget);
    // When the tab becomes active, refresh data in the background
    if (widget.isActive && !oldWidget.isActive) {
      _dashboardBloc?.add(const RefreshAccountDashboard());
    }
  }

  @override
  void dispose() {
    _dashboardBloc?.close();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MultiBlocListener(
      listeners: [
        BlocListener<LocaleCubit, Locale?>(
          listenWhen: (previous, current) =>
              current != null &&
              previous?.languageCode != current.languageCode,
          listener: (context, state) {
            _dashboardBloc?.add(const RefreshAccountDashboard());
          },
        ),
        BlocListener<CurrencyCubit, String?>(
          listenWhen: (previous, current) =>
              current != null && previous != current,
          listener: (context, state) {
            _dashboardBloc?.add(const RefreshAccountDashboard());
          },
        ),
      ],
      child: BlocBuilder<AuthBloc, AuthState>(
        builder: (context, state) {
          if (state is AuthAuthenticated) {
            return _buildAuthenticatedDashboard(context, state);
          }
          // Clean up bloc when logged out
          _dashboardBloc?.close();
          _dashboardBloc = null;
          _currentToken = null;
          return _LoggedOutView(isActive: widget.isActive);
        },
      ),
    );
  }

  Widget _buildAuthenticatedDashboard(
    BuildContext context,
    AuthAuthenticated state,
  ) {
    // Only recreate bloc when token changes (avoids rebuilds)
    if (_currentToken != state.token || _dashboardBloc == null) {
      _dashboardBloc?.close();
      _currentToken = state.token;

      final repository = AccountRepository();
      _dashboardBloc = AccountDashboardBloc(
        repository: repository,
        customerId: state.userId,
      );
      // Defer loading to next frame - prevents API call on app startup
      // Will be triggered when user actually views the account tab
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _dashboardBloc?.add(const LoadAccountDashboard());
      });
    }

    return RepositoryProvider<AccountRepository>.value(
      value: _dashboardBloc!.repository,
      child: BlocProvider<AccountDashboardBloc>.value(
        value: _dashboardBloc!,
        child: const AccountDashboardPage(),
      ),
    );
  }
}

/// ─── LOGGED OUT VIEW ───
class _LoggedOutView extends StatelessWidget {
  final bool isActive;

  const _LoggedOutView({required this.isActive});

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final l10n = AppLocalizations.of(context)!;

    return Scaffold(
      backgroundColor: p.bgCanvas,
      body: SafeArea(
        bottom: false,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 120),
          children: [
            const PuestitoTopBar(showWordmark: true),
            const SizedBox(height: 16),
            Text('Tu cuenta', style: PuestitoText.largeTitle(context)),
            const SizedBox(height: 6),
            Text(
              'Inicia sesión para ver tus pedidos, favoritos y direcciones.',
              style: PuestitoText.subhead(context),
            ),
            const SizedBox(height: 20),
            Center(
              child: Image.asset(
                AppAssets.canelitoBienvenido,
                width: 140,
                height: 140,
                fit: BoxFit.contain,
                errorBuilder: (_, _, _) => const ChannelLogo(height: 44),
              ),
            ),
            const SizedBox(height: 20),
            PuestitoPrimaryButton(
              label: 'Iniciar sesión',
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute(builder: (_) => const LoginPage()),
              ),
            ),
            const SizedBox(height: 10),
            PuestitoTintedButton(
              label: 'Crear mi cuenta',
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute(builder: (_) => const SignUpPage()),
              ),
            ),
            const SizedBox(height: 20),
            PuestitoCard(
              padding: const EdgeInsets.all(16),
              onTap: () => Navigator.of(context).push(
                MaterialPageRoute(builder: (_) => const MerchantHomePage()),
              ),
              child: Row(
                children: [
                  CircleAvatar(
                    backgroundColor: p.fillTerracotaTint,
                    child: Icon(Icons.storefront_rounded,
                        color: p.brandTerracota),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('¿Tienes un puesto?',
                            style: PuestitoText.headline(context)),
                        Text('Administra ventas, CoDi e inventario',
                            style: PuestitoText.footnote(context)),
                      ],
                    ),
                  ),
                  Icon(Icons.chevron_right_rounded, color: p.labelTertiary),
                ],
              ),
            ),
            const SizedBox(height: 16),
            _GuestEuWithdrawalLink(isActive: isActive),
            const SizedBox(height: 8),
            Center(child: _buildPreferencesChip(context, isDark, l10n)),
          ],
        ),
      ),
    );
  }

  Widget _buildLogo(bool isDark) {
    return const Center(
      child: ChannelLogo(
        height: 38,
      ),
    );
  }

  /// Sign Up (primary) + Login (secondary) buttons
  Widget _buildAuthButtons(
    BuildContext context,
    bool isDark,
    AppLocalizations l10n,
  ) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 0),
      child: Row(
        children: [
          // Sign Up — Primary button
          Expanded(
            child: SizedBox(
              height: 50,
              child: ElevatedButton(
                onPressed: () {
                  Navigator.of(
                    context,
                  ).push(MaterialPageRoute(builder: (_) => const SignUpPage()));
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary500,
                  foregroundColor: AppColors.white,
                  elevation: 0,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(54),
                  ),
                  textStyle: const TextStyle(
                    fontFamily: 'Roboto',
                    fontWeight: FontWeight.w700,
                    fontSize: 16,
                    height: 1.17,
                  ),
                ),
                child: Text(l10n.authSignUp),
              ),
            ),
          ),

          const SizedBox(width: 12),

          // Login — Secondary (outlined) button
          Expanded(
            child: SizedBox(
              height: 50,
              child: OutlinedButton(
                onPressed: () {
                  Navigator.of(
                    context,
                  ).push(MaterialPageRoute(builder: (_) => const LoginPage()));
                },
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppColors.primary500,
                  side: BorderSide(
                    color: isDark ? AppColors.neutral700 : AppColors.neutral200,
                    width: 1,
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(54),
                  ),
                  textStyle: const TextStyle(
                    fontFamily: 'Roboto',
                    fontWeight: FontWeight.w700,
                    fontSize: 16,
                    height: 1.17,
                  ),
                ),
                child: Text(l10n.authLogin),
              ),
            ),
          ),
        ],
      ),
    );
  }

  /// Preferences chip at bottom
  /// Figma: list component — neutral/100 bg, 10px radius
  Widget _buildPreferencesChip(
    BuildContext context,
    bool isDark,
    AppLocalizations l10n,
  ) {
    return GestureDetector(
      onTap: () =>
          PreferencesBottomSheet.show(context, showSettingsSection: true),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: isDark ? AppColors.neutral800 : AppColors.neutral100,
          borderRadius: BorderRadius.circular(10),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              Icons.tune_outlined,
              size: 24,
              color: isDark ? AppColors.neutral300 : AppColors.neutral900,
            ),
            const SizedBox(width: 4),
            Text(
              l10n.accountPreferences,
              style: TextStyle(
                fontFamily: 'Roboto',
                fontWeight: FontWeight.w400,
                fontSize: 14,
                height: 1.17,
                color: isDark ? AppColors.neutral200 : AppColors.neutral900,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// "Withdraw from Contract" link for guests, shown only when the channel
/// has EU withdrawal enabled (`euWithdrawalStatus`).
class _GuestEuWithdrawalLink extends StatefulWidget {
  final bool isActive;

  const _GuestEuWithdrawalLink({required this.isActive});

  @override
  State<_GuestEuWithdrawalLink> createState() => _GuestEuWithdrawalLinkState();
}

class _GuestEuWithdrawalLinkState extends State<_GuestEuWithdrawalLink> {
  bool _enabled = false;

  @override
  void initState() {
    super.initState();
    _loadEnabledStatus();
  }

  @override
  void didUpdateWidget(_GuestEuWithdrawalLink oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.isActive && !oldWidget.isActive) {
      _loadEnabledStatus();
    }
  }

  Future<void> _loadEnabledStatus() async {
    try {
      final enabled = await AccountRepository().isEuWithdrawalEnabled();
      if (mounted) setState(() => _enabled = enabled);
    } catch (e) {
      debugPrint('⚠️ EU withdrawal status check failed: $e');
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_enabled) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 16),
      child: TextButton(
        key: const ValueKey('guest_eu_withdraw_link'),
        onPressed: () => GuestEuWithdrawalPage.navigate(context),
        child: Text(
          AppLocalizations.of(context)!.accountEuWithdraw,
          style: const TextStyle(
            fontFamily: 'Roboto',
            fontWeight: FontWeight.w500,
            fontSize: 14,
            color: AppColors.primary500,
          ),
        ),
      ),
    );
  }
}
