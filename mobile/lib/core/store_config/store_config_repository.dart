import 'store_config.dart';

class StoreConfigException implements Exception {
  final String message;

  const StoreConfigException(this.message);

  @override
  String toString() => message;
}

/// Configuración pública de la tienda Puestito.
///
/// Antes leía `storeConfig` de Bagisto; ahora devuelve los valores estáticos
/// que reflejan las funcionalidades reales de la API REST propia.
class StoreConfigRepository {
  /// Compat: ya no hay cliente GraphQL.
  final dynamic client;

  StoreConfigRepository({dynamic client}) : client = client;

  static const StoreConfig _config = StoreConfig(
    wishlistEnabled: true,
    compareEnabled: false,
    imageSearchEnabled: false,
    socialShareEnabled: false,
    reviewerNameCensored: false,
    guestCheckoutEnabled: true,
    customerReviewEnabled: true,
    guestReviewEnabled: false,
    reorderEnabled: true,
    reviewSummary: 'review_counts',
    newsletterEnabled: true,
    minimumOrderEnabled: false,
    buyNowEnabled: true,
    cartSummary: 'display_item_quantity',
    cartPageEnabled: true,
    estimateShippingEnabled: false,
    cartCrossSellEnabled: false,
    loginRedirectTo: 'account',
    miniCartEnabled: true,
    orderNumberPrefix: 'P-',
    orderNumberLength: 6,
    orderNumberSuffix: '',
    taxCartDisplayPrices: 'both',
    taxCartDisplaySubtotal: 'both',
    taxCartDisplayShipping: 'both',
    taxCartShowBreakdown: false,
    taxOrderDisplayPrices: 'both',
    taxOrderDisplaySubtotal: 'both',
    taxOrderDisplayShipping: 'both',
  );

  Future<StoreConfig> fetch() async => _config;
}
