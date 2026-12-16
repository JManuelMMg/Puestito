import 'package:dio/dio.dart';

import '../../../core/api/offline_cache.dart';
import '../../../core/api/puestito_api.dart';
import 'merchant_models.dart';

/// La contraseña es correcta, pero la cuenta activó la verificación en dos
/// pasos: hay que repetir el login con el código de su app.
class MerchantCodeRequiredException extends PuestitoApiException {
  const MerchantCodeRequiredException(super.message);
}

/// Repositorio del módulo "Puesto" (vendedor): dashboard, POS, inventario,
/// caja, pedidos y ventas. Todas las llamadas van a /api/v1 de Puestito.
class MerchantRepository {
  // ── Auth ─────────────────────────────────────────────────────────

  Future<PuestitoUser> login(
    String email,
    String password, {
    String? code,
  }) async {
    final dynamic data;
    try {
      data = await PuestitoApi.publicPost<dynamic>(
        '/api/v1/auth/login',
        data: {
          'email': email,
          'password': password,
          if (code != null && code.isNotEmpty) 'code': code,
        },
      );
    } on DioException catch (e) {
      // Dio lanza en 401/429: el motivo viene en el cuerpo de la respuesta.
      final body = e.response?.data;
      if (body is! Map || body['error'] is! String) rethrow;
      final message = body['error'] as String;
      if (body['codeRequired'] == true) {
        throw MerchantCodeRequiredException(message);
      }
      throw PuestitoApiException(message);
    }
    final map = data as Map<String, dynamic>;
    final userJson = map['user'] as Map<String, dynamic>;
    await PuestitoApi.saveSession(
      accessToken: map['accessToken'].toString(),
      refreshToken: map['refreshToken'].toString(),
      user: userJson,
    );
    return PuestitoUser.fromJson(userJson);
  }

  Future<void> logout() => PuestitoApi.logout();

  // ── Dashboard ────────────────────────────────────────────────────

  Future<DashboardData> dashboard({String? stallId}) async {
    final data = await PuestitoApi.get<dynamic>(
      '/api/v1/dashboard',
      query: {if (stallId != null) 'stallId': stallId},
    );
    await OfflineCache.save('dashboard', data);
    return DashboardData.fromJson(data as Map<String, dynamic>);
  }

  /// Último dashboard conocido (offline). Null si nunca se sincronizó.
  Future<DashboardData?> cachedDashboard() async {
    final data = await OfflineCache.read('dashboard');
    if (data is! Map<String, dynamic>) return null;
    try {
      return DashboardData.fromJson(data);
    } catch (_) {
      return null;
    }
  }

  // ── Productos ────────────────────────────────────────────────────

  Future<List<ProductItem>> products({String? stallId, String? q}) async {
    final data = await PuestitoApi.get<dynamic>(
      '/api/v1/products',
      query: {
        if (stallId != null) 'stallId': stallId,
        if (q != null && q.isNotEmpty) 'q': q,
      },
    );
    // Solo cacheamos el catálogo sin filtro por puesto para el modo offline.
    if (stallId != null && (q == null || q.isEmpty)) {
      await OfflineCache.save('products_$stallId', data);
    }
    return _parseProducts(data);
  }

  /// Catálogo cacheado del puesto (offline). Null si no hay snapshot.
  Future<List<ProductItem>?> cachedProducts(String stallId) async {
    final data = await OfflineCache.read('products_$stallId');
    if (data == null) return null;
    try {
      return _parseProducts(data);
    } catch (_) {
      return null;
    }
  }

