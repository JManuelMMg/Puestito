import '../data/merchant_models.dart';

/// Línea del carrito POS. La cantidad puede ser fraccionaria
/// (productos por kg, litro, etc.).
class PosCartItem {
  final ProductItem product;
  double quantity;

  PosCartItem({required this.product, required this.quantity});

  /// Total de la línea en centavos (int, sin flotantes).
  int get totalCents =>
      (toCents(product.effectivePrice) * quantity).round();
}

/// Carrito de venta del POS.
///
/// Reglas:
/// - El precio efectivo usa `promoPrice` cuando es menor que `price`
///   (el backend confirma el precio real al registrar la venta).
/// - Si el producto controla stock, la cantidad no puede exceder
///   `available` (quantity - reserved).
/// - Todos los importes se calculan en centavos enteros.
class PosCart {
  final Map<String, PosCartItem> _items = {};

  Map<String, PosCartItem> get items => Map.unmodifiable(_items);
  bool get isEmpty => _items.isEmpty;
  int get count => _items.values.fold(0, (a, i) => a + i.quantity.round());

  PosCartItem? operator [](String productId) => _items[productId];

  /// Agrega una unidad. Devuelve false si no hay stock suficiente.
  bool add(ProductItem product, [double qty = 1]) {
    final line = _items[product.id];
    if (line == null) {
      if (product.trackStock && qty > product.available) return false;
      _items[product.id] = PosCartItem(product: product, quantity: qty);
      return true;
    }
    return changeQty(product.id, line.quantity + qty);
  }

  /// Cambia la cantidad absoluta. Devuelve false si excede el stock.
  bool changeQty(String productId, double newQty) {
    final line = _items[productId];
    if (line == null) return false;
    if (newQty <= 0) {
      _items.remove(productId);
      return true;
    }
    if (line.product.trackStock && newQty > line.product.available) {
      return false;
    }
    line.quantity = newQty;
    return true;
  }

  void increment(String productId, [double delta = 1]) {
    final line = _items[productId];
    if (line != null) changeQty(productId, line.quantity + delta);
  }

  void decrement(String productId, [double delta = 1]) {
    final line = _items[productId];
    if (line != null) changeQty(productId, line.quantity - delta);
  }

  void remove(String productId) => _items.remove(productId);
  void clear() => _items.clear();

  /// Subtotal en centavos (sin descuento).
  int get subtotalCents =>
      _items.values.fold(0, (a, i) => a + i.totalCents);

  /// Total en centavos aplicando un descuento global en pesos.
  int totalCents({double discount = 0}) {
    final discountCents = toCents(discount);
    final net = subtotalCents - discountCents;
    return net < 0 ? 0 : net;
  }

  /// Items en el formato que espera POST /api/v1/sales.
  List<Map<String, dynamic>> toSaleItems() => _items.values
      .map(
        (i) => {
          'productId': i.product.id,
          'name': i.product.name,
          'quantity': i.quantity,
          'unitPrice': i.product.effectivePrice,
        },
      )
      .toList();
}
