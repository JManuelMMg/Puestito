import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:graphql_flutter/graphql_flutter.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'l10n/app_localizations.dart';
import 'core/locale/locale_resolution.dart';
import 'core/channel/channel_bootstrap_service.dart';
import 'core/graphql/graphql_client.dart';
import 'core/currency/currency_cubit.dart';
import 'core/currency/currency_formatter.dart';
import 'core/locale/locale_cubit.dart';
import 'core/channel/channel_logo_cubit.dart';
import 'core/navigation/route_observer.dart';
import 'core/theme/app_theme.dart';
import 'core/theme/theme_cubit.dart';
import 'core/wishlist/wishlist_cubit.dart';
import 'core/store_config/store_config_cubit.dart';
import 'core/store_config/store_config_repository.dart';
import 'core/error/error_mapper.dart';
import 'core/widgets/app_update_gate.dart';
import 'features/auth/data/repository/auth_repository.dart';
import 'features/auth/presentation/bloc/auth_bloc.dart';
import 'features/category/data/repository/category_repository.dart';
import 'features/category/presentation/bloc/category_bloc.dart';
import 'features/cart/data/repository/cart_repository.dart';
import 'features/cart/presentation/bloc/cart_bloc.dart';
import 'features/home/data/repository/home_repository.dart';
import 'features/home/presentation/bloc/home_bloc.dart';
import 'features/home/presentation/pages/main_shell.dart';
import 'features/splash/presentation/splash_screen.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Only what the first frame genuinely needs is awaited here. Anything that
  // talks to the network or to a native SDK is bounded, because a stall
  // before runApp leaves the app on the splash screen with no way out.

  try {
    await initHiveForFlutter();
  } catch (e) {
    debugPrint('Hive init failed (using in-memory cache): $e');
  }

  final prefs = await SharedPreferences.getInstance();
  CurrencyFormatter.initialize(prefs);

  // The channel supplies the default locale and currency, so the first frame
  // is better with it -- but not at the cost of never arriving.
  try {
    await ChannelBootstrapService(
      client: GraphQLClientProvider.buildClient(),
      prefs: prefs,
    ).bootstrap().timeout(const Duration(seconds: 8));
  } catch (e) {
    debugPrint('Channel bootstrap error: $e');
  }

  runApp(BagistoApp(prefs: prefs));
}

class BagistoApp extends StatelessWidget {
  final SharedPreferences prefs;

  const BagistoApp({super.key, required this.prefs});

  @override
  Widget build(BuildContext context) {
    final clientNotifier = GraphQLClientProvider.client;

    return GraphQLProvider(
      client: clientNotifier,
      child: MultiRepositoryProvider(
        providers: [
          RepositoryProvider<CategoryRepository>(
            create: (_) => CategoryRepository(client: clientNotifier.value),
          ),
          RepositoryProvider<CartRepository>(
            create: (_) => CartRepository(client: clientNotifier.value),
          ),
          RepositoryProvider<AuthRepository>(
            create: (_) => AuthRepository(client: clientNotifier.value),
          ),
          RepositoryProvider<HomeRepository>(
            create: (_) => HomeRepository(client: clientNotifier.value),
          ),
        ],
        child: MultiBlocProvider(
          providers: [
            BlocProvider(create: (_) => ThemeCubit()..initialize(prefs)),
            BlocProvider(create: (_) => CurrencyCubit()..initialize(prefs)),
            BlocProvider(create: (_) => LocaleCubit()..initialize(prefs)),
            BlocProvider(create: (_) => ChannelLogoCubit()..initialize(prefs)),
            BlocProvider(
              create: (ctx) =>
                  AuthBloc(repository: ctx.read<AuthRepository>())
                    ..add(const AuthCheckStatus()),
            ),
            BlocProvider(
              create: (ctx) =>
                  CategoryBloc(repository: ctx.read<CategoryRepository>())
                    ..add(LoadCategories()),
            ),
            BlocProvider(
              create: (ctx) =>
                  CartBloc(repository: ctx.read<CartRepository>())
                    ..add(LoadCart()),
            ),
            BlocProvider(
              create: (ctx) =>
                  HomeBloc(repository: ctx.read<HomeRepository>())
                    ..add(const LoadHome()),
            ),
            BlocProvider(create: (_) => WishlistCubit()..loadWishlist()),
            BlocProvider(
              create: (_) => StoreConfigCubit(
                repository: StoreConfigRepository(client: clientNotifier.value),
              )..load(),
            ),
          ],
          child: const _AppWithAuthCartSync(),
        ),
      ),
    );
  }
}

/// Widget that listens to AuthBloc state changes and synchronizes the CartBloc.
///
/// This is the Flutter equivalent of the Next.js SessionSync + useMergeCart:
///
///  • On login  → fires [OnUserLoggedIn] which switches the cart bearer token
///    to the auth access token and merges the guest cart into the user's cart.
///
///  • On logout → fires [OnUserLoggedOut] which resets cart state and
///    creates a fresh guest cart session.
class _AppWithAuthCartSync extends StatefulWidget {
  const _AppWithAuthCartSync();

  @override
  State<_AppWithAuthCartSync> createState() => _AppWithAuthCartSyncState();
}

class _AppWithAuthCartSyncState extends State<_AppWithAuthCartSync> {
  /// Track previous auth state to detect transitions (login / logout).
  bool _wasAuthenticated = false;
  String? _lastAuthToken;
  bool _initialAuthCheckDone = false;
  bool _logoutSyncTriggered = false;

