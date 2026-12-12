import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_tab_bar.dart';
import '../../../../core/navigation/app_navigator.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../category/presentation/pages/category_page.dart';
import '../../../cart/presentation/pages/cart_page.dart';
import '../../../cart/presentation/bloc/cart_bloc.dart';
import '../../../auth/presentation/pages/account_page.dart';
import '../../../chat/presentation/canelito_chat_screen.dart';
import '../helpers/main_shell_navigation_helpers.dart';
import 'home_page.dart';
import '../../../../core/store_config/store_config.dart';

/// Main Shell with bottom navigation bar — modern e-commerce navigation.
///
/// Features:
///   • IndexedStack keeps all tabs alive (no rebuild on switch)
///   • AppNavigator InheritedWidget lets any child switch tabs
///   • Tab history stack: back button returns to the previous tab
///   • Android back button: previous tab → then exit
///   • Cart badge auto-updates from CartBloc
///
/// Tabs: Home(0) | Categories(1) | Cart(2) | Account(3)
class MainShell extends StatefulWidget {
  const MainShell({super.key});

  /// GlobalKey for accessing MainShellState from anywhere in the app
  static final GlobalKey<MainShellState> navigatorKey =
      GlobalKey<MainShellState>();

  @override
  State<MainShell> createState() => MainShellState();
}

class MainShellState extends State<MainShell> {
  int _currentIndex = 0; // Start on Home

  /// Tab history stack for proper back navigation.
  /// Stores the history of visited tabs so pressing back goes to the
  /// previous tab before exiting.
  final List<int> _tabHistory = [0]; // initial tab

  void switchToTab(int index) {
    final action = resolveMainShellTabRequest(
      currentIndex: _currentIndex,
      requestedIndex: index,
      cartPageEnabled: StoreConfig.of(context, listen: false).showCartPage,
    );

    if (action.shouldSwitchTabs) {
      setState(() {
        // Push current tab to history before switching
        if (_tabHistory.isEmpty || _tabHistory.last != _currentIndex) {
          _tabHistory.add(_currentIndex);
        }
        _currentIndex = index;
      });
    }

    if (action.shouldReloadCart) {
      context.read<CartBloc>().add(LoadCart());
    }
  }

  int get currentTab => _currentIndex;

  /// Handle Android/iOS back button: go to previous tab, then exit
  Future<bool> _onWillPop() async {
    // Skip the cart tab in history when the cart page is disabled.
    if (!StoreConfig.of(context, listen: false).showCartPage) {
      _tabHistory.removeWhere((tab) => tab == AppNavigator.cartTab);
    }
    if (_tabHistory.isNotEmpty) {
      final previousTab = _tabHistory.removeLast();
      setState(() => _currentIndex = previousTab);
      return false; // Don't exit app
    }
    return true; // Exit app
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final showCartPage = StoreConfig.of(context).showCartPage;
    // Cart page switched off while on the cart tab: show Home instead.
    final visibleIndex = !showCartPage && _currentIndex == AppNavigator.cartTab
        ? AppNavigator.homeTab
        : _currentIndex;

    // ignore: deprecated_member_use
    return WillPopScope(
      onWillPop: _onWillPop,
      child: AppNavigator(
        switchToTab: switchToTab,
        currentTab: () => _currentIndex,
        child: Scaffold(
          backgroundColor: PuestitoPalette.of(context).bgCanvas,
          extendBody: true,
          body: IndexedStack(
            index: visibleIndex,
            children: [
              const HomePage(),
              const CategoryPage(),
              CartPage(isActive: visibleIndex == AppNavigator.cartTab),
              AccountPage(isActive: _currentIndex == 3),
            ],
          ),
          bottomNavigationBar: _buildFloatingTabBar(context),
          floatingActionButton: Padding(
            padding: const EdgeInsets.only(bottom: 4),
            child: CanelitoFloatingButton(
              onTap: () {
                Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => const CanelitoChatScreen(),
                  ),
                );
              },
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildFloatingTabBar(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final showCartPage = StoreConfig.of(context).showCartPage;
    final cartCount = StoreConfig.of(context).cartCount(
      itemsCount: context.watch<CartBloc>().state.cart.itemsCount,
      itemsQty: context.watch<CartBloc>().state.cart.itemsQty,
    );

    final items = <PuestitoTabItem>[
      PuestitoTabItem(
        icon: Icons.home_outlined,
        activeIcon: Icons.home_rounded,
        label: l10n.mainTabHome,
      ),
      PuestitoTabItem(
        icon: Icons.explore_outlined,
        activeIcon: Icons.explore_rounded,
        label: l10n.mainTabCategories,
      ),
      if (showCartPage)
        PuestitoTabItem(
          icon: Icons.shopping_bag_outlined,
          activeIcon: Icons.shopping_bag_rounded,
          label: l10n.mainTabCart,
          badgeCount: cartCount,
        ),
      PuestitoTabItem(
        icon: Icons.person_outline_rounded,
        activeIcon: Icons.person_rounded,
        label: l10n.mainTabAccount,
      ),
    ];

    // Map logical tab index (0,1,2,3) to visible item index when cart is hidden
    final activeVisualIndex = !showCartPage && _currentIndex == 3
        ? 2
        : (!showCartPage && _currentIndex == 2 ? 0 : _currentIndex);

    return PuestitoFloatingTabBar(
      items: items,
      currentIndex: activeVisualIndex,
      onTap: (visualIdx) {
        if (!showCartPage && visualIdx == 2) {
          switchToTab(3);
        } else {
          switchToTab(visualIdx);
        }
      },
    );
  }
}
