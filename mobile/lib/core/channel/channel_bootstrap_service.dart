import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../features/account/data/models/account_models.dart';
import '../../l10n/app_localizations.dart';
import '../currency/currency_cubit.dart';
import '../currency/currency_formatter.dart';
import '../locale/locale_cubit.dart';

/// Inicialización estática de canal/locale/moneda para Puestito.
///
/// Antes consultaba el "channel" de Bagisto (locales, currencies, logo).
/// Puestito es una sola tienda en México: español por defecto, MXN como
/// única moneda y sin logo remoto (se usa el asset de la app).
class ChannelBootstrapService {
  static const String _localesCacheKey = 'cached_shop_locales';
  static const String _currenciesCacheKey = 'cached_shop_currencies';

  /// Channel logo URL set in admin; absent when the channel has none.
  static const String logoUrlCacheKey = 'cached_channel_logo_url';

  /// Idiomas que soporta la app (coinciden con los ARB en `lib/l10n/`).
  static const List<ShopLocale> _locales = [
    ShopLocale(id: 'es', code: 'es', name: 'Español', direction: 'ltr'),
    ShopLocale(id: 'en', code: 'en', name: 'English', direction: 'ltr'),
    ShopLocale(id: 'ar', code: 'ar', name: 'العربية', direction: 'rtl'),
    ShopLocale(id: 'de', code: 'de', name: 'Deutsch', direction: 'ltr'),
    ShopLocale(id: 'fr', code: 'fr', name: 'Français', direction: 'ltr'),
    ShopLocale(id: 'it', code: 'it', name: 'Italiano', direction: 'ltr'),
    ShopLocale(id: 'nl', code: 'nl', name: 'Nederlands', direction: 'ltr'),
    ShopLocale(id: 'ru', code: 'ru', name: 'Русский', direction: 'ltr'),
    ShopLocale(id: 'tr', code: 'tr', name: 'Türkçe', direction: 'ltr'),
    ShopLocale(id: 'uk', code: 'uk', name: 'Українська', direction: 'ltr'),
  ];

  static const List<ShopCurrency> _currencies = [
    ShopCurrency(id: 'mxn', code: 'MXN', name: 'Mexican Peso', symbol: r'$'),
  ];

  final SharedPreferences prefs;

  const ChannelBootstrapService({required this.prefs});

  Future<void> bootstrap() async {
    debugPrint('🟡 ChannelBootstrapService.bootstrap (static)');

    await prefs.setString(
      _localesCacheKey,
      jsonEncode(_locales.map((l) => l.toJson()).toList()),
    );
    await prefs.setString(
      _currenciesCacheKey,
      jsonEncode(_currencies.map((c) => c.toJson()).toList()),
    );

    // Puestito no tiene logo remoto: se usa el asset de la app.
    await prefs.remove(logoUrlCacheKey);

    // Solo se escribe el default si el usuario no eligió preferencia.
    final savedLocale = prefs.getString(LocaleCubit.localeKey);
    if (savedLocale == null) {
      await prefs.setString(LocaleCubit.localeKey, 'es');
    }

    final savedCurrency = prefs.getString(CurrencyCubit.currencyKey);
    if (savedCurrency == null) {
      await CurrencyFormatter.updateSelectedCurrency('MXN', prefs: prefs);
    }

    await CurrencyFormatter.syncCurrencySymbols(
      {for (final c in _currencies) c.code.toUpperCase(): c.symbol},
      prefs: prefs,
    );

    debugPrint(
      '🟢 ChannelBootstrapService bootstrap complete: '
      '${_locales.length} locales, ${_currencies.length} currencies',
    );
  }

  /// Ya no hay logo remoto: conserva la firma para el cubit, devuelve null.
  static Future<String?> fetchChannelLogoUrl() async => null;

  /// Locales soportados (para UIs que listen la lista cacheada).
  static List<ShopLocale> get supportedLocales => _locales;

  /// Monedas soportadas.
  static List<ShopCurrency> get supportedCurrencies => _currencies;

  /// Idioma por defecto de la tienda.
  static String get defaultLocaleCode {
    final supported = AppLocalizations.supportedLocales
        .map((l) => l.languageCode.toLowerCase())
        .toSet();
    for (final locale in _locales) {
      if (supported.contains(locale.code.toLowerCase())) return locale.code;
    }
    return 'es';
  }
}
