import '../../../core/api/store_api.dart';
import 'store_models.dart';

/// Repositorio del storefront REST (`/api/v1/store/*`).
///
/// Reemplaza a los repositorios GraphQL de Bagisto para todas las
/// operaciones de comprador: catálogo, carrito, checkout, pedidos,
/// cliente, reseñas y favoritos.
class StoreRepository {
  // ─── Catálogo ────────────────────────────────────────────────────

  Future<({List<StoreProduct> products, int page, int pages, int total})> products({
    String? q,
    String? categoryId,
    String? stallId,
    String? marketId,
    bool promo = false,
    double? minPrice,
    double? maxPrice,
    String sort = 'newest',
    int page = 1,
    int take = 24,
  }) async {
    final data = await StoreApi.get<Map<String, dynamic>>(
      '/api/v1/store/products',
      query: {
        if (q != null && q.isNotEmpty) 'q': q,
        if (categoryId != null) 'categoryId': categoryId,
        if (stallId != null) 'stallId': stallId,
        if (marketId != null) 'marketId': marketId,
        if (promo) 'promo': '1',
        if (minPrice != null) 'minPrice': minPrice,
        if (maxPrice != null) 'maxPrice': maxPrice,
        'sort': sort,
        'page': page,
        'take': take,
      },
    );
    return (
      products: _list(data['products']).map(StoreProduct.fromJson).toList(),
      page: _int(data['page'], page),
      pages: _int(data['pages'], 1),
      total: _int(data['total'], 0),
    );
  }

  Future<StoreProduct?> product(String id) async {
    try {
      final data = await StoreApi.get<Map<String, dynamic>>(
        '/api/v1/store/products/$id',
      );
      final p = data['product'];
      return p is Map ? StoreProduct.fromJson(Map<String, dynamic>.from(p)) : null;
    } on StoreApiException catch (e) {
      if (e.message.contains('no encontrado') || e.message.contains('404')) return null;
      rethrow;
    }
  }

  Future<List<StoreCategory>> categories({String? marketId}) async {
    final data = await StoreApi.get<Map<String, dynamic>>(
      '/api/v1/store/categories',
      query: {if (marketId != null) 'marketId': marketId},
    );
    return _list(data['categories']).map(StoreCategory.fromJson).toList();
  }

  Future<List<StoreMarket>> markets() async {
    final data = await StoreApi.get<Map<String, dynamic>>('/api/v1/store/markets');
    return _list(data['markets']).map(StoreMarket.fromJson).toList();
  }

  Future<List<StoreStall>> stalls({required String marketId}) async {
    final data = await StoreApi.get<Map<String, dynamic>>(
      '/api/v1/store/stalls',
      query: {'marketId': marketId},
    );
    return _list(data['stalls']).map(StoreStall.fromJson).toList();
  }

  Future<({List<StoreProduct> products, List<StoreStall> stalls})> search(String q, {int take = 20}) async {
    final data = await StoreApi.get<Map<String, dynamic>>(
      '/api/v1/store/search',
      query: {'q': q, 'take': take},
    );
    return (
      products: _list(data['products']).map(StoreProduct.fromJson).toList(),
      stalls: _list(data['stalls']).map(StoreStall.fromJson).toList(),
    );
  }

  Future<List<StoreReview>> productReviews(String productId, {int page = 1}) async {
    final data = await StoreApi.get<Map<String, dynamic>>(
      '/api/v1/store/products/$productId/reviews',
      query: {'page': page},
    );
    return _list(data['reviews']).map(StoreReview.fromJson).toList();
  }

  // ─── Carrito ─────────────────────────────────────────────────────

  Future<StoreCart> cart() async {
    final data = await StoreApi.get<Map<String, dynamic>>('/api/v1/store/cart');
    return StoreCart.fromJson(Map<String, dynamic>.from(data['cart']));
  }

  Future<StoreCart> addToCart(String productId, {String? variantId, int quantity = 1}) async {
    final data = await StoreApi.post<Map<String, dynamic>>(
      '/api/v1/store/cart/items',
      data: {'productId': productId, 'variantId': variantId, 'quantity': quantity},
    );
    return StoreCart.fromJson(Map<String, dynamic>.from(data['cart']));
  }

  Future<StoreCart> updateCartItem(String itemId, int quantity) async {
    final data = await StoreApi.patch<Map<String, dynamic>>(
      '/api/v1/store/cart/items/$itemId',
      data: {'quantity': quantity},
    );
    return StoreCart.fromJson(Map<String, dynamic>.from(data['cart']));
  }

  Future<StoreCart> removeCartItem(String itemId) async {
    final data = await StoreApi.delete<Map<String, dynamic>>(
      '/api/v1/store/cart/items/$itemId',
    );
    return StoreCart.fromJson(Map<String, dynamic>.from(data['cart']));
  }

  Future<StoreCart> applyCoupon(String code) async {
    final data = await StoreApi.post<Map<String, dynamic>>(
      '/api/v1/store/cart/coupon',
      data: {'code': code},
    );
    return StoreCart.fromJson(Map<String, dynamic>.from(data['cart']));
  }

  Future<StoreCart> removeCoupon() async {
    final data = await StoreApi.delete<Map<String, dynamic>>(
      '/api/v1/store/cart/coupon',
    );
    return StoreCart.fromJson(Map<String, dynamic>.from(data['cart']));
  }

  // ─── Checkout ────────────────────────────────────────────────────

  Future<CheckoutPreview> checkoutPreview() async {
    final data = await StoreApi.post<Map<String, dynamic>>(
      '/api/v1/store/checkout/preview',
      data: const {},
    );
    return CheckoutPreview.fromJson(data);
  }

