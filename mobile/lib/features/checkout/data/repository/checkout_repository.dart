import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:graphql_flutter/graphql_flutter.dart';

import '../../../../core/currency/currency_formatter.dart';
import '../../../store/data/store_models.dart';
import '../../../store/data/store_repository.dart';
import '../models/checkout_model.dart';

List<Map<String, dynamic>> buildCustomerAddressBookInputsFromCheckout(
  Map<String, dynamic> checkoutInput, {
  bool defaultAddress = false,
}) {
  final usesBillingForShipping = checkoutInput['useForShipping'] == true;
  final inputs = <Map<String, dynamic>>[
    _buildCustomerAddressBookInput(
      checkoutInput,
      prefix: 'billing',
      defaultAddress: defaultAddress,
    ),
  ];

  if (!usesBillingForShipping) {
    inputs.add(
      _buildCustomerAddressBookInput(
        checkoutInput,
        prefix: 'shipping',
        defaultAddress: false,
      ),
    );
  }

  return inputs;
}

Map<String, dynamic> _buildCustomerAddressBookInput(
  Map<String, dynamic> checkoutInput, {
  required String prefix,
  required bool defaultAddress,
}) {
  final input = <String, dynamic>{
    'firstName': _checkoutInputValue(checkoutInput, '${prefix}FirstName'),
    'lastName': _checkoutInputValue(checkoutInput, '${prefix}LastName'),
    'address1': _checkoutInputValue(checkoutInput, '${prefix}Address'),
    'city': _checkoutInputValue(checkoutInput, '${prefix}City'),
    'state': _checkoutInputValue(checkoutInput, '${prefix}State'),
    'country': _checkoutInputValue(checkoutInput, '${prefix}Country'),
    'postcode': _checkoutInputValue(checkoutInput, '${prefix}Postcode'),
    'phone': _checkoutInputValue(checkoutInput, '${prefix}PhoneNumber'),
    'defaultAddress': defaultAddress,
  };

  final email = _checkoutInputValue(checkoutInput, '${prefix}Email');
  if (email.isNotEmpty) {
    input['email'] = email;
  }

  return input;
}

String _checkoutInputValue(Map<String, dynamic> checkoutInput, String key) {
  return checkoutInput[key]?.toString() ?? '';
}

/// Uses the logged-in customer's account email for the checkout address
/// emails, so the order records the registered email rather than whatever
/// was typed in (or saved on) the address.
Map<String, dynamic> applyCustomerEmail(
  Map<String, dynamic> input,
  String? customerEmail,
) {
  if (customerEmail == null || customerEmail.isEmpty) return input;
  return {
    ...input,
    'billingEmail': customerEmail,
    if (input.containsKey('shippingEmail')) 'shippingEmail': customerEmail,
  };
}

bool shouldLogCheckoutOperation(String operation) {
  return operation != 'getCountries';
}

/// Repositorio de checkout del comprador sobre la API REST propia
/// (`/api/v1/store/checkout*`).
///
/// El flujo REST difiere del de Bagisto: no hay "carrito con token" ni pasos
/// de envío/pago incrementales. La dirección de entrega y el método de pago
/// se acumulan en esta instancia y se envían juntos en [placeOrder], que
/// ejecuta `POST /api/v1/store/checkout` con idempotencia.
///
/// Métodos de pago soportados por el backend: `PAY_AT_STALL` (pagar en el
/// puesto) y `CODI` (QR PEY/CoDi). Los métodos legacy de Bagisto
/// (Stripe/Razorpay/PayPal) devuelven respuestas de fallo controladas.
class CheckoutRepository {
  /// Compat: el cliente GraphQL ya no se usa; se conserva el parámetro para
  /// no romper el wiring existente (checkout_page, tests).
  final GraphQLClient? client;

  final StoreRepository _store = StoreRepository();

  /// Dirección de entrega pendiente de confirmar (snapshot JSON).
  Map<String, dynamic>? _pendingAddress;

  /// Método de pago seleccionado: PAY_AT_STALL | CODI.
  String _paymentMethod = 'PAY_AT_STALL';