  @override
  Widget build(BuildContext context) {
    return BlocListener<AuthBloc, AuthState>(
      listener: (context, authState) {
        final cartBloc = context.read<CartBloc>();

        // On first auth state, sync the cart if user is already authenticated
        if (!_initialAuthCheckDone) {
          _initialAuthCheckDone = true;
          if (authState is AuthAuthenticated) {
            _wasAuthenticated = true;
            _lastAuthToken = authState.token;
            debugPrint(
              '🔄 Auth→Cart sync: user already logged in — firing OnUserLoggedIn',
            );
            cartBloc.add(OnUserLoggedIn(authToken: authState.token));
            context.read<WishlistCubit>().loadWishlist();
            return;
          }
        }

        if (authState is AuthAuthenticated) {
          // User just logged in — sync the cart
          if (!_wasAuthenticated || _lastAuthToken != authState.token) {
            debugPrint(
              '🔄 Auth→Cart sync: user logged in — firing OnUserLoggedIn',
            );
            cartBloc.add(OnUserLoggedIn(authToken: authState.token));
            context.read<WishlistCubit>().loadWishlist();
            _wasAuthenticated = true;
            _lastAuthToken = authState.token;
            _logoutSyncTriggered = false;
          }
        } else if (authState is AuthLoading) {
          // Logout flow enters loading while token is still available.
          // Trigger cart reset here so we can clear user cart data promptly.
          if (_wasAuthenticated && !_logoutSyncTriggered) {
            debugPrint(
              '🔄 Auth→Cart sync: auth loading after login — firing OnUserLoggedOut',
            );
            cartBloc.add(const OnUserLoggedOut());
            context.read<WishlistCubit>().clearWishlist();
            _logoutSyncTriggered = true;
          }
        } else if (authState is AuthUnauthenticated) {
          // User just logged out — reset the cart
          if (_wasAuthenticated && !_logoutSyncTriggered) {
            debugPrint(
              '🔄 Auth→Cart sync: user logged out — firing OnUserLoggedOut',
            );
            cartBloc.add(const OnUserLoggedOut());
            context.read<WishlistCubit>().clearWishlist();
          }
          _wasAuthenticated = false;
          _lastAuthToken = null;
          _logoutSyncTriggered = false;
        }
      },
      child: MultiBlocListener(
        listeners: [
          BlocListener<LocaleCubit, Locale?>(
            listenWhen: (previous, current) =>
                current != null &&
                previous?.languageCode != current.languageCode,
            listener: (context, state) async {
              final homeBloc = context.read<HomeBloc>();
              final categoryBloc = context.read<CategoryBloc>();
              final cartBloc = context.read<CartBloc>();
              final storeConfigCubit = context.read<StoreConfigCubit>();
              await GraphQLClientProvider.clearCache();
              homeBloc.add(const RefreshHome());
              categoryBloc.add(LoadCategories());
              cartBloc.add(LoadCart());
              storeConfigCubit.load();
            },
          ),
          BlocListener<CurrencyCubit, String?>(
            listenWhen: (previous, current) =>
                current != null && previous != current,
            listener: (context, state) async {
              final homeBloc = context.read<HomeBloc>();
              final categoryBloc = context.read<CategoryBloc>();
              final cartBloc = context.read<CartBloc>();
              final storeConfigCubit = context.read<StoreConfigCubit>();
              await GraphQLClientProvider.clearCache();
              homeBloc.add(const RefreshHome());
              categoryBloc.add(LoadCategories());
              cartBloc.add(LoadCart());
              storeConfigCubit.load();
            },
          ),
        ],
        child: BlocBuilder<ThemeCubit, ThemeMode>(
          builder: (context, themeMode) => BlocBuilder<LocaleCubit, Locale?>(
            builder: (context, appLocale) {
              final locale = appLocale;
              ErrorMapper.updateLocale(
                resolveAppLocale(locale, AppLocalizations.supportedLocales),
              );
              return MaterialApp(
                onGenerateTitle: (context) =>
                    AppLocalizations.of(context)!.appTitle,
                debugShowCheckedModeBanner: false,
                navigatorObservers: [appRouteObserver],
                theme: AppTheme.lightTheme,
                darkTheme: AppTheme.darkTheme,
                themeMode: themeMode,
                locale: locale,
                localizationsDelegates: [
                  AppLocalizations.delegate,
                  GlobalMaterialLocalizations.delegate,
                  GlobalWidgetsLocalizations.delegate,
                  GlobalCupertinoLocalizations.delegate,
                ],
                supportedLocales: AppLocalizations.supportedLocales,
                localeResolutionCallback: (deviceLocale, supported) =>
                    resolveAppLocale(locale ?? deviceLocale, supported),
                builder: (context, child) {
                  // Force the app's own typography scale — ignore the device's
                  // system font-size / Dynamic Type setting so layouts stay
                  // consistent and don't overflow on large-font devices.
                  return MediaQuery(
                    data: MediaQuery.of(
                      context,
                    ).copyWith(textScaler: TextScaler.noScaling),
                    child: child ?? const SizedBox.shrink(),
                  );
                },
                home: SplashScreen(
                  nextScreen: AppUpdateGate(
                    child: MainShell(key: MainShell.navigatorKey),
                  ),
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}
