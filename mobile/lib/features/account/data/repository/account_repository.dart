import 'package:flutter/foundation.dart';
import 'package:graphql_flutter/graphql_flutter.dart';

import '../../../../core/currency/currency_formatter.dart';
import '../../../store/data/store_models.dart';
import '../../../store/data/store_repository.dart';
import '../models/account_models.dart';
import '../models/returns_models.dart';

void _logAccountApiMessage(String message) {
  debugPrint(message);
  // ignore: avoid_print
  print(message);
}

Map<String, dynamic> buildCustomerAddressMutationInput({
  int? addressId,
  required String firstName,
  required String lastName,
  required String address,
  required String city,
  required String state,
  required String country,
  required String postcode,
  required String phone,
  String? email,
  bool defaultAddress = false,
}) {
  final input = <String, dynamic>{
    'firstName': firstName,
    'lastName': lastName,
    'address1': address,
    'city': city,
    'state': state,
    'country': country,
    'postcode': postcode,
    'phone': phone,
    'defaultAddress': defaultAddress,
  };

  if (addressId != null) {
    input['addressId'] = addressId;
  }

  if (email != null && email.isNotEmpty) {
    input['email'] = email;
  }

  return input;
}

Map<String, dynamic> buildSetDefaultCustomerAddressMutationInput({
  required CustomerAddress address,
}) {
  return buildCustomerAddressMutationInput(
    addressId: address.numericId,
    firstName: address.firstName,
    lastName: address.lastName,
    address: address.address,
    city: address.city,
    state: address.state,
    country: address.country,
    postcode: address.zipCode,
    phone: address.phone ?? '',
    email: address.email,
    defaultAddress: true,
  );
}

/// Repositorio de la cuenta del comprador sobre la API REST propia
/// (`/api/v1/store/*` + `/api/v1/auth/*`).
///
/// Cubre perfil, direcciones, pedidos, reseñas y favoritos. Las funciones
/// exclusivas de Bagisto (devoluciones, facturas, envíos, EU withdrawal,
/// comparar productos, descargables, reservas) no existen en Puestito y
/// devuelven colecciones vacías o errores controlados para que la UI
/// muestre estados vacíos en lugar de romperse.
class AccountRepository {
  /// Compat: se conserva el parámetro `client` porque las pantallas aún
  /// construyen el repositorio con el cliente GraphQL legado; ya no se usa.
  final GraphQLClient? client;

  final StoreRepository _store = StoreRepository();

  AccountRepository({GraphQLClient? client}) : client = client;

  // ─── Conversores REST → modelos de presentación ──────────────────

  static String _fmt(num? v) =>
      CurrencyFormatter.formatAmount(v, fractionDigits: 2);

  static ({String first, String last}) _splitName(String full) {
    final parts = full.trim().split(RegExp(r'\s+'));
    if (parts.isEmpty || parts.first.isEmpty) return (first: '', last: '');
    if (parts.length == 1) return (first: parts.first, last: '');
    return (first: parts.first, last: parts.sublist(1).join(' '));
  }

  static CustomerProfile _profileFromStore(StoreProfile p) {
    final name = _splitName(p.name);
    return CustomerProfile(
      id: p.id,
      firstName: name.first,
      lastName: name.last,
      email: p.email,
      phone: p.phone,
      isVerified: true,
    );
  }

  static CustomerAddress _addressFromStore(StoreAddress a) {
    final name = _splitName(a.recipientName);
    final lines = [a.line1, if (a.line2 != null && a.line2!.isNotEmpty) a.line2!];
    return CustomerAddress(
      id: a.id,
      firstName: name.first,
      lastName: name.last,
      address: lines.join(', '),
      city: a.city,
      state: a.state ?? '',
      country: a.country,
      zipCode: a.postalCode ?? '',
      phone: a.phone,
      isDefault: a.isDefault,
      useForShipping: a.isDefault,
    );
  }

