/// Modelos de datos para la API REST de Puestito (/api/v1).
///
/// Los montos llegan del backend como string decimal (Prisma.Decimal)
/// o number; se normalizan a `double` para UI y los cálculos de dinero
/// se hacen en centavos (int) en el POS.
library;

/// Convierte un valor numérico/decimal-string a double de forma segura.
double toDouble(dynamic v) {
  if (v == null) return 0;
  if (v is num) return v.toDouble();
  return double.tryParse(v.toString()) ?? 0;
}

/// Convierte a centavos enteros para evitar errores de punto flotante.
int toCents(dynamic v) => (toDouble(v) * 100).round();

String _s(dynamic v) => v?.toString() ?? '';
String? _sn(dynamic v) => v?.toString();

class PuestitoUser {
  final String id;
  final String email;
  final String name;
  final List<String> roles;
  final List<String> permissions;
  final List<String> stallIds;
  final List<String> marketIds;
  final List<String> organizationIds;
  final bool isSuperAdmin;

  const PuestitoUser({
    required this.id,
    required this.email,
    required this.name,
    required this.roles,
    required this.permissions,
    required this.stallIds,
    required this.marketIds,
    required this.organizationIds,
    required this.isSuperAdmin,
  });

  factory PuestitoUser.fromJson(Map<String, dynamic> j) => PuestitoUser(
    id: _s(j['id']),
    email: _s(j['email']),
    name: _s(j['name']),
    roles: (j['roles'] as List? ?? []).map((e) => e.toString()).toList(),
    permissions: (j['permissions'] as List? ?? []).map((e) => e.toString()).toList(),
    stallIds: (j['stallIds'] as List? ?? []).map((e) => e.toString()).toList(),
    marketIds: (j['marketIds'] as List? ?? []).map((e) => e.toString()).toList(),
    organizationIds:
        (j['organizationIds'] as List? ?? []).map((e) => e.toString()).toList(),
    isSuperAdmin: j['isSuperAdmin'] == true,
  );

  bool hasPermission(String p) => isSuperAdmin || permissions.contains(p);
}

class StallInfo {
  final String id;
  final String number;
  final String name;
  final String status;
  final String? marketId;
  final String? promotion;

  const StallInfo({
    required this.id,
    required this.number,
    required this.name,
    required this.status,
    this.marketId,
    this.promotion,
  });

  factory StallInfo.fromJson(Map<String, dynamic> j) => StallInfo(
    id: _s(j['id']),
    number: _s(j['number']),
    name: _s(j['name']),
    status: _s(j['status']),
    marketId: _sn(j['marketId']),
    promotion: _sn(j['promotion']),
  );

  String get label => 'Puesto $number${name.isNotEmpty ? ' · $name' : ''}';
}

class DashboardToday {
  final double total;
  final int count;
  final double codi;
  final double cash;
  final double mixed;
  final double yesterdayTotal;
  final int yesterdayCount;

  const DashboardToday({
    required this.total,
    required this.count,
    required this.codi,
    required this.cash,
    required this.mixed,
    required this.yesterdayTotal,
    required this.yesterdayCount,
  });
}

class DashboardData {
  final List<StallInfo> stalls;
  final DashboardToday? today;
  final Map<String, dynamic>? openSession;
  final List<Map<String, dynamic>> recentSales;

  const DashboardData({
    required this.stalls,
    this.today,
    this.openSession,
    this.recentSales = const [],
  });

