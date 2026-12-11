import 'package:equatable/equatable.dart';

/// Modelos del storefront REST (`/api/v1/store/*`).
/// Espejo de las respuestas del backend propio — sin dependencia de Bagisto.

double _num(dynamic v) => v == null ? 0 : (v is num ? v.toDouble() : double.tryParse('$v') ?? 0);
int _int(dynamic v) => v == null ? 0 : (v is int ? v : int.tryParse('$v') ?? 0);
String? _str(dynamic v) => v?.toString();

// ─── Catálogo ─────────────────────────────────────────────────────

class StoreProduct extends Equatable {
  final String id;
  final String? sku;
  final String name;
  final String? description;
  final String? imageUrl;
  final double price;
  final double? promoPrice;
  final double unitPrice;
  final String unit;
  final bool inStock;
  final double? stock;
  final StoreStallRef? stall;
  final StoreCategoryRef? category;
  final List<StoreVariant> variants;
  final int reviewCount;
  final double? ratingAvg;

  const StoreProduct({
    required this.id,
    this.sku,
    required this.name,
    this.description,
    this.imageUrl,
    required this.price,
    this.promoPrice,
    required this.unitPrice,
    required this.unit,
    required this.inStock,
    this.stock,
    this.stall,
    this.category,
    this.variants = const [],
    this.reviewCount = 0,
    this.ratingAvg,
  });

  bool get onPromo => promoPrice != null;

  factory StoreProduct.fromJson(Map<String, dynamic> j) => StoreProduct(
        id: j['id'].toString(),
        sku: _str(j['sku']),
        name: j['name']?.toString() ?? '',
        description: _str(j['description']),
        imageUrl: _str(j['imageUrl']),
        price: _num(j['price']),
        promoPrice: j['promoPrice'] == null ? null : _num(j['promoPrice']),
        unitPrice: _num(j['unitPrice'] ?? j['price']),
        unit: j['unit']?.toString() ?? 'PIECE',
        inStock: j['inStock'] == true,
        stock: j['stock'] == null ? null : _num(j['stock']),
        stall: j['stall'] is Map ? StoreStallRef.fromJson(j['stall']) : null,
        category: j['category'] is Map ? StoreCategoryRef.fromJson(j['category']) : null,
        variants: (j['variants'] as List? ?? [])
            .whereType<Map>()
            .map((v) => StoreVariant.fromJson(Map<String, dynamic>.from(v)))
            .toList(),
        reviewCount: _int(j['reviewCount']),
        ratingAvg: j['ratingAvg'] == null ? null : _num(j['ratingAvg']),
      );

  @override
  List<Object?> get props => [id];
}

class StoreVariant extends Equatable {
  final String id;
  final String name;
  final String? sku;
  final double price;

  const StoreVariant({required this.id, required this.name, this.sku, required this.price});

  factory StoreVariant.fromJson(Map<String, dynamic> j) => StoreVariant(
        id: j['id'].toString(),
        name: j['name']?.toString() ?? '',
        sku: _str(j['sku']),
        price: _num(j['price']),
      );

  @override
  List<Object?> get props => [id];
}

class StoreStallRef extends Equatable {
  final String id;
  final String number;
  final String name;
  final StoreMarketRef? market;

  const StoreStallRef({this.id = '', required this.number, required this.name, this.market});

  factory StoreStallRef.fromJson(Map<String, dynamic> j) => StoreStallRef(
        id: j['id']?.toString() ?? '',
        number: j['number']?.toString() ?? '',
        name: j['name']?.toString() ?? '',
        market: j['market'] is Map ? StoreMarketRef.fromJson(j['market']) : null,
      );

  @override
  List<Object?> get props => [id];
}

class StoreMarketRef extends Equatable {
  final String id;
  final String name;

  const StoreMarketRef({this.id = '', required this.name});

  factory StoreMarketRef.fromJson(Map<String, dynamic> j) =>
      StoreMarketRef(id: j['id']?.toString() ?? '', name: j['name']?.toString() ?? '');

  @override
  List<Object?> get props => [id];
}

class StoreCategoryRef extends Equatable {
  final String id;
  final String name;

  const StoreCategoryRef({required this.id, required this.name});

  factory StoreCategoryRef.fromJson(Map<String, dynamic> j) =>
      StoreCategoryRef(id: j['id'].toString(), name: j['name']?.toString() ?? '');

  @override
  List<Object?> get props => [id];
}

class StoreCategory extends Equatable {
  final String id;
  final String name;
  final String slug;
  final String? marketId;
  final int productCount;

  const StoreCategory({
    required this.id,
    required this.name,
    required this.slug,
    this.marketId,
    this.productCount = 0,
  });