  static StoreAddress _addressToStore({
    String? id,
    required String firstName,
    required String lastName,
    required String address,
    required String city,
    required String state,
    required String country,
    required String postcode,
    required String phone,
    String? email,
    bool defaultAddress = false,
    bool? isDefault,
  }) {
    final recipient = '$firstName $lastName'.trim();
    return StoreAddress(
      id: id ?? '',
      label: (email != null && email.isNotEmpty) ? email : null,
      recipientName: recipient.isEmpty ? 'Cliente' : recipient,
      phone: phone.isEmpty ? null : phone,
      line1: address,
      city: city,
      state: state.isEmpty ? null : state,
      postalCode: postcode.isEmpty ? null : postcode,
      country: country.isEmpty ? 'MX' : country,
      isDefault: isDefault ?? defaultAddress,
    );
  }

  static RecentOrder _recentOrderFromStore(StoreOrder o) => RecentOrder(
        id: o.id,
        incrementId: o.number,
        status: o.status,
        createdAt: o.createdAt?.toIso8601String(),
        grandTotal: o.total,
        currencyCode: 'MXN',
        itemCount: o.itemCount,
      );

  static CustomerOrder _customerOrderFromStore(StoreOrder o) {
    final name = _splitName(o.customerName ?? '');
    return CustomerOrder(
      id: o.id,
      incrementId: o.number,
      status: o.status,
      grandTotal: o.total,
      subTotal: o.subtotal,
      discountAmount: o.discount,
      totalItemCount: o.itemCount,
      totalQtyOrdered: o.itemCount,
      couponCode: o.couponCode,
      orderCurrencyCode: 'MXN',
      baseCurrencyCode: 'MXN',
      customerFirstName: name.first.isEmpty ? null : name.first,
      customerLastName: name.last.isEmpty ? null : name.last,
      createdAt: o.createdAt?.toIso8601String(),
    );
  }

  static OrderDetail _orderDetailFromStore(StoreOrder o) {
    final name = _splitName(o.customerName ?? '');
    final addr = o.deliveryAddress;
    OrderAddress? shipping;
    if (addr != null) {
      shipping = OrderAddress(
        firstName: addr['recipientName']?.toString(),
        address: [
          addr['line1'],
          if (addr['line2'] != null) addr['line2'],
        ].where((v) => v != null && '$v'.isNotEmpty).join(', '),
        city: addr['city']?.toString(),
        state: addr['state']?.toString(),
        postcode: addr['postalCode']?.toString(),
        country: addr['country']?.toString(),
        phone: o.customerPhone,
      );
    }
    return OrderDetail(
      id: o.id,
      incrementId: o.number,
      status: o.status,
      grandTotal: o.total,
      subTotal: o.subtotal,
      discountAmount: o.discount,
      totalItemCount: o.itemCount,
      totalQtyOrdered: o.itemCount,
      couponCode: o.couponCode,
      orderCurrencyCode: 'MXN',
      baseCurrencyCode: 'MXN',
      customerFirstName: name.first.isEmpty ? null : name.first,
      customerLastName: name.last.isEmpty ? null : name.last,
      createdAt: o.createdAt?.toIso8601String(),
      items: o.items
          .map(
            (i) => OrderItem(
              id: i.id,
              name: i.name,
              qtyOrdered: i.quantity.round(),
              price: i.unitPrice,
              total: i.total,
            ),
          )
          .toList(),
      shippingAddress: shipping,
      billingAddress: shipping,
      payment: OrderPayment(method: o.paymentMethod, methodTitle: o.paymentMethod),
    );
  }

  static WishlistItem _wishlistItemFromStore(StoreProduct p) => WishlistItem(
        id: p.id,
        name: p.name,
        sku: p.sku,
        price: p.price,
        specialPrice: (p.promoPrice != null && p.promoPrice! < p.price)
            ? p.promoPrice
            : null,
        baseImageUrl: p.imageUrl,
        urlKey: p.id,
      );

