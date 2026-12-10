import 'package:flutter_test/flutter_test.dart';
import 'package:bagisto_flutter/features/merchant/data/merchant_models.dart';
import 'package:bagisto_flutter/features/merchant/domain/pos_cart.dart';

ProductItem product({
  String id = 'p1',
  double price = 10,
  double? promoPrice,
  bool trackStock = true,
  double quantity = 100,
  double reserved = 0,
}) {
  return ProductItem.fromJson({
    'id': id,
    'stallId': 's1',
    'name': 'Prod $id',
    'price': price,
    'promoPrice': promoPrice,
    'unit': 'PIECE',
    'status': 'ACTIVE',
    'trackStock': trackStock,
    'inventory': {'quantity': quantity, 'reserved': reserved},
  });
}

void main() {
  group('PosCart', () {
    test('agrega items y calcula total en centavos', () {
      final cart = PosCart();
      cart.add(product(price: 19.99));
      cart.add(product(id: 'p2', price: 5.01));
      expect(cart.count, 2);
      expect(cart.subtotalCents, 2500);
    });

    test('usa promoPrice cuando es menor', () {
      final cart = PosCart();
      cart.add(product(price: 30, promoPrice: 25));
      expect(cart.subtotalCents, 2500);
    });

    test('no excede el stock disponible', () {
      final cart = PosCart();
      final p = product(quantity: 5, reserved: 3); // available = 2
      expect(cart.add(p), isTrue);
      expect(cart.add(p), isTrue);
      expect(cart.add(p), isFalse); // tercera unidad no cabe
      expect(cart[p.id]!.quantity, 2);
    });

    test('producto sin control de stock es ilimitado', () {
      final cart = PosCart();
      final p = product(trackStock: false);
      for (var i = 0; i < 50; i++) {
        expect(cart.add(p), isTrue);
      }
      expect(cart[p.id]!.quantity, 50);
    });

    test('decrementar a cero elimina el item', () {
      final cart = PosCart();
      final p = product();
      cart.add(p);
      cart.add(p);
      cart.decrement(p.id);
      cart.decrement(p.id);
      expect(cart.isEmpty, isTrue);
    });

    test('descuento nunca deja total negativo', () {
      final cart = PosCart();
      cart.add(product(price: 10));
      expect(cart.totalCents(discount: 5), 500);
      expect(cart.totalCents(discount: 999), 0);
    });

    test('cantidades fraccionarias (kg)', () {
      final cart = PosCart();
      final p = product(price: 40); // $40/kg
      cart.add(p, 1.5);
      expect(cart.subtotalCents, 6000);
      cart.changeQty(p.id, 0.5);
      expect(cart.subtotalCents, 2000);
    });

    test('toSaleItems tiene el formato del backend', () {
      final cart = PosCart();
      final p = product(id: 'px', price: 12.5);
      cart.add(p);
      cart.increment(p.id);
      final items = cart.toSaleItems();
      expect(items, hasLength(1));
      expect(items.single['productId'], 'px');
      expect(items.single['quantity'], 2);
      expect(items.single['unitPrice'], 12.5);
    });
  });
}
