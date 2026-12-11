import 'package:flutter/foundation.dart';
import 'package:graphql_flutter/graphql_flutter.dart';

import '../../../checkout/data/models/checkout_model.dart';
import '../../../category/data/models/product_model.dart';
import '../../../store/data/store_models.dart';
import '../../../store/data/store_repository.dart';
import '../models/cart_model.dart';

/// Repositorio del carrito del comprador sobre la API REST propia
/// (`/api/v1/store/cart*`). Sustituye al cliente GraphQL de Bagisto.
///
/// La sesión (invitado vs. autenticado) la resuelve [StoreApi] de forma
/// transparente: envía `x-guest-token` siempre y `Bearer` cuando hay
/// sesión; el backend fusiona ambos carritos al iniciar sesión.
class CartRepository {
  final StoreRepository _store = StoreRepository();

  /// Compat: el cliente GraphQL ya no se usa para el carrito, pero se
  /// conserva la referencia porque otras pantallas (checkout legado)
  /// todavía la leen.
  final GraphQLClient? client;

  CartRepository({this.client, String? initialToken});

  // ── Token management (legacy, no-op funcional) ───────────────────

  String? _token;
  bool _isGuest = true;

  /// Set the Bearer token for all subsequent cart API calls.
  /// En REST la sesión la maneja StoreApi/PuestitoApi; se conserva por
  /// compatibilidad con el CartBloc.
  void updateToken(String? token, {bool isGuest = true}) {
    _token = token;
    _isGuest = isGuest;
  }

  bool get isGuest => _isGuest;
  String? get currentToken => _token;

  /// Puestito permite checkout de invitado en todos los productos.
  Future<bool> guestCheckoutAllowed(Iterable<String> productIds) async => true;

  /// `guestCheckout` from the API: only an explicit off value (`0`) blocks;
  /// an empty value means the attribute is not set on the product.
  @visibleForTesting
  static bool allowsGuestCheckout(dynamic value) {
    if (value == null || value == true) return true;
    if (value == false) return false;
    final text = value.toString().trim();
    return text.isEmpty || text != '0';
  }

  // ── Modelo: StoreCart → CartModel ────────────────────────────────

  CartModel cartFromStore(StoreCart cart) {
    final items = cart.items
        .map(
          (i) => CartItemModel(
            id: i.id,
            cartId: cart.id,
            productId: i.productId,
            name: i.variantName != null
                ? '${i.name} — ${i.variantName}'
                : i.name,
            price: i.unitPrice,
            formattedPrice: null,
            total: i.total,
            formattedTotal: null,
            baseImage: i.imageUrl == null
                ? null
                : '{"medium_image_url":"${i.imageUrl}"}',
            quantity: i.quantity,
            type: 'simple',
            canChangeQty: i.inStock,
            options: [if (i.variantName != null) i.variantName!],
          ),
        )
        .toList();

    return CartModel(
      id: cart.id,
      subtotal: cart.subtotal,
      grandTotal: cart.subtotal,
      itemsCount: cart.itemCount,
      itemsQty: cart.itemCount,
      couponCode: cart.couponCode,
      isGuest: _isGuest,
      items: items,
    );
  }

  // ── Operaciones ──────────────────────────────────────────────────

  /// En REST el token de invitado lo genera StoreApi; se conserva el
  /// método para el flujo del BLoC.
  Future<CartTokenResponse> createCartToken() async {
    return const CartTokenResponse(
      id: '',
      cartToken: '',
      isGuest: true,
      success: true,
    );
  }