  factory StoreCategory.fromJson(Map<String, dynamic> j) => StoreCategory(
        id: j['id'].toString(),
        name: j['name']?.toString() ?? '',
        slug: j['slug']?.toString() ?? '',
        marketId: _str(j['marketId']),
        productCount: _int(j['productCount']),
      );

  @override
  List<Object?> get props => [id];
}

class StoreMarket extends Equatable {
  final String id;
  final String name;
  final String? description;
  final String? address;
  final String? imageUrl;
  final int activeStalls;
  final int productCount;

  const StoreMarket({
    required this.id,
    required this.name,
    this.description,
    this.address,
    this.imageUrl,
    this.activeStalls = 0,
    this.productCount = 0,
  });

  factory StoreMarket.fromJson(Map<String, dynamic> j) => StoreMarket(
        id: j['id'].toString(),
        name: j['name']?.toString() ?? '',
        description: _str(j['description']),
        address: _str(j['address']),
        imageUrl: _str(j['imageUrl']),
        activeStalls: _int(j['activeStalls']),
        productCount: _int(j['productCount']),
      );

  @override
  List<Object?> get props => [id];
}

class StoreStall extends Equatable {
  final String id;
  final String number;
  final String name;
  final String? description;
  final String? photoUrl;
  final String? promotion;
  final int productCount;
  final StoreMarketRef? market;

  const StoreStall({
    required this.id,
    required this.number,
    required this.name,
    this.description,
    this.photoUrl,
    this.promotion,
    this.productCount = 0,
    this.market,
  });

  factory StoreStall.fromJson(Map<String, dynamic> j) => StoreStall(
        id: j['id'].toString(),
        number: j['number']?.toString() ?? '',
        name: j['name']?.toString() ?? '',
        description: _str(j['description']),
        photoUrl: _str(j['photoUrl']),
        promotion: _str(j['promotion']),
        productCount: _int(j['productCount']),
        market: j['market'] is Map ? StoreMarketRef.fromJson(j['market']) : null,
      );

  @override
  List<Object?> get props => [id];
}

// ─── Carrito ──────────────────────────────────────────────────────

class StoreCartItem extends Equatable {
  final String id;
  final String productId;
  final String? variantId;
  final String name;
  final String? imageUrl;
  final String? variantName;
  final double unitPrice;
  final int quantity;
  final double total;
  final bool inStock;
  final double? stock;
  final StoreStallRef stall;

  const StoreCartItem({
    required this.id,
    required this.productId,
    this.variantId,
    required this.name,
    this.imageUrl,
    this.variantName,
    required this.unitPrice,
    required this.quantity,
    required this.total,
    required this.inStock,
    this.stock,
    required this.stall,
  });

  factory StoreCartItem.fromJson(Map<String, dynamic> j) => StoreCartItem(
        id: j['id'].toString(),
        productId: j['productId'].toString(),
        variantId: _str(j['variantId']),
        name: j['name']?.toString() ?? '',
        imageUrl: _str(j['imageUrl']),
        variantName: _str(j['variantName']),
        unitPrice: _num(j['unitPrice']),
        quantity: _int(j['quantity']),
        total: _num(j['total']),
        inStock: j['inStock'] == true,
        stock: j['stock'] == null ? null : _num(j['stock']),
        stall: StoreStallRef.fromJson(Map<String, dynamic>.from(j['stall'] ?? {})),
      );

  @override
  List<Object?> get props => [id];
}

class StoreCart extends Equatable {
  final String id;
  final String? couponCode;
  final List<StoreCartItem> items;
  final double subtotal;
  final int itemCount;

  const StoreCart({
    required this.id,
    this.couponCode,
    required this.items,
    required this.subtotal,
    required this.itemCount,
  });

  factory StoreCart.fromJson(Map<String, dynamic> j) => StoreCart(
        id: j['id'].toString(),
        couponCode: _str(j['couponCode']),
        items: (j['items'] as List? ?? [])
            .whereType<Map>()
            .map((i) => StoreCartItem.fromJson(Map<String, dynamic>.from(i)))
            .toList(),
        subtotal: _num(j['subtotal']),
        itemCount: _int(j['itemCount']),
      );

  @override
  List<Object?> get props => [id];
}

// ─── Checkout ─────────────────────────────────────────────────────

class CheckoutPreviewOrder extends Equatable {
  final String stallId;
  final String marketId;
  final String stallNumber;
  final String stallName;
  final List<CheckoutPreviewItem> items;
  final double subtotal;
  final double discount;
  final double total;

  const CheckoutPreviewOrder({
    required this.stallId,
    required this.marketId,
    required this.stallNumber,
    required this.stallName,
    required this.items,
    required this.subtotal,
    required this.discount,
    required this.total,
  });