  factory DashboardData.fromJson(Map<String, dynamic> j) {
    final today = j['today'] as Map<String, dynamic>?;
    final yesterday = j['yesterday'] as Map<String, dynamic>?;
    return DashboardData(
      stalls: (j['stalls'] as List? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(StallInfo.fromJson)
          .toList(),
      today: today == null
          ? null
          : DashboardToday(
              total: toDouble(today['total']),
              count: (today['count'] as num?)?.toInt() ?? 0,
              codi: toDouble(today['codi']),
              cash: toDouble(today['cash']),
              mixed: toDouble(today['mixed']),
              yesterdayTotal: toDouble(yesterday?['total']),
              yesterdayCount: (yesterday?['count'] as num?)?.toInt() ?? 0,
            ),
      openSession: j['openSession'] as Map<String, dynamic>?,
      recentSales: (j['recentSales'] as List? ?? [])
          .whereType<Map<String, dynamic>>()
          .toList(),
    );
  }
}

class ProductItem {
  final String id;
  final String stallId;
  final String name;
  final String? description;
  final String? sku;
  final double price;
  final double? promoPrice;
  final String unit;
  final String? categoryName;
  final String? imageUrl;
  final String status;
  final bool trackStock;
  final double? stockMin;
  final double quantity;
  final double reserved;
  final String? stallName;
  final String? stallNumber;

  const ProductItem({
    required this.id,
    required this.stallId,
    required this.name,
    required this.price,
    required this.unit,
    required this.status,
    required this.trackStock,
    required this.quantity,
    required this.reserved,
    this.description,
    this.sku,
    this.promoPrice,
    this.categoryName,
    this.imageUrl,
    this.stockMin,
    this.stallName,
    this.stallNumber,
  });

  /// Precio efectivo (promoción si es menor que el precio normal).
  double get effectivePrice =>
      promoPrice != null && promoPrice! < price ? promoPrice! : price;

  double get available => trackStock ? (quantity - reserved).clamp(0, double.infinity) : double.infinity;
  bool get inStock => !trackStock || available > 0;
  bool get lowStock => trackStock && stockMin != null && available <= stockMin!;

  factory ProductItem.fromJson(Map<String, dynamic> j) {
    final inv = j['inventory'] as Map<String, dynamic>?;
    final stall = j['stall'] as Map<String, dynamic>?;
    final cat = j['category'] as Map<String, dynamic>?;
    return ProductItem(
      id: _s(j['id']),
      stallId: _s(j['stallId']),
      name: _s(j['name']),
      description: _sn(j['description']),
      sku: _sn(j['sku']),
      price: toDouble(j['price']),
      promoPrice: j['promoPrice'] == null ? null : toDouble(j['promoPrice']),
      unit: _s(j['unit']).isEmpty ? 'PIECE' : _s(j['unit']),
      categoryName: _sn(cat?['name']),
      imageUrl: _sn(j['imageUrl']),
      status: _s(j['status']),
      trackStock: j['trackStock'] == true,
      stockMin: j['stockMin'] == null ? null : toDouble(j['stockMin']),
      quantity: toDouble(inv?['quantity']),
      reserved: toDouble(inv?['reserved']),
      stallName: _sn(stall?['name']),
      stallNumber: _sn(stall?['number']),
    );
  }
}

class SaleRecord {
  final String id;
  final String number;
  final String status;
  final double total;
  final double subtotal;
  final String stallId;
  final String? stallNumber;
  final String createdAt;
  final List<Map<String, dynamic>> items;
  final List<Map<String, dynamic>> payments;

  const SaleRecord({
    required this.id,
    required this.number,
    required this.status,
    required this.total,
    required this.subtotal,
    required this.stallId,
    required this.createdAt,
    this.stallNumber,
    this.items = const [],
    this.payments = const [],
  });

  factory SaleRecord.fromJson(Map<String, dynamic> j) {
    final stall = j['stall'] as Map<String, dynamic>?;
    return SaleRecord(
      id: _s(j['id']),
      number: _s(j['number']),
      status: _s(j['status']),
      total: toDouble(j['total']),
      subtotal: toDouble(j['subtotal']),
      stallId: _s(j['stallId']),
      stallNumber: _sn(stall?['number']),
      createdAt: _s(j['createdAt']),
      items: (j['items'] as List? ?? []).whereType<Map<String, dynamic>>().toList(),
      payments: (j['payments'] as List? ?? []).whereType<Map<String, dynamic>>().toList(),
    );
  }
}

class CashMovement {
  final String id;
  final String type;
  final String method;
  final double amount;
  final String? description;
  final String createdAt;

  const CashMovement({
    required this.id,
    required this.type,
    required this.method,
    required this.amount,
    required this.createdAt,
    this.description,
  });