  /// Add product to cart.
  ///
  /// [productId] es el id real del producto (cuid). Los parámetros
  /// heredados de Bagisto (downloadableLinks, groupedItems, bundleOptions,
  /// bookingData, superAttribute, customizableOptions) se ignoran: el
  /// marketplace de Puestito solo vende productos simples con variantes.
  Future<CartModel> addToCart({
    String? cartId,
    required String productId,
    required int quantity,
    List<String>? downloadableLinks,
    List<Map<String, int>>? groupedItems,
    List<Map<String, dynamic>>? bundleOptions,
    Map<String, dynamic>? bookingData,
    int? selectedConfigurableOption,
    List<Map<String, dynamic>>? superAttribute,
    Map<String, dynamic>? customizableOptions,
    String? variantId,
  }) async {
    debugPrint('[CartRepo] addToCart: productId=$productId, qty=$quantity');
    final cart = await _store.addToCart(
      productId,
      variantId: variantId,
      quantity: quantity,
    );
    return cartFromStore(cart);
  }

  /// Read / fetch the current cart.
  Future<CartModel> getCart({int attempt = 1}) async {
    try {
      final cart = await _store.cart();
      return cartFromStore(cart);
    } catch (e) {
      debugPrint('[CartRepo] getCart error (attempt $attempt): $e');
      if (attempt < 2) {
        await Future.delayed(Duration(milliseconds: 500 * attempt));
        return getCart(attempt: attempt + 1);
      }
      rethrow;
    }
  }

  /// Update cart item quantity (0 elimina el item, igual que Bagisto).
  Future<CartModel> updateCartItem({
    required String cartItemId,
    required int quantity,
  }) async {
    debugPrint('[CartRepo] updateCartItem: itemId=$cartItemId, qty=$quantity');
    final cart = quantity <= 0
        ? await _store.removeCartItem(cartItemId)
        : await _store.updateCartItem(cartItemId, quantity);
    return cartFromStore(cart);
  }

  /// Remove item from cart
  Future<CartModel> removeCartItem({required String cartItemId}) async {
    debugPrint('[CartRepo] removeCartItem: itemId=$cartItemId');
    final cart = await _store.removeCartItem(cartItemId);
    return cartFromStore(cart);
  }

  /// Apply coupon code to cart
  Future<CartModel> applyCoupon({required String couponCode}) async {
    debugPrint('[CartRepo] applyCoupon: $couponCode');
    try {
      final cart = await _store.applyCoupon(couponCode);
      debugPrint('[CartRepo] applyCoupon ok');
      return cartFromStore(cart);
    } catch (e) {
      debugPrint('[CartRepo] applyCoupon error: $e');
      throw Exception(e.toString());
    }
  }

  /// Remove applied coupon from cart
  Future<CartModel> removeCoupon() async {
    debugPrint('[CartRepo] removeCoupon');
    try {
      final cart = await _store.removeCoupon();
      return cartFromStore(cart);
    } catch (e) {
      debugPrint('[CartRepo] removeCoupon error: $e');
      throw Exception('Failed to remove coupon');
    }
  }

  /// Merge del carrito de invitado: el backend ya lo hace de forma
  /// automática cuando la petición lleva sesión + x-guest-token, así que
  /// aquí solo se recarga el carrito.
  Future<CartModel> mergeCart({required String cartId}) async {
    debugPrint('[CartRepo] mergeCart: cartId=$cartId (server-side)');
    return getCart();
  }

  /// Puestito no calcula envíos: pago en puesto o CoDi. Se conserva la
  /// firma para la página de carrito.
  Future<EstimateShippingResult> estimateShipping({
    required String country,
    String? state,
    String? postcode,
    String? shippingMethod,
  }) async {
    return EstimateShippingResult(cart: await getCart());
  }

  /// México es el único país operativo del marketplace.
  Future<List<BagistoCountry>> getCountries() async {
    return const [
      BagistoCountry(id: 'mx', numericId: 1, code: 'MX', name: 'Mexico'),
    ];
  }

  /// Sin envíos calculados no se necesitan estados.
  Future<List<BagistoCountryState>> getCountryStates(int countryId) async {
    return const [];
  }

  /// Cross-sell: sin recomendación en backend; se devuelve vacío.
  Future<List<ProductModel>> getCartCrossSellProducts() async {
    return const [];
  }
}