  static ProductReview _reviewFromStore(StoreReview r, {String? productId}) =>
      ProductReview(
        id: r.id,
        productId: null,
        name: r.authorName,
        title: '',
        rating: r.rating,
        comment: r.comment ?? '',
        status: 'approved',
        createdAt: r.createdAt?.toIso8601String(),
        attachments: const [],
      );

  /// Tuple vacio estandar para listas paginadas cursor-based.
  static Never _unsupported(String feature) =>
      throw AccountException('$feature no está disponible en Puestito');

  // ─── Configuración de tienda ─────────────────────────────────────

  /// Puestito opera en español (México) e inglés con moneda MXN.
  Future<List<ShopLocale>> getLocales() async => const [
        ShopLocale(
          id: 'es',
          code: 'es',
          name: 'Español',
          direction: 'ltr',
        ),
        ShopLocale(
          id: 'en',
          code: 'en',
          name: 'English',
          direction: 'ltr',
        ),
      ];

  Future<List<ShopCurrency>> getCurrencies() async => const [
        ShopCurrency(
          id: 'mxn',
          code: 'MXN',
          name: 'Mexican Peso',
          symbol: r'$',
        ),
      ];

  // ─── Perfil ──────────────────────────────────────────────────────

  Future<CustomerProfile> getCustomerProfile() async {
    _logAccountApiMessage('👤 AccountRepo.getCustomerProfile (REST)');
    return _profileFromStore(await _store.profile());
  }

  Future<CustomerProfile> updateCustomerProfile({
    required String firstName,
    required String lastName,
    String? phone,
    String? gender,
    String? dateOfBirth,
    bool? subscribedToNewsLetter,
  }) async {
    _logAccountApiMessage('👤 AccountRepo.updateCustomerProfile (REST)');
    final name = '$firstName $lastName'.trim();
    return _profileFromStore(
      await _store.updateProfile(name: name.isEmpty ? null : name, phone: phone),
    );
  }