  factory CashMovement.fromJson(Map<String, dynamic> j) => CashMovement(
    id: _s(j['id']),
    type: _s(j['type']),
    method: _s(j['method']),
    amount: toDouble(j['amount']),
    description: _sn(j['description']),
    createdAt: _s(j['createdAt']),
  );
}

class CashSession {
  final String id;
  final String stallId;
  final String status;
  final double openingFloat;
  final String openedAt;
  final List<CashMovement> movements;
  final Map<String, dynamic>? closing;

  const CashSession({
    required this.id,
    required this.stallId,
    required this.status,
    required this.openingFloat,
    required this.openedAt,
    this.movements = const [],
    this.closing,
  });

  factory CashSession.fromJson(Map<String, dynamic> j) => CashSession(
    id: _s(j['id']),
    stallId: _s(j['stallId']),
    status: _s(j['status']),
    openingFloat: toDouble(j['openingFloat']),
    openedAt: _s(j['openedAt']),
    movements: (j['movements'] as List? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(CashMovement.fromJson)
        .toList(),
    closing: j['closing'] as Map<String, dynamic>?,
  );
}

class MarketplaceOrder {
  final String id;
  final String number;
  final String status;
  final double total;
  final String stallId;
  final String? stallNumber;
  final String? stallName;
  final String? marketName;
  final String? customerName;
  final String? customerPhone;
  final String createdAt;
  final List<Map<String, dynamic>> items;

  const MarketplaceOrder({
    required this.id,
    required this.number,
    required this.status,
    required this.total,
    required this.stallId,
    required this.createdAt,
    this.stallNumber,
    this.stallName,
    this.marketName,
    this.customerName,
    this.customerPhone,
    this.items = const [],
  });

  factory MarketplaceOrder.fromJson(Map<String, dynamic> j) {
    final stall = j['stall'] as Map<String, dynamic>?;
    final market = j['market'] as Map<String, dynamic>?;
    return MarketplaceOrder(
      id: _s(j['id']),
      number: _s(j['number']),
      status: _s(j['status']),
      total: toDouble(j['total']),
      stallId: _s(j['stallId']),
      stallNumber: _sn(stall?['number']),
      stallName: _sn(stall?['name']),
      marketName: _sn(market?['name']),
      customerName: _sn(j['customerName']),
      customerPhone: _sn(j['customerPhone']),
      createdAt: _s(j['createdAt']),
      items: (j['items'] as List? ?? []).whereType<Map<String, dynamic>>().toList(),
    );
  }
}

class InventoryItem {
  final String id; // inventory id
  final String productId;
  final String name;
  final String? sku;
  final String unit;
  final double price;
  final double quantity;
  final double reserved;
  final double? stockMin;
  final String status;

  const InventoryItem({
    required this.id,
    required this.productId,
    required this.name,
    required this.unit,
    required this.price,
    required this.quantity,
    required this.reserved,
    required this.status,
    this.sku,
    this.stockMin,
  });

  double get available => (quantity - reserved).clamp(0, double.infinity);
  bool get lowStock => stockMin != null && available <= stockMin!;

  factory InventoryItem.fromJson(Map<String, dynamic> j) {
    final p = j['product'] as Map<String, dynamic>? ?? j;
    return InventoryItem(
      id: _s(j['id']),
      productId: _s(p['id']),
      name: _s(p['name']),
      sku: _sn(p['sku']),
      unit: _s(p['unit']).isEmpty ? 'PIECE' : _s(p['unit']),
      price: toDouble(p['price']),
      quantity: toDouble(j['quantity']),
      reserved: toDouble(j['reserved']),
      stockMin: p['stockMin'] == null ? null : toDouble(p['stockMin']),
      status: _s(p['status']),
    );
  }
}

class StorefrontMarket {
  final String id;
  final String name;
  final String? description;
  final String? address;
  final String? imageUrl;
  final int activeStalls;

  const StorefrontMarket({
    required this.id,
    required this.name,
    required this.activeStalls,
    this.description,
    this.address,
    this.imageUrl,
  });