  static List<ProductItem> _parseProducts(dynamic data) =>
      ((data as Map)['products'] as List? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(ProductItem.fromJson)
          .toList();

  Future<ProductItem> createProduct(Map<String, dynamic> body) async {
    final data = await PuestitoApi.post<dynamic>('/api/v1/products', data: body);
    return ProductItem.fromJson(
      ((data as Map)['product'] as Map).cast<String, dynamic>(),
    );
  }

  Future<void> updateProduct(String id, Map<String, dynamic> body) =>
      PuestitoApi.patch<dynamic>('/api/v1/products/$id', data: body);

  Future<void> deleteProduct(String id) =>
      PuestitoApi.delete<dynamic>('/api/v1/products/$id');

  // ── POS / Ventas ─────────────────────────────────────────────────

  Future<List<SaleRecord>> sales({String? stallId, int take = 50}) async {
    final data = await PuestitoApi.get<dynamic>(
      '/api/v1/sales',
      query: {
        if (stallId != null) 'stallId': stallId,
        'take': take,
      },
    );
    return ((data as Map)['sales'] as List? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(SaleRecord.fromJson)
        .toList();
  }

  Future<SaleRecord> saleDetail(String id) async {
    final data = await PuestitoApi.get<dynamic>('/api/v1/sales/$id');
    return SaleRecord.fromJson(
      ((data as Map)['sale'] as Map? ?? data).cast<String, dynamic>(),
    );
  }

  /// Registra una venta. Devuelve `{ saleId, number, status, total }`.
  /// `idempotencyKey` evita ventas duplicadas en reintentos.
  Future<Map<String, dynamic>> createSale({
    required String stallId,
    required List<Map<String, dynamic>> items,
    required String paymentMethod, // CASH | CODI | MIXED
    double? discountTotal,
    double? cashAmount,
    double? codiAmount,
    String? notes,
    String? idempotencyKey,
  }) async {
    final data = await PuestitoApi.post<dynamic>(
      '/api/v1/sales',
      idempotent: true,
      data: {
        'stallId': stallId,
        'items': items,
        'paymentMethod': paymentMethod,
        if (discountTotal != null) 'discountTotal': discountTotal,
        if (cashAmount != null) 'cashAmount': cashAmount,
        if (codiAmount != null) 'codiAmount': codiAmount,
        if (notes != null && notes.isNotEmpty) 'notes': notes,
        if (idempotencyKey != null) 'idempotencyKey': idempotencyKey,
      },
    );
    return (data as Map).cast<String, dynamic>();
  }

  Future<void> refundSale(
    String saleId, {
    double? amount,
    String? reason,
    bool restoreStock = false,
  }) => PuestitoApi.post<dynamic>('/api/v1/sales/$saleId/refund', data: {
    if (amount != null) 'amount': amount,
    if (reason != null) 'reason': reason,
    'restoreStock': restoreStock,
  });

  /// POST /api/v1/intelligence — preguntas en español respondidas con
  /// agregados reales de PostgreSQL. Requiere `analytics:read` + CSRF.
  Future<String> askIntelligence(String question) async {
    final data = await PuestitoApi.post<dynamic>(
      '/api/v1/intelligence',
      data: {'question': question},
    );
    return (data as Map)['answer']?.toString() ?? '';
  }

  /// GET /api/v1/exports/[kind] — CSV crudo.
  /// kind: sales | payments | orders | products. Requiere el permiso
  /// correspondiente (sale:read, payment:read, order:read, product:read).
  Future<String> exportCsv(String kind, {String? stallId}) =>
      PuestitoApi.getText(
        '/api/v1/exports/$kind',
        query: {if (stallId != null) 'stallId': stallId},
      );

  // ── CoDi / PEY ───────────────────────────────────────────────────

  /// Genera QR CoDi dinámico para una venta pendiente.
  Future<CodiQr> createCodiQr({
    required String stallId,
    required double amount,
    String? saleId,
    String? concept,
  }) async {
    final data = await PuestitoApi.post<dynamic>(
      '/api/v1/codi/qr',
      data: {
        'stallId': stallId,
        'amount': amount,
        if (saleId != null) 'saleId': saleId,
        if (concept != null) 'concept': concept,
        'expiration': 600,
      },
    );
    return CodiQr.fromJson((data as Map)['qr'] as Map<String, dynamic>);
  }

  /// Estado de cobro (polling). `isPaid` solo es true cuando el webhook
  /// PEY confirmó el pago en el backend.
  Future<Map<String, dynamic>> codiStatus(String saleId) async {
    final data = await PuestitoApi.get<dynamic>(
      '/api/v1/codi/status',
      query: {'saleId': saleId},
    );
    return (data as Map).cast<String, dynamic>();
  }

  // ── Inventario ───────────────────────────────────────────────────

  Future<List<InventoryItem>> inventory({String? stallId}) async {
    final data = await PuestitoApi.get<dynamic>(
      '/api/v1/inventory',
      query: {if (stallId != null) 'stallId': stallId},
    );
    return ((data as Map)['items'] as List? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(InventoryItem.fromJson)
        .toList();
  }

  /// Movimiento de inventario: ENTRY | EXIT | ADJUSTMENT | MERMA.
  /// `quantity` siempre positiva; el signo lo deriva el backend.
  Future<void> inventoryMovement({
    required String productId,
    required String type,
    required double quantity,
    String? reason,
  }) => PuestitoApi.post<dynamic>('/api/v1/inventory', data: {
    'productId': productId,
    'type': type,
    'quantity': quantity,
    if (reason != null && reason.isNotEmpty) 'reason': reason,
  });

  // ── Caja ─────────────────────────────────────────────────────────

  Future<List<CashSession>> cashSessions({String? stallId, String? status}) async {
    final data = await PuestitoApi.get<dynamic>(
      '/api/v1/cash/sessions',
      query: {
        if (stallId != null) 'stallId': stallId,
        if (status != null) 'status': status,
      },
    );
    return ((data as Map)['sessions'] as List? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(CashSession.fromJson)
        .toList();
  }

  Future<CashSession> openCash({required String stallId, required double openingFloat}) async {
    final data = await PuestitoApi.post<dynamic>(
      '/api/v1/cash/sessions',
      data: {'stallId': stallId, 'openingFloat': openingFloat},
    );
    return CashSession.fromJson((data as Map)['session'] as Map<String, dynamic>);
  }

  Future<void> closeCash(String sessionId, {required double countedCash, String? notes}) =>
      PuestitoApi.post<dynamic>('/api/v1/cash/sessions/$sessionId/close', data: {
        'countedCash': countedCash,
        if (notes != null && notes.isNotEmpty) 'closingNotes': notes,
      });

  /// Movimiento manual de caja: CASH_IN | CASH_OUT | ADJUSTMENT.
  Future<void> cashMovement({
    required String cashSessionId,
    required String type,
    required double amount,
    String? description,
  }) => PuestitoApi.post<dynamic>('/api/v1/cash/movements', data: {
    'cashSessionId': cashSessionId,
    'type': type,
    'amount': amount,
    if (description != null && description.isNotEmpty) 'description': description,
  });

  // ── Pedidos marketplace ──────────────────────────────────────────

  Future<List<MarketplaceOrder>> orders({String? stallId, String? status}) async {
    final data = await PuestitoApi.get<dynamic>(
      '/api/v1/orders',
      query: {
        if (stallId != null) 'stallId': stallId,
        if (status != null) 'status': status,
      },
    );
    return ((data as Map)['orders'] as List? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(MarketplaceOrder.fromJson)
        .toList();
  }

  /// PATCH /api/v1/orders/[id] — transiciones de estado.
  Future<void> updateOrderStatus(String orderId, String status) =>
      PuestitoApi.patch<dynamic>('/api/v1/orders/$orderId', data: {'status': status});

  // ── Clientes ─────────────────────────────────────────────────────

  Future<List<Map<String, dynamic>>> customers({String? stallId, String? q}) async {
    final data = await PuestitoApi.get<dynamic>(
      '/api/v1/customers',
      query: {
        if (stallId != null) 'stallId': stallId,
        if (q != null && q.isNotEmpty) 'q': q,
      },
    );
    final list = (data as Map)['customers'] ?? data;
    if (list is List) {
      return list.whereType<Map<String, dynamic>>().toList();
    }
    return const [];
  }

  /// POST /api/v1/customers — requiere `sale:write` y scope del puesto.
  Future<Map<String, dynamic>> createCustomer({
    required String stallId,
    required String name,
    String? phone,
    String? notes,
  }) async {
    final data = await PuestitoApi.post<dynamic>(
      '/api/v1/customers',
      data: {
        'stallId': stallId,
        'name': name,
        if (phone != null && phone.isNotEmpty) 'phone': phone,
        if (notes != null && notes.isNotEmpty) 'notes': notes,
      },
    );
    final customer = (data as Map)['customer'];
    return customer is Map<String, dynamic>
        ? customer
        : Map<String, dynamic>.from(customer as Map);
  }

  // ── Analítica ────────────────────────────────────────────────────

  /// GET /api/v1/analytics — requiere permiso `analytics:read`.
  /// Filtros: from/to (ISO), marketId, stallId.
  Future<Map<String, dynamic>> analytics({
    String? stallId,
    String? marketId,
    DateTime? from,
    DateTime? to,
  }) async {
    final data = await PuestitoApi.get<dynamic>(
      '/api/v1/analytics',
      query: {
        if (stallId != null) 'stallId': stallId,
        if (marketId != null) 'marketId': marketId,
        if (from != null) 'from': from.toIso8601String(),
        if (to != null) 'to': to.toIso8601String(),
      },
    );
    return (data as Map).cast<String, dynamic>();
  }

  // ── Administración (mercados y puestos) ──────────────────────────

  /// GET /api/v1/organizations — requiere `org:read`.
  Future<List<Map<String, dynamic>>> organizations() async {
    final data = await PuestitoApi.get<dynamic>('/api/v1/organizations');
    return ((data as Map)['organizations'] as List? ?? [])
        .whereType<Map<String, dynamic>>()
        .toList();
  }

  /// GET /api/v1/markets — requiere `market:read`.
  Future<List<Map<String, dynamic>>> markets({String? organizationId}) async {
    final data = await PuestitoApi.get<dynamic>(
      '/api/v1/markets',
      query: {if (organizationId != null) 'organizationId': organizationId},
    );
    return ((data as Map)['markets'] as List? ?? [])
        .whereType<Map<String, dynamic>>()
        .toList();
  }

  Future<Map<String, dynamic>> createMarket(Map<String, dynamic> body) async {
    final data = await PuestitoApi.post<dynamic>('/api/v1/markets', data: body);
    return (data as Map)['market'] as Map<String, dynamic>;
  }

  Future<void> updateMarket(String id, Map<String, dynamic> body) =>
      PuestitoApi.patch<dynamic>('/api/v1/markets/$id', data: body);

  /// GET /api/v1/markets/{id}/stalls — lista completa con merchant.
  Future<List<Map<String, dynamic>>> adminStalls(String marketId) async {
    final data = await PuestitoApi.get<dynamic>('/api/v1/markets/$marketId/stalls');
    return ((data as Map)['stalls'] as List? ?? [])
        .whereType<Map<String, dynamic>>()
        .toList();
  }

  Future<Map<String, dynamic>> createStall(String marketId, Map<String, dynamic> body) async {
    final data = await PuestitoApi.post<dynamic>(
      '/api/v1/markets/$marketId/stalls',
      data: body,
    );
    return (data as Map)['stall'] as Map<String, dynamic>;
  }

  Future<void> updateStall(String id, Map<String, dynamic> body) =>
      PuestitoApi.patch<dynamic>('/api/v1/stalls/$id', data: body);

  // ── Notificaciones ───────────────────────────────────────────────

  Future<List<Map<String, dynamic>>> notifications() async {
    final data = await PuestitoApi.get<dynamic>('/api/v1/notifications');
    final list = (data as Map)['notifications'] ?? data;
    if (list is List) {
      return list.whereType<Map<String, dynamic>>().toList();
    }
    return const [];
  }

  // ── Storefront público (marketplace) ─────────────────────────────

  Future<List<StorefrontMarket>> storefrontMarkets() async {
    final data = await PuestitoApi.publicGet<dynamic>('/api/v1/storefront/markets');
    return ((data as Map)['markets'] as List? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(StorefrontMarket.fromJson)
        .toList();
  }

  Future<List<StorefrontStall>> marketStalls(String marketId) async {
    final data = await PuestitoApi.publicGet<dynamic>(
      '/api/v1/markets/$marketId/stalls',
    );
    return ((data as Map)['stalls'] as List? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(StorefrontStall.fromJson)
        .toList();
  }

  Future<List<PublicProduct>> searchProducts({required String q, String? marketId}) async {
    final data = await PuestitoApi.publicGet<dynamic>(
      '/api/v1/products/search',
      query: {
        'q': q,
        if (marketId != null) 'marketId': marketId,
      },
    );
    return ((data as Map)['products'] as List? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(PublicProduct.fromJson)
        .toList();
  }

  /// Crea un pedido de recolección (público; el pago se hace en el puesto).
  Future<Map<String, dynamic>> createOrder({
    required String stallId,
    required List<Map<String, dynamic>> items,
    String? customerName,
    String? customerPhone,
    String? notes,
  }) async {
    final data = await PuestitoApi.publicPost<dynamic>(
      '/api/v1/orders',
      data: {
        'stallId': stallId,
        'items': items,
        if (customerName != null && customerName.isNotEmpty) 'customerName': customerName,
        if (customerPhone != null && customerPhone.isNotEmpty) 'customerPhone': customerPhone,
        if (notes != null && notes.isNotEmpty) 'notes': notes,
      },
    );
    return (data as Map).cast<String, dynamic>();
  }

  Future<Map<String, dynamic>> stallReviews(String stallId) async {
    final data = await PuestitoApi.publicGet<dynamic>('/api/v1/stalls/$stallId/reviews');
    return (data as Map).cast<String, dynamic>();
  }

  Future<Map<String, dynamic>> postStallReview({
    required String stallId,
    required int rating,
    String? comment,
    String? name,
  }) async {
    final data = await PuestitoApi.publicPost<dynamic>(
      '/api/v1/stalls/$stallId/reviews',
      data: {
        'rating': rating,
        if (comment != null && comment.isNotEmpty) 'comment': comment,
        if (name != null && name.isNotEmpty) 'name': name,
      },
    );
    return (data as Map).cast<String, dynamic>();
  }

  Future<Map<String, dynamic>> marketStallsMap(String marketId) async {
    final data = await PuestitoApi.publicGet<dynamic>(
      '/api/v1/markets/$marketId/stalls-map',
    );
    return (data as Map).cast<String, dynamic>();
  }

  Future<List<Map<String, dynamic>>> marketAnnouncements(String marketId) async {
    final data = await PuestitoApi.publicGet<dynamic>(
      '/api/v1/markets/$marketId/announcements',
    );
    return ((data as Map)['announcements'] as List? ?? [])
        .whereType<Map<String, dynamic>>()
        .toList();
  }

  Future<Map<String, dynamic>> cashPreview(String sessionId) async {
    final data = await PuestitoApi.get<dynamic>(
      '/api/v1/cash/sessions/$sessionId/preview',
    );
    return (data as Map).cast<String, dynamic>();
  }

  Future<Map<String, dynamic>> saleReceipt(String saleId) async {
    final data = await PuestitoApi.get<dynamic>(
      '/api/v1/sales/$saleId/receipt',
    );
    return (data as Map).cast<String, dynamic>();
  }

  Future<Map<String, dynamic>> onboardingSetup(Map<String, dynamic> body) async {
    final data = await PuestitoApi.post<dynamic>('/api/v1/onboarding', data: body);
    return (data as Map).cast<String, dynamic>();
  }

  Future<List<Map<String, dynamic>>> bankAccounts({String? stallId}) async {
    final data = await PuestitoApi.get<dynamic>(
      '/api/v1/bank-accounts',
      query: {if (stallId != null) 'stallId': stallId},
    );
    if (data is Map && data['accounts'] is List) {
      return (data['accounts'] as List).whereType<Map<String, dynamic>>().toList();
    }
    return const [];
  }

  Future<Map<String, dynamic>> stallBankAccount(String stallId) async {
    final data = await PuestitoApi.get<dynamic>('/api/v1/stalls/$stallId/bank-account');
    return (data as Map).cast<String, dynamic>();
  }

  Future<void> saveStallBankAccount(String stallId, Map<String, dynamic> body) =>
      PuestitoApi.post<dynamic>('/api/v1/stalls/$stallId/bank-account', data: body);

  Future<Map<String, dynamic>> telegramStatus() async {
    final data = await PuestitoApi.get<dynamic>('/api/v1/telegram');
    return (data as Map).cast<String, dynamic>();
  }

  Future<Map<String, dynamic>> intelligence({String? stallId}) async {
    final data = await PuestitoApi.get<dynamic>(
      '/api/v1/intelligence',
      query: {if (stallId != null) 'stallId': stallId},
    );
    return (data as Map).cast<String, dynamic>();
  }
}
