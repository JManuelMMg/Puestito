import 'dart:convert';

import '../../../../core/currency/currency_formatter.dart';
import '../../../store/data/store_models.dart';
import '../../../store/data/store_repository.dart';
import '../models/home_models.dart';

/// Repository que alimenta la página de inicio del comprador.
///
/// Antes leía las secciones "theme" de Bagisto; ahora define un layout
/// estático (carrusel de categorías + carruseles de productos) y obtiene
/// los datos de la API REST propia `/api/v1/store/*`.
class HomeRepository {
  final StoreRepository _store = StoreRepository();

  /// Layout estático del home: categorías, novedades y ofertas.
  ///
  /// `filters` usa las mismas claves que el bloc ya sabe interpretar
  /// (`sort`, `limit`, y banderas de filtro como `promo`).
  static const List<ThemeCustomization> _sections = [
    ThemeCustomization(
      id: 'home-categories',
      type: 'category_carousel',
      name: 'categories',
      status: true,
      sortOrder: 1,
      options: {'title': 'categories'},
    ),
    ThemeCustomization(
      id: 'home-new',
      type: 'product_carousel',
      name: 'new_products',
      status: true,
      sortOrder: 2,
      options: {
        'title': 'new_products',
        'filters': {'sort': 'NEWEST', 'limit': '12'},
      },
    ),
    ThemeCustomization(
      id: 'home-promo',
      type: 'product_carousel',
      name: 'offers',
      status: true,
      sortOrder: 3,
      options: {
        'title': 'offers',
        'filters': {'promo': '1', 'sort': 'newest', 'limit': '12'},
      },
    ),
  ];

  /// Secciones visibles del home (layout estático de Puestito).
  Future<List<ThemeCustomization>> fetchSections() async => _sections;

  /// Alias for backward compatibility
  Future<List<ThemeCustomization>> fetchThemeCustomizations() => fetchSections();

  static HomeCategory _homeCategoryFromStore(StoreCategory c) => HomeCategory(
        id: c.id,
        name: c.name,
        slug: c.slug,
        position: 0,
        status: '1',
        displayMode: 'products',
      );

  /// Categorías para el carrusel del home. `parentId` se acepta por
  /// compatibilidad pero la API REST devuelve categorías planas.
  Future<List<HomeCategory>> fetchHomeCategories({
    int? parentId,
    int? limit,
  }) async {
    final categories = await _store.categories();
    final home = categories.map(_homeCategoryFromStore).toList();
    return limit != null && limit > 0 ? home.take(limit).toList() : home;
  }

  static String _fmt(num? v) =>
      CurrencyFormatter.formatAmount(v, fractionDigits: 2);

  static HomeProduct _homeProductFromStore(StoreProduct p) {
    final hasPromo = p.promoPrice != null && p.promoPrice! < p.price;
    return HomeProduct(
      id: p.id,
      numericId: null,
      sku: p.sku ?? '',
      type: 'simple',
      name: p.name,
      urlKey: p.id,
      baseImageUrl: p.imageUrl,
      price: p.unitPrice,
      minimumPrice: p.unitPrice,
      specialPrice: hasPromo ? p.promoPrice : null,
      formattedPrice: _fmt(p.price),
      formattedMinimumPrice: _fmt(p.unitPrice),
      formattedSpecialPrice: hasPromo ? _fmt(p.promoPrice) : null,
      regularMinimumPrice: hasPromo ? p.price : null,
      formattedRegularMinimumPrice: hasPromo ? _fmt(p.price) : null,
      isSaleable: p.inStock,
      isNew: false,
      averageRating: p.ratingAvg ?? 0,
      reviewCount: p.reviewCount,
    );
  }

  /// Productos para los carruseles. `filter` es un JSON opcional con las
  /// claves `promo` y `categoryId`; `sortKey`/`reverse` se mapean a los
  /// valores de orden del backend (`newest`, `price_asc`, `price_desc`,
  /// `name`).
  Future<List<HomeProduct>> fetchProducts({
    int first = 8,
    String? filter,
    String? sortKey,
    bool? reverse,
  }) async {
    var promo = false;
    String? categoryId;
    var sort = _sortFromKey(sortKey, reverse);
    if (filter != null && filter.isNotEmpty) {
      try {
        final map = jsonDecode(filter);
        if (map is Map) {
          promo = map['promo'] == '1' || map['promo'] == true;
          final cid = map['category_id'] ?? map['categoryId'];
          if (cid != null) categoryId = cid.toString();
          final fSort = map['sort']?.toString();
          if (fSort != null && fSort.isNotEmpty) {
            sort = _sortFromKey(fSort, null);
          }
        }
      } catch (_) {}
    }

    final result = await _store.products(
      take: first,
      promo: promo,
      categoryId: categoryId,
      sort: sort,
    );
    return result.products.map(_homeProductFromStore).toList();
  }

  static String _sortFromKey(String? key, bool? reverse) {
    switch (key?.toUpperCase()) {
      case 'PRICE':
        return reverse == true ? 'price_desc' : 'price_asc';
      case 'TITLE':
        return 'name';
      case 'BEST_SELLING':
        return 'newest';
      case 'NEWEST':
      default:
        return 'newest';
    }
  }
}
