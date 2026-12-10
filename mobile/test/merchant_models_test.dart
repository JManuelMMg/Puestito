import 'package:flutter_test/flutter_test.dart';
import 'package:bagisto_flutter/features/merchant/data/merchant_models.dart';

void main() {
  group('PuestitoUser', () {
    test('parsea roles, permisos y scopes', () {
      final user = PuestitoUser.fromJson({
        'id': 'u1',
        'email': 'vendedor@puesto.mx',
        'name': 'Vendedor',
        'roles': ['MERCHANT'],
        'permissions': ['sale:write', 'product:read'],
        'stallIds': ['s1', 's2'],
        'marketIds': ['m1'],
        'organizationIds': ['o1'],
        'isSuperAdmin': false,
      });
      expect(user.hasPermission('sale:write'), isTrue);
      expect(user.hasPermission('cash:write'), isFalse);
      expect(user.stallIds, ['s1', 's2']);
    });

    test('super admin tiene todos los permisos', () {
      final user = PuestitoUser.fromJson({
        'id': 'u2',
        'email': 'a@b.c',
        'name': 'Admin',
        'roles': ['SUPER_ADMIN'],
        'permissions': [],
        'stallIds': [],
        'marketIds': [],
        'organizationIds': [],
        'isSuperAdmin': true,
      });
      expect(user.hasPermission('anything'), isTrue);
    });
  });

  group('ProductItem', () {
    test('precio promocional y stock disponible', () {
      final p = ProductItem.fromJson({
        'id': 'p1',
        'stallId': 's1',
        'name': 'Jitomate',
        'price': '25.50',
        'promoPrice': '20.00',
        'unit': 'KILOGRAM',
        'status': 'ACTIVE',
        'trackStock': true,
        'stockMin': 5,
        'inventory': {'quantity': '30', 'reserved': '5'},
      });
      expect(p.effectivePrice, 20.0);
      expect(p.available, 25.0);
      expect(p.inStock, isTrue);
      expect(p.lowStock, isFalse);
    });

    test('agotado cuando no hay stock', () {
      final p = ProductItem.fromJson({
        'id': 'p2',
        'stallId': 's1',
        'name': 'Pan',
        'price': 15,
        'unit': 'PIECE',
        'status': 'ACTIVE',
        'trackStock': true,
        'inventory': {'quantity': '2', 'reserved': '2'},
      });
      expect(p.inStock, isFalse);
    });
  });

  group('DashboardData', () {
    test('parsea resumen del día', () {
      final d = DashboardData.fromJson({
        'stalls': [
          {'id': 's1', 'number': '12', 'name': 'Frutas', 'status': 'ACTIVE', 'marketId': 'm1'},
        ],
        'today': {'total': '1500.75', 'count': 8, 'codi': '400', 'cash': '900', 'mixed': '200'},
        'yesterday': {'total': '1200', 'count': 6},
        'openSession': {'id': 'cs1', 'status': 'OPEN'},
        'recentSales': [
          {'id': 'v1', 'number': 'V-000001', 'total': '100', 'status': 'PAID'},
        ],
      });
      expect(d.stalls.single.label, 'Puesto 12 · Frutas');
      expect(d.today!.total, 1500.75);
      expect(d.today!.count, 8);
      expect(d.openSession!['id'], 'cs1');
      expect(d.recentSales.single['number'], 'V-000001');
    });
  });

  group('MarketplaceOrder', () {
    test('parsea pedido con items', () {
      final o = MarketplaceOrder.fromJson({
        'id': 'o1',
        'number': 'P-000001',
        'status': 'PENDING',
        'total': '350.50',
        'stallId': 's1',
        'stall': {'number': '12', 'name': 'Frutas'},
        'market': {'name': 'Tianguis Centro'},
        'customerName': 'María',
        'items': [
          {'productId': 'p1', 'quantity': 2, 'total': '350.50'},
        ],
      });
      expect(o.number, 'P-000001');
      expect(o.items.length, 1);
      expect(o.marketName, 'Tianguis Centro');
    });
  });

  group('toCents', () {
    test('convierte decimales a centavos sin flotantes', () {
      expect(toCents('19.99'), 1999);
      expect(toCents(0.1 + 0.2), 30);
      expect(toCents(null), 0);
    });
  });
}