  Future<({List<StoreOrder> orders, List<CheckoutPayment> payments})> checkout({
    required String paymentMethod, // PAY_AT_STALL | CODI
    String? customerName,
    String? customerPhone,
    String? customerEmail,
    String? notes,
    String? addressId,
    Map<String, dynamic>? deliveryAddress,
    String? idempotencyKey,
  }) async {
    final data = await StoreApi.post<Map<String, dynamic>>(
      '/api/v1/store/checkout',
      data: {
        'paymentMethod': paymentMethod,
        if (customerName != null) 'customerName': customerName,
        if (customerPhone != null) 'customerPhone': customerPhone,
        if (customerEmail != null) 'customerEmail': customerEmail,
        if (notes != null) 'notes': notes,
        if (addressId != null) 'addressId': addressId,
        if (deliveryAddress != null) 'deliveryAddress': deliveryAddress,
        if (idempotencyKey != null) 'idempotencyKey': idempotencyKey,
      },
    );
    return (
      orders: _list(data['orders']).map(StoreOrder.fromJson).toList(),
      payments: _list(data['payments']).map(CheckoutPayment.fromJson).toList(),
    );
  }

  // ─── Pedidos ─────────────────────────────────────────────────────

  Future<List<StoreOrder>> orders() async {
    final data = await StoreApi.get<Map<String, dynamic>>('/api/v1/store/orders');
    return _list(data['orders']).map(StoreOrder.fromJson).toList();
  }

  Future<StoreOrder?> order(String id) async {
    try {
      final data = await StoreApi.get<Map<String, dynamic>>('/api/v1/store/orders/$id');
      final o = data['order'];
      return o is Map ? StoreOrder.fromJson(Map<String, dynamic>.from(o)) : null;
    } on StoreApiException {
      return null;
    }
  }

  Future<StoreOrder> cancelOrder(String id) async {
    final data = await StoreApi.post<Map<String, dynamic>>(
      '/api/v1/store/orders/$id/cancel',
    );
    return StoreOrder.fromJson(Map<String, dynamic>.from(data['order']));
  }

  // ─── Cliente ─────────────────────────────────────────────────────

  Future<StoreProfile> profile() async {
    final data = await StoreApi.get<Map<String, dynamic>>('/api/v1/store/customer/profile');
    return StoreProfile.fromJson(Map<String, dynamic>.from(data['profile']));
  }

  Future<StoreProfile> updateProfile({String? name, String? phone}) async {
    final data = await StoreApi.patch<Map<String, dynamic>>(
      '/api/v1/store/customer/profile',
      data: {if (name != null) 'name': name, 'phone': phone},
    );
    return StoreProfile.fromJson(Map<String, dynamic>.from(data['profile']));
  }

  Future<List<StoreAddress>> addresses() async {
    final data = await StoreApi.get<Map<String, dynamic>>('/api/v1/store/customer/addresses');
    return _list(data['addresses']).map(StoreAddress.fromJson).toList();
  }

  Future<StoreAddress> createAddress(StoreAddress address) async {
    final data = await StoreApi.post<Map<String, dynamic>>(
      '/api/v1/store/customer/addresses',
      data: {
        'label': address.label,
        'recipientName': address.recipientName,
        'phone': address.phone,
        'line1': address.line1,
        'line2': address.line2,
        'city': address.city,
        'state': address.state,
        'postalCode': address.postalCode,
        'country': address.country,
        'isDefault': address.isDefault,
      }..removeWhere((_, v) => v == null),
    );
    return StoreAddress.fromJson(Map<String, dynamic>.from(data['address']));
  }

  Future<StoreAddress> updateAddress(StoreAddress address) async {
    final data = await StoreApi.patch<Map<String, dynamic>>(
      '/api/v1/store/customer/addresses/${address.id}',
      data: {
        'label': address.label,
        'recipientName': address.recipientName,
        'phone': address.phone,
        'line1': address.line1,
        'line2': address.line2,
        'city': address.city,
        'state': address.state,
        'postalCode': address.postalCode,
        'isDefault': address.isDefault,
      }..removeWhere((_, v) => v == null),
    );
    return StoreAddress.fromJson(Map<String, dynamic>.from(data['address']));
  }

  Future<void> deleteAddress(String id) async {
    await StoreApi.delete<dynamic>('/api/v1/store/customer/addresses/$id');
  }

  // ─── Reseñas y favoritos ─────────────────────────────────────────

  Future<void> addReview(String productId, {required int rating, String? comment}) async {
    await StoreApi.post<dynamic>(
      '/api/v1/store/products/$productId/reviews',
      data: {if (comment != null && comment.isNotEmpty) 'comment': comment, 'rating': rating},
    );
  }

  /// GET /api/v1/store/favorites — favoritos del comprador autenticado.
  Future<List<StoreProduct>> favorites() async {
    final data = await StoreApi.get<Map<String, dynamic>>('/api/v1/store/favorites');
    return _list(data['favorites'])
        .map((f) => f['product'])
        .whereType<Map>()
        .map((p) => StoreProduct.fromJson(Map<String, dynamic>.from(p)))
        .toList();
  }

  Future<void> addFavorite(String productId) async {
    await StoreApi.post<dynamic>(
      '/api/v1/store/favorites',
      data: {'productId': productId},
    );
  }

  Future<void> removeFavorite(String productId) async {
    await StoreApi.delete<dynamic>(
      '/api/v1/store/favorites',
      data: {'productId': productId},
    );
  }

  // ─── helpers ─────────────────────────────────────────────────────

  static List<Map<String, dynamic>> _list(dynamic v) => v is List
      ? v
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList()
      : const [];
  static int _int(dynamic v, [int fallback = 0]) =>
      v == null ? fallback : (v is int ? v : int.tryParse('$v') ?? fallback);
}