  /// Clave de idempotencia del checkout en curso: se reutiliza entre
  /// reintentos para que el backend no duplique pedidos.
  late final String _idempotencyKey =
      'checkout-${DateTime.now().millisecondsSinceEpoch}-${Random().nextInt(1 << 20)}';

  CheckoutRepository({GraphQLClient? client, String? initialToken})
    : client = client;

  // ── Token management (compat) ────────────────────────────────────────

  /// Ya no se usa: la autenticación la resuelve StoreApi vía PuestitoApi.
  void updateAuthToken(String? token) {}

  /// Ya no se usa: el carrito vive en el servidor por sesión/guest-token.
  void updateCartQueryToken(String? token) {}

  /// Legacy helper — no-op.
  void updateToken(String? token) {}

  /// Siempre null: no hay query token en REST.
  String? get cartQueryToken => null;

  // ─── Conversores ─────────────────────────────────────────────────────

  static ({String first, String last}) _splitName(String full) {
    final parts = full.trim().split(RegExp(r'\s+'));
    if (parts.isEmpty || parts.first.isEmpty) return (first: '', last: '');
    if (parts.length == 1) return (first: parts.first, last: '');
    return (first: parts.first, last: parts.sublist(1).join(' '));
  }

  static CheckoutAddress _checkoutAddressFromStore(StoreAddress a) {
    final name = _splitName(a.recipientName);
    final lines = [a.line1, if (a.line2 != null && a.line2!.isNotEmpty) a.line2!];
    return CheckoutAddress(
      id: a.id,
      addressType: 'shipping',
      firstName: name.first,
      lastName: name.last,
      address: lines.join(', '),
      city: a.city,
      state: a.state,
      country: a.country,
      postcode: a.postalCode,
      email: null,
      phone: a.phone,
      defaultAddress: a.isDefault,
      useForShipping: a.isDefault,
    );
  }

  /// Construye el snapshot `deliveryAddress` que acepta el checkout REST a
  /// partir del input estilo Bagisto (`billingFirstName`, `billingAddress`...).
  /// Si el input trae campos `shipping*`, se usan para la entrega.
  static Map<String, dynamic> _deliveryAddressFromInput(
    Map<String, dynamic> input,
  ) {
    String v(String key) => input[key]?.toString() ?? '';
    final useShipping = v('shippingAddress').isNotEmpty;
    final p = useShipping ? 'shipping' : 'billing';
    String pv(String suffix) => v('$p$suffix');
    final first = pv('FirstName');
    final last = pv('LastName');
    final snapshot = <String, dynamic>{
      'recipientName': '$first $last'.trim(),
      'phone': pv('PhoneNumber'),
      'line1': pv('Address'),
      'city': pv('City'),
      'state': pv('State'),
      'postalCode': pv('Postcode'),
      'country': pv('Country'),
      if (pv('Email').isNotEmpty) 'email': pv('Email'),
    }..removeWhere((_, val) => val == null || '$val'.trim().isEmpty);
    return snapshot;
  }

  static StoreAddress _storeAddressFromInput(
    Map<String, dynamic> input, {
    bool defaultAddress = false,
  }) {
    final snapshot = _deliveryAddressFromInput(input);
    return StoreAddress(
      id: '',
      label: 'Envío',
      recipientName: snapshot['recipientName']?.toString() ?? 'Cliente',
      phone: snapshot['phone']?.toString(),
      line1: snapshot['line1']?.toString() ?? '',
      city: snapshot['city']?.toString() ?? '',
      state: snapshot['state']?.toString(),
      postalCode: snapshot['postalCode']?.toString(),
      country: snapshot['country']?.toString() ?? 'MX',
      isDefault: defaultAddress,
    );
  }

  Future<CouponResponse> _couponResponseFromPreview() async {
    try {
      final preview = await _store.checkoutPreview();
      String fmt(num v) => CurrencyFormatter.formatAmount(v, fractionDigits: 2);
      return CouponResponse(
        success: true,
        couponCode: preview.couponCode,
        discountAmount: preview.discount,
        formattedDiscountAmount: fmt(preview.discount),
        grandTotal: preview.total,
        formattedGrandTotal: fmt(preview.total),
        subtotal: preview.subtotal,
        formattedSubtotal: fmt(preview.subtotal),
        shippingAmount: 0,
        formattedShippingAmount: fmt(0),
      );
    } catch (_) {
      return const CouponResponse(success: false);
    }
  }