  Future<CustomerProfile> changeEmail({
    required String email,
    required String currentPassword,
  }) async =>
      _unsupported('El cambio de correo');

  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
    required String confirmPassword,
  }) async =>
      _unsupported('El cambio de contraseña');

  Future<void> deleteCustomerAccount({required String password}) async =>
      _unsupported('La eliminación de cuenta');

  // ─── Direcciones ─────────────────────────────────────────────────

  Future<List<CustomerAddress>> getCustomerAddresses({int first = 10}) async {
    _logAccountApiMessage('📍 AccountRepo.getCustomerAddresses (REST)');
    final addresses = await _store.addresses();
    return addresses.map(_addressFromStore).toList();
  }

  Future<CustomerAddress> createAddress({
    required String firstName,
    required String lastName,
    required String address,
    required String city,
    required String state,
    required String country,
    required String postcode,
    required String phone,
    String? email,
    String? companyName,
    String? vatId,
    bool defaultAddress = false,
  }) async {
    _logAccountApiMessage('📍 AccountRepo.createAddress (REST)');
    final created = await _store.createAddress(
      _addressToStore(
        firstName: firstName,
        lastName: lastName,
        address: address,
        city: city,
        state: state,
        country: country,
        postcode: postcode,
        phone: phone,
        email: email,
        defaultAddress: defaultAddress,
      ),
    );
    return _addressFromStore(created);
  }

  Future<CustomerAddress> updateAddress({
    required String addressId,
    required String firstName,
    required String lastName,
    required String address,
    required String city,
    required String state,
    required String country,
    required String postcode,
    required String phone,
    String? email,
    String? companyName,
    String? vatId,
    bool defaultAddress = false,
  }) async {
    _logAccountApiMessage('📍 AccountRepo.updateAddress (REST)');
    final updated = await _store.updateAddress(
      _addressToStore(
        id: addressId,
        firstName: firstName,
        lastName: lastName,
        address: address,
        city: city,
        state: state,
        country: country,
        postcode: postcode,
        phone: phone,
        email: email,
        isDefault: defaultAddress,
      ),
    );
    return _addressFromStore(updated);
  }

  /// Marca una dirección como predeterminada (el backend desmarca las demás).
  Future<CustomerAddress> setDefaultAddress({
    required String addressId,
    required String firstName,
    required String lastName,
    required String address,
    required String city,
    required String state,
    required String country,
    required String postcode,
    required String phone,
    String? email,
  }) async {
    _logAccountApiMessage('📍 AccountRepo.setDefaultAddress (REST)');
    final updated = await _store.updateAddress(
      _addressToStore(
        id: addressId,
        firstName: firstName,
        lastName: lastName,
        address: address,
        city: city,
        state: state,
        country: country,
        postcode: postcode,
        phone: phone,
        email: email,
        isDefault: true,
      ),
    );
    return _addressFromStore(updated);
  }

  Future<void> deleteAddress({required String addressId}) async {
    _logAccountApiMessage('📍 AccountRepo.deleteAddress (REST)');
    await _store.deleteAddress(addressId);
  }

  // ─── Pedidos ─────────────────────────────────────────────────────

  Future<List<RecentOrder>> getRecentOrders({int first = 5}) async {
    _logAccountApiMessage('📦 AccountRepo.getRecentOrders (REST)');
    final orders = await _store.orders();
    return orders.take(first).map(_recentOrderFromStore).toList();
  }

  /// Fetch customer orders (cursor `after`/`status` de Bagisto se ignoran;
  /// la API REST devuelve todos los pedidos del comprador).
  Future<
    ({
      List<CustomerOrder> orders,
      int totalCount,
      bool hasNextPage,
      String? endCursor,
    })
  >
  getCustomerOrders({int first = 20, String? after, String? status}) async {
    _logAccountApiMessage('📦 AccountRepo.getCustomerOrders (REST)');
    final all = await _store.orders();
    final filtered = status == null || status.isEmpty
        ? all
        : all.where((o) => o.status.toLowerCase() == status.toLowerCase()).toList();
    return (
      orders: filtered.take(first).map(_customerOrderFromStore).toList(),
      totalCount: filtered.length,
      hasNextPage: false,
      endCursor: null,
    );
  }

  Future<OrderDetail> getCustomerOrder(String orderId) async {
    _logAccountApiMessage('📦 AccountRepo.getCustomerOrder (REST)');
    final order = await _store.order(orderId);
    if (order == null) {
      throw AccountException('Pedido no encontrado');
    }
    return _orderDetailFromStore(order);
  }

  /// Cancela un pedido del comprador (solo si el backend lo permite).
  Future<({bool success, String message, String orderId, String status})>
      cancelOrder({required String orderId}) async {
    _logAccountApiMessage('📦 AccountRepo.cancelOrder (REST)');
    try {
      final order = await _store.cancelOrder(orderId);
      return (
        success: true,
        message: 'Pedido cancelado',
        orderId: order.id,
        status: order.status,
      );
    } catch (e) {
      return (success: false, message: '$e', orderId: orderId, status: '');
    }
  }

  /// Re-pedir un pedido completo no está soportado por la API REST.
  Future<({bool success, String message, String orderId, int itemsAddedCount})>
      reorderOrder({required String orderId}) async {
    _logAccountApiMessage('📦 AccountRepo.reorderOrder (no soportado)');
    return (
      success: false,
      message: 'La recompra de pedidos no está disponible',
      orderId: orderId,
      itemsAddedCount: 0,
    );
  }

  // ─── Wishlist / favoritos ────────────────────────────────────────

  /// Favoritos del comprador (equivalente REST de la wishlist de Bagisto).
  Future<
    ({
      List<WishlistItem> items,
      int totalCount,
      bool hasNextPage,
      String? endCursor,
    })
  >
  getWishlist({int first = 20, String? after}) async {
    _logAccountApiMessage('❤️ AccountRepo.getWishlist (REST)');
    final favorites = await _store.favorites();
    return (
      items: favorites.take(first).map(_wishlistItemFromStore).toList(),
      totalCount: favorites.length,
      hasNextPage: false,
      endCursor: null,
    );
  }

  Future<void> deleteWishlistItem({required String id}) async {
    _logAccountApiMessage('❤️ AccountRepo.deleteWishlistItem (REST)');
    await _store.removeFavorite(id);
  }

  /// Agrega un favorito al carrito. Devuelve un mensaje para la UI.
  Future<String> moveWishlistToCart({
    required String wishlistItemId,
    int quantity = 1,
  }) async {
    _logAccountApiMessage('🛒 AccountRepo.moveWishlistToCart (REST)');
    await _store.addToCart(wishlistItemId, quantity: quantity);
    return 'Producto agregado al carrito';
  }

  Future<String?> addToWishlist({required String productId}) async {
    _logAccountApiMessage('❤️ AccountRepo.addToWishlist (REST)');
    await _store.addFavorite(productId);
    return productId;
  }

  // ─── Comparador ──────────────────────────────────────────────────

  /// Puestito no tiene comparador de productos.
  Future<({List<CompareItem> items, int totalCount})> getCompareItems({
    int first = 20,
    String? after,
  }) async =>
      (items: const <CompareItem>[], totalCount: 0);

  Future<void> deleteCompareItem(String id) async {}

  Future<void> deleteAllCompareItems() async {}

  Future<void> addToCompare({required String productId}) async =>
      _unsupported('La comparación de productos');

  // ─── Reseñas ─────────────────────────────────────────────────────

  /// Reseñas de un producto (`productId` es el id REST del producto).
  Future<({List<ProductReview> reviews, int totalCount})> getProductReviews({
    int first = 10,
    int? status,
    String? productId,
  }) async {
    _logAccountApiMessage('⭐ AccountRepo.getProductReviews (REST)');
    if (productId == null || productId.isEmpty) {
      return (reviews: const <ProductReview>[], totalCount: 0);
    }
    final reviews = await _store.productReviews(productId);
    return (
      reviews: reviews.take(first).map(_reviewFromStore).toList(),
      totalCount: reviews.length,
    );
  }

  /// Las reseñas del propio cliente no tienen endpoint dedicado; se
  /// devuelven vacías para que la UI muestre el estado vacío.
  Future<
    ({
      List<ProductReview> reviews,
      int totalCount,
      bool hasNextPage,
      String? endCursor,
    })
  >
  getCustomerReviews({int first = 10, String? after}) async => (
        reviews: const <ProductReview>[],
        totalCount: 0,
        hasNextPage: false,
        endCursor: null,
      );

  /// Crea una reseña para un producto. `title` y `attachmentPaths` no
  /// existen en la API REST; se combinan título+comentario en `comment`.
  Future<ProductReview> createProductReview({
    required String productId,
    required String title,
    required String comment,
    required int rating,
    required String name,
    List<String>? attachmentPaths,
  }) async {
    _logAccountApiMessage('📝 AccountRepo.createProductReview (REST)');
    final body = [
      if (title.trim().isNotEmpty) title.trim(),
      comment.trim(),
    ].where((s) => s.isNotEmpty).join('\n');
    await _store.addReview(
      productId,
      rating: rating.clamp(1, 5),
      comment: body.isEmpty ? null : body,
    );
    return ProductReview(
      productId: null,
      name: name,
      title: title,
      rating: rating,
      comment: comment,
      status: 'pending',
    );
  }

  // ─── Países / estados ────────────────────────────────────────────

  /// Puestito solo opera en México.
  Future<List<Country>> getCountries() async => const [
        Country(id: 'mx', numericId: 1, code: 'MX', name: 'Mexico'),
      ];

  Future<List<CountryState>> getCountryStates({required int countryId}) async =>
      const [];

  // ─── Funciones exclusivas de Bagisto (no soportadas) ─────────────

  Future<List<CustomerRefund>> getCustomerRefunds(int orderId) async =>
      const [];

  Future<BookingProductOrderRules?> getBookingProductOrderRules(
    int productId,
  ) async =>
      null;

  Future<List<CustomerOrder>> getReturnableOrders({String? incrementId}) async =>
      const [];

  Future<bool> isEuWithdrawalEnabled() async => false;

  Future<EuWithdrawal?> getEuWithdrawalForOrder(String orderId) async => null;

  Future<EuWithdrawal> createEuWithdrawal({
    required String orderId,
    String? reasonText,
  }) async =>
      _unsupported('La retractación de contrato');

  Future<GuestEuWithdrawalLinkResponse> createGuestEuWithdrawal({
    required String orderIncrementId,
    required String email,
  }) async =>
      _unsupported('La retractación de contrato');

  Future<
    ({
      List<OrderInvoice> invoices,
      int totalCount,
      bool hasNextPage,
      String? endCursor,
    })
  >
  getCustomerInvoices({
    int first = 20,
    String? after,
    String? orderId,
    String? state,
  }) async =>
      (
        invoices: const <OrderInvoice>[],
        totalCount: 0,
        hasNextPage: false,
        endCursor: null,
      );

  Future<OrderInvoice> getCustomerInvoice(int invoiceId) async =>
      _unsupported('Las facturas');

  Future<({List<OrderShipment> shipments, int totalCount})>
      getCustomerOrderShipments({required String orderId}) async =>
          (shipments: const <OrderShipment>[], totalCount: 0);

  Future<OrderShipment> getCustomerOrderShipment(int shipmentId) async =>
      _unsupported('Los envíos');

  Future<
    ({
      List<DownloadableProduct> products,
      int totalCount,
      bool hasNextPage,
      String? endCursor,
    })
  >
  getCustomerDownloadableProducts({int first = 10, String? after}) async => (
        products: const <DownloadableProduct>[],
        totalCount: 0,
        hasNextPage: false,
        endCursor: null,
      );

  Future<
    ({
      List<CustomerReturn> returns,
      int totalCount,
      bool hasNextPage,
      String? endCursor,
    })
  >
  getCustomerReturns({int first = 20, String? after, int? status}) async => (
        returns: const <CustomerReturn>[],
        totalCount: 0,
        hasNextPage: false,
        endCursor: null,
      );

  Future<CustomerReturn> getCustomerReturn(int returnId) async =>
      _unsupported('Las devoluciones');

  Future<List<ReturnableItem>> getReturnableItems(int orderId) async =>
      const [];

  Future<List<ReturnReason>> getReturnReasons(String resolutionType) async =>
      const [];

  Future<List<ReturnMessage>> getReturnMessages(int returnId) async =>
      const [];

  Future<CustomerReturn> createReturn({
    required int orderId,
    required int orderItemId,
    required int rmaQty,
    required String resolutionType,
    required int rmaReasonId,
    String? information,
    String? packageCondition,
    List<String> images = const [],
  }) async =>
      _unsupported('Las devoluciones');

  Future<CustomerReturn> cancelReturn(int returnId) =>
      _unsupported('Las devoluciones');

  Future<CustomerReturn> closeReturn(int returnId) =>
      _unsupported('Las devoluciones');

  Future<CustomerReturn> reopenReturn(int returnId) =>
      _unsupported('Las devoluciones');

  Future<ReturnMessage> sendReturnMessage({
    required int returnId,
    required String message,
    String? attachment,
    String? attachmentName,
  }) async =>
      _unsupported('Las devoluciones');
}

class AccountException implements Exception {
  final String message;

  const AccountException(this.message);

  @override
  String toString() => 'AccountException: $message';
}