  factory CheckoutPreviewOrder.fromJson(Map<String, dynamic> j) {
    final stall = j['stall'] as Map? ?? {};
    return CheckoutPreviewOrder(
      stallId: j['stallId'].toString(),
      marketId: j['marketId'].toString(),
      stallNumber: stall['number']?.toString() ?? '',
      stallName: stall['name']?.toString() ?? '',
      items: (j['items'] as List? ?? [])
          .whereType<Map>()
          .map((i) => CheckoutPreviewItem.fromJson(Map<String, dynamic>.from(i)))
          .toList(),
      subtotal: _num(j['subtotal']),
      discount: _num(j['discount']),
      total: _num(j['total']),
    );
  }

  @override
  List<Object?> get props => [stallId];
}

class CheckoutPreviewItem extends Equatable {
  final String name;
  final int quantity;
  final double unitPrice;
  final double total;

  const CheckoutPreviewItem({
    required this.name,
    required this.quantity,
    required this.unitPrice,
    required this.total,
  });

  factory CheckoutPreviewItem.fromJson(Map<String, dynamic> j) => CheckoutPreviewItem(
        name: j['name']?.toString() ?? '',
        quantity: _int(j['quantity']),
        unitPrice: _num(j['unitPrice']),
        total: _num(j['total']),
      );

  @override
  List<Object?> get props => [name, quantity];
}

class CheckoutPreview extends Equatable {
  final String? couponCode;
  final double subtotal;
  final double discount;
  final double total;
  final int itemCount;
  final List<CheckoutPreviewOrder> orders;

  const CheckoutPreview({
    this.couponCode,
    required this.subtotal,
    required this.discount,
    required this.total,
    required this.itemCount,
    required this.orders,
  });

  factory CheckoutPreview.fromJson(Map<String, dynamic> j) => CheckoutPreview(
        couponCode: _str(j['couponCode']),
        subtotal: _num(j['subtotal']),
        discount: _num(j['discount']),
        total: _num(j['total']),
        itemCount: _int(j['itemCount']),
        orders: (j['orders'] as List? ?? [])
            .whereType<Map>()
            .map((o) => CheckoutPreviewOrder.fromJson(Map<String, dynamic>.from(o)))
            .toList(),
      );

  @override
  List<Object?> get props => [total, itemCount];
}

class CheckoutQr extends Equatable {
  final String id;
  final String? qrString;
  final String? codiQrId;
  final double amount;
  final String? concept;
  final int expiresIn;

  const CheckoutQr({
    required this.id,
    this.qrString,
    this.codiQrId,
    required this.amount,
    this.concept,
    required this.expiresIn,
  });

  factory CheckoutQr.fromJson(Map<String, dynamic> j) => CheckoutQr(
        id: j['id'].toString(),
        qrString: _str(j['qrString']),
        codiQrId: _str(j['codiQrId']),
        amount: _num(j['amount']),
        concept: _str(j['concept']),
        expiresIn: _int(j['expiresIn']),
      );

  @override
  List<Object?> get props => [id];
}

class CheckoutPayment extends Equatable {
  final String orderId;
  final String orderNumber;
  final CheckoutQr? qr;

  const CheckoutPayment({required this.orderId, required this.orderNumber, this.qr});

  factory CheckoutPayment.fromJson(Map<String, dynamic> j) => CheckoutPayment(
        orderId: j['orderId'].toString(),
        orderNumber: j['orderNumber']?.toString() ?? '',
        qr: j['qr'] is Map ? CheckoutQr.fromJson(Map<String, dynamic>.from(j['qr'])) : null,
      );

  @override
  List<Object?> get props => [orderId];
}

class StoreOrderItem extends Equatable {
  final String id;
  final String? productId;
  final String name;
  final double quantity;
  final double unitPrice;
  final double total;

  const StoreOrderItem({
    required this.id,
    this.productId,
    required this.name,
    required this.quantity,
    required this.unitPrice,
    required this.total,
  });

  factory StoreOrderItem.fromJson(Map<String, dynamic> j) => StoreOrderItem(
        id: j['id'].toString(),
        productId: _str(j['productId']),
        name: j['name']?.toString() ?? '',
        quantity: _num(j['quantity']),
        unitPrice: _num(j['unitPrice']),
        total: _num(j['total']),
      );

  @override
  List<Object?> get props => [id];
}

class StoreOrder extends Equatable {
  final String id;
  final String number;
  final String status;
  final String? paymentMethod;
  final String paymentStatus;
  final double subtotal;
  final double discount;
  final double total;
  final int itemCount;
  final String? customerName;
  final String? customerPhone;
  final Map<String, dynamic>? deliveryAddress;
  final String? notes;
  final String? couponCode;
  final DateTime? createdAt;
  final StoreStallRef? stall;
  final StoreMarketRef? market;
  final List<StoreOrderItem> items;