  // ─── Países / estados ────────────────────────────────────────────────

  /// Puestito opera solo en México.
  Future<List<BagistoCountry>> getCountries() async => [
        const BagistoCountry(id: 'mx', numericId: 1, code: 'MX', name: 'Mexico'),
      ];

  /// La API REST no expone estados; el formulario usa texto libre.
  Future<List<BagistoCountryState>> getCountryStates(
    int countryId, {
    String? countryCode,
  }) async =>
      const [];

  // ─── Direcciones ─────────────────────────────────────────────────────

  /// No existe el concepto "dirección de checkout" separado: se devuelve
  /// vacío y el bloc usa [getCustomerAddresses].
  Future<List<CheckoutAddress>> getCheckoutAddresses() async => const [];

  Future<List<CheckoutAddress>> getCustomerAddresses() async {
    final addresses = await _store.addresses();
    return addresses.map(_checkoutAddressFromStore).toList();
  }

  /// Whether the logged-in customer's account is suspended.
  /// Also remembers the account email for [saveCheckoutAddress].
  Future<bool> isCustomerSuspended() async {
    try {
      final profile = await _store.profile();
      _customerEmail = profile.email.isNotEmpty ? profile.email : null;
      return false;
    } catch (_) {
      return false;
    }
  }

  /// Logged-in customer's account email, once known.
  String? _customerEmail;

  /// "Guarda" la dirección de entrega: en REST no hay mutación de carrito,
  /// solo se retiene el snapshot para [placeOrder].
  Future<CheckoutAddressResponse> saveCheckoutAddress(
    Map<String, dynamic> checkoutInput,
  ) async {
    debugPrint('[CheckoutRepo] saveCheckoutAddress (REST)');
    final input = applyCustomerEmail(checkoutInput, _customerEmail);
    _pendingAddress = _deliveryAddressFromInput(input);
    return CheckoutAddressResponse(
      success: true,
      cartToken: 'rest',
      id: checkoutInput['id']?.toString(),
      message: 'Address saved',
    );
  }

  /// Persiste la dirección en la libreta del cliente (si está autenticado).
  Future<void> saveCustomerAddressFromCheckout(
    Map<String, dynamic> checkoutInput, {
    bool defaultAddress = false,
  }) async {
    debugPrint('[CheckoutRepo] saveCustomerAddressFromCheckout (REST)');
    await _store.createAddress(
      _storeAddressFromInput(checkoutInput, defaultAddress: defaultAddress),
    );
  }

  // ─── Envío ───────────────────────────────────────────────────────────

  /// Puestito no cobra envío: la entrega es en el mercado/puesto.
  Future<List<ShippingRate>> getShippingRates({String? queryToken}) async =>
      const [
        ShippingRate(
          id: 'pickup',
          code: 'PICKUP',
          label: 'Recoger en el mercado',
          method: 'pickup',
          methodTitle: 'Pickup at market',
          price: 0,
          formattedPrice: r'$0.00',
          basePrice: 0,
          baseFormattedPrice: r'$0.00',
        ),
      ];

  Future<CheckoutShippingMethodResponse> saveShippingMethod(
    String shippingMethod,
  ) async =>
      const CheckoutShippingMethodResponse(success: true, id: 'pickup');

  // ─── Pago ────────────────────────────────────────────────────────────

  /// Métodos de pago reales del marketplace.
  Future<List<PaymentMethod>> getPaymentMethods({String? queryToken}) async =>
      const [
        PaymentMethod(
          id: 'pay_at_stall',
          method: 'PAY_AT_STALL',
          title: 'Pago en el puesto',
          description: 'Pagas directamente al vendedor al recoger tu pedido',
        ),
        PaymentMethod(
          id: 'codi',
          method: 'CODI',
          title: 'CoDi (PEY)',
          description: 'Paga con QR desde tu app bancaria',
        ),
      ];