  factory StorefrontMarket.fromJson(Map<String, dynamic> j) => StorefrontMarket(
    id: _s(j['id']),
    name: _s(j['name']),
    description: _sn(j['description']),
    address: _sn(j['address']),
    imageUrl: _sn(j['imageUrl']),
    activeStalls: (j['activeStalls'] as num?)?.toInt() ?? 0,
  );
}

class StorefrontStall {
  final String id;
  final String number;
  final String name;
  final String? description;
  final String? photoUrl;
  final String? promotion;
  final String? zone;
  final double? rating;
  final int? reviewCount;

  const StorefrontStall({
    required this.id,
    required this.number,
    required this.name,
    this.description,
    this.photoUrl,
    this.promotion,
    this.zone,
    this.rating,
    this.reviewCount,
  });

  factory StorefrontStall.fromJson(Map<String, dynamic> j) => StorefrontStall(
    id: _s(j['id']),
    number: _s(j['number']),
    name: _s(j['name']),
    description: _sn(j['description']),
    photoUrl: _sn(j['photoUrl']),
    promotion: _sn(j['promotion']),
    zone: _sn(j['zone']),
    rating: j['rating'] == null ? null : toDouble(j['rating']),
    reviewCount: (j['reviewCount'] as num?)?.toInt(),
  );
}

class PublicProduct {
  final String id;
  final String name;
  final String? description;
  final String? imageUrl;
  final double price;
  final double? promoPrice;
  final String unit;
  final String unitLabel;
  final String? category;
  final double? available;
  final String stallId;
  final String stallNumber;
  final String stallName;
  final double? stallRating;
  final int? stallReviewCount;
  final double? latitude;
  final double? longitude;

  const PublicProduct({
    required this.id,
    required this.name,
    required this.price,
    required this.unit,
    required this.unitLabel,
    required this.stallId,
    required this.stallNumber,
    required this.stallName,
    this.description,
    this.imageUrl,
    this.promoPrice,
    this.category,
    this.available,
    this.stallRating,
    this.stallReviewCount,
    this.latitude,
    this.longitude,
  });

  factory PublicProduct.fromJson(Map<String, dynamic> j) {
    final stall = j['stall'] as Map<String, dynamic>? ?? {};
    return PublicProduct(
      id: _s(j['id']),
      name: _s(j['name']),
      description: _sn(j['description']),
      imageUrl: _sn(j['imageUrl']),
      price: toDouble(j['price']),
      promoPrice: j['promoPrice'] == null ? null : toDouble(j['promoPrice']),
      unit: _s(j['unit']),
      unitLabel: _s(j['unitLabel']),
      category: _sn(j['category']),
      available: j['available'] == null ? null : toDouble(j['available']),
      stallId: _s(stall['id']),
      stallNumber: _s(stall['number']),
      stallName: _s(stall['name']),
      stallRating: stall['ratingAvg'] == null ? null : toDouble(stall['ratingAvg']),
      stallReviewCount: (stall['reviewCount'] as num?)?.toInt(),
      latitude: (j['coords'] as Map?)?['lat'] == null
          ? null
          : toDouble((j['coords'] as Map)['lat']),
      longitude: (j['coords'] as Map?)?['lng'] == null
          ? null
          : toDouble((j['coords'] as Map)['lng']),
    );
  }
}

class CodiQr {
  final String id;
  final String? codiQrId;
  final String? qrString;
  final String? amount;
  final String? concept;
  final bool isPermanent;
  final String status;

  const CodiQr({
    required this.id,
    required this.isPermanent,
    required this.status,
    this.codiQrId,
    this.qrString,
    this.amount,
    this.concept,
  });

  factory CodiQr.fromJson(Map<String, dynamic> j) => CodiQr(
    id: _s(j['id']),
    codiQrId: _sn(j['codiQrId']),
    qrString: _sn(j['qrString']),
    amount: _sn(j['amount']),
    concept: _sn(j['concept']),
    isPermanent: j['isPermanent'] == true,
    status: _s(j['status']),
  );
}