  const StoreOrder({
    required this.id,
    required this.number,
    required this.status,
    this.paymentMethod,
    required this.paymentStatus,
    required this.subtotal,
    required this.discount,
    required this.total,
    this.itemCount = 0,
    this.customerName,
    this.customerPhone,
    this.deliveryAddress,
    this.notes,
    this.couponCode,
    this.createdAt,
    this.stall,
    this.market,
    this.items = const [],
  });

  factory StoreOrder.fromJson(Map<String, dynamic> j) => StoreOrder(
        id: j['id'].toString(),
        number: j['number']?.toString() ?? '',
        status: j['status']?.toString() ?? 'PENDING',
        paymentMethod: _str(j['paymentMethod']),
        paymentStatus: j['paymentStatus']?.toString() ?? 'UNPAID',
        subtotal: _num(j['subtotal']),
        discount: _num(j['discount']),
        total: _num(j['total']),
        itemCount: _int(j['itemCount']),
        customerName: _str(j['customerName']),
        customerPhone: _str(j['customerPhone']),
        deliveryAddress: j['deliveryAddress'] is Map
            ? Map<String, dynamic>.from(j['deliveryAddress'])
            : null,
        notes: _str(j['notes']),
        couponCode: _str(j['couponCode']),
        createdAt: j['createdAt'] == null ? null : DateTime.tryParse(j['createdAt'].toString()),
        stall: j['stall'] is Map ? StoreStallRef.fromJson(j['stall']) : null,
        market: j['market'] is Map ? StoreMarketRef.fromJson(j['market']) : null,
        items: (j['items'] as List? ?? [])
            .whereType<Map>()
            .map((i) => StoreOrderItem.fromJson(Map<String, dynamic>.from(i)))
            .toList(),
      );

  @override
  List<Object?> get props => [id];
}

// ─── Cliente ──────────────────────────────────────────────────────

class StoreProfile extends Equatable {
  final String id;
  final String email;
  final String name;
  final String? phone;

  const StoreProfile({required this.id, required this.email, required this.name, this.phone});

  factory StoreProfile.fromJson(Map<String, dynamic> j) => StoreProfile(
        id: j['id'].toString(),
        email: j['email']?.toString() ?? '',
        name: j['name']?.toString() ?? '',
        phone: _str(j['phone']),
      );

  @override
  List<Object?> get props => [id];
}

class StoreAddress extends Equatable {
  final String id;
  final String? label;
  final String recipientName;
  final String? phone;
  final String line1;
  final String? line2;
  final String city;
  final String? state;
  final String? postalCode;
  final String country;
  final bool isDefault;

  const StoreAddress({
    required this.id,
    this.label,
    required this.recipientName,
    this.phone,
    required this.line1,
    this.line2,
    required this.city,
    this.state,
    this.postalCode,
    this.country = 'MX',
    this.isDefault = false,
  });

  factory StoreAddress.fromJson(Map<String, dynamic> j) => StoreAddress(
        id: j['id'].toString(),
        label: _str(j['label']),
        recipientName: j['recipientName']?.toString() ?? '',
        phone: _str(j['phone']),
        line1: j['line1']?.toString() ?? '',
        line2: _str(j['line2']),
        city: j['city']?.toString() ?? '',
        state: _str(j['state']),
        postalCode: _str(j['postalCode']),
        country: j['country']?.toString() ?? 'MX',
        isDefault: j['isDefault'] == true,
      );

  /// Snapshot JSON que acepta el checkout (`deliveryAddress`).
  Map<String, dynamic> toSnapshot() => {
        'label': label,
        'recipientName': recipientName,
        'phone': phone,
        'line1': line1,
        'line2': line2,
        'city': city,
        'state': state,
        'postalCode': postalCode,
        'country': country,
      }..removeWhere((_, v) => v == null);

  @override
  List<Object?> get props => [id];
}

class StoreReview extends Equatable {
  final String id;
  final int rating;
  final String? comment;
  final String authorName;
  final bool verified;
  final DateTime? createdAt;

  const StoreReview({
    required this.id,
    required this.rating,
    this.comment,
    required this.authorName,
    this.verified = false,
    this.createdAt,
  });

  factory StoreReview.fromJson(Map<String, dynamic> j) => StoreReview(
        id: j['id'].toString(),
        rating: _int(j['rating']),
        comment: _str(j['comment']),
        authorName: j['authorName']?.toString() ?? 'Cliente',
        verified: j['verified'] == true,
        createdAt: j['createdAt'] == null ? null : DateTime.tryParse(j['createdAt'].toString()),
      );

  @override
  List<Object?> get props => [id];
}