  Future<CheckoutPaymentMethodResponse> savePaymentMethod(
    String paymentMethod,
  ) async {
    debugPrint('[CheckoutRepo] savePaymentMethod: $paymentMethod (REST)');
    _paymentMethod = paymentMethod.toUpperCase();
    return const CheckoutPaymentMethodResponse(success: true);
  }

  /// El QR CoDi se genera dentro del checkout; no hay paso de iniciación
  /// previo como en los gateways de Bagisto.
  Future<CheckoutPaymentInitiationResponse> initiatePayment() async =>
      const CheckoutPaymentInitiationResponse(method: '', type: 'none');

  Future<CheckoutPaymentInitiationResponse> initiateStripePayment() async =>
      const CheckoutPaymentInitiationResponse(
        method: 'stripe',
        type: 'none',
      );

  Future<CheckoutPaymentInitiationResponse>
  initiatePaypalStandardPayment() async =>
      const CheckoutPaymentInitiationResponse(
        method: 'paypal_standard',
        type: 'none',
      );

  Future<CheckoutPaymentInitiationResponse>
  initiateRazorpayPayment() async =>
      const CheckoutPaymentInitiationResponse(method: 'razorpay', type: 'none');

  // ─── Confirmaciones de pasarelas legacy ─────────────────────────────

  Future<CheckoutOrderResponse> confirmStripePayment({
    required String reference,
  }) async =>
      const CheckoutOrderResponse(
        success: false,
        message: 'Stripe no está disponible en Puestito',
      );

  Future<CheckoutOrderResponse> confirmRazorpayPayment({
    required String razorpayOrderId,
    required String razorpayPaymentId,
    required String razorpaySignature,
  }) async =>
      const CheckoutOrderResponse(
        success: false,
        message: 'Razorpay no está disponible en Puestito',
      );

  Future<CheckoutOrderResponse> confirmPaypalStandardPayment({
    required String reference,
  }) async =>
      const CheckoutOrderResponse(
        success: false,
        message: 'PayPal no está disponible en Puestito',
      );

  // ─── Cupones ─────────────────────────────────────────────────────────

  Future<CouponResponse> applyCoupon(String couponCode) async {
    debugPrint('[CheckoutRepo] applyCoupon: $couponCode (REST)');
    try {
      await _store.applyCoupon(couponCode);
    } catch (e) {
      return CouponResponse(success: false, message: '$e');
    }
    return _couponResponseFromPreview();
  }

  Future<CouponResponse> removeCoupon() async {
    debugPrint('[CheckoutRepo] removeCoupon (REST)');
    try {
      await _store.removeCoupon();
    } catch (e) {
      return CouponResponse(success: false, message: '$e');
    }
    return _couponResponseFromPreview();
  }

  // ─── Realizar pedido ─────────────────────────────────────────────────

  /// Ejecuta el checkout REST: precios, stock, cupones y totales se
  /// calculan en servidor; la idempotencyKey evita pedidos duplicados.
  Future<CheckoutOrderResponse> placeOrder() async {
    debugPrint('[CheckoutRepo] placeOrder (REST)');
    try {
      final snapshot = _pendingAddress;
      final result = await _store.checkout(
        paymentMethod: _paymentMethod,
        deliveryAddress: snapshot,
        customerName: snapshot?['recipientName']?.toString(),
        customerPhone: snapshot?['phone']?.toString(),
        customerEmail: snapshot?['email']?.toString(),
        idempotencyKey: _idempotencyKey,
      );
      final order = result.orders.isEmpty ? null : result.orders.first;
      if (order == null) {
        return const CheckoutOrderResponse(
          success: false,
          message: 'No se pudo crear el pedido',
        );
      }
      return CheckoutOrderResponse(
        id: order.id,
        orderId: order.id,
        orderIncrementId: order.number,
        success: true,
        paymentStatus: order.paymentStatus,
        message: 'Order placed',
      );
    } catch (e) {
      debugPrint('[CheckoutRepo] placeOrder error: $e');
      return CheckoutOrderResponse(success: false, message: '$e');
    }
  }
}
