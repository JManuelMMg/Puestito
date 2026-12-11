import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:graphql_flutter/graphql_flutter.dart';

import '../../../../core/currency/currency_formatter.dart';
import '../../../account/data/models/review_attachment.dart';
import '../../../store/data/store_models.dart';
import '../../../store/data/store_repository.dart';
import '../models/category_model.dart';
import '../models/filter_model.dart';
import '../models/product_model.dart';

/// Repositorio de catálogo del comprador sobre la API REST propia
/// (`/api/v1/store/*`). Sustituye al cliente GraphQL de Bagisto.
///
/// Los modelos [CategoryModel]/[ProductModel]/[PaginatedProducts] se conservan
/// como DTOs de presentación: `id`/`urlKey` transportan el id real (cuid) del
/// backend y `numericId` queda en null.
class CategoryRepository {
  final StoreRepository _store = StoreRepository();

  CategoryRepository({GraphQLClient? client});

  // ─── Conversores REST → modelos de presentación ──────────────────

  static String _fmt(num? v) =>
      CurrencyFormatter.formatAmount(v, fractionDigits: 2);

  static ProductModel productFromStore(StoreProduct p) {
    final hasPromo = p.promoPrice != null && p.promoPrice! < p.price;
    return ProductModel(
      id: p.id,
      sku: p.sku,
      name: p.name,
      urlKey: p.id,
      description: p.description,
      type: 'simple',
      price: p.unitPrice,
      formattedPrice: _fmt(p.price),
      minimumPrice: p.unitPrice,
      formattedMinimumPrice: _fmt(p.unitPrice),
      specialPrice: hasPromo ? p.promoPrice : null,
      formattedSpecialPrice: hasPromo ? _fmt(p.promoPrice) : null,
      regularMinimumPrice: hasPromo ? p.price : null,
      formattedRegularMinimumPrice: hasPromo ? _fmt(p.price) : null,
      baseImageUrl: p.imageUrl,
      isSaleable: p.inStock,
      totalReviewCount: p.reviewCount,
      categories: [
        if (p.category != null)
          ProductCategory(id: p.category!.id, name: p.category!.name),
      ],
      images: [
        if (p.imageUrl != null)
          ProductImage(
            id: 'img-${p.id}',
            path: p.imageUrl!,
            position: '1',
          ),
      ],
      variants: p.variants
          .map(
            (v) => ProductVariant(
              id: v.id,
              name: v.name,
              sku: v.sku,
              price: v.price,
              formattedPrice: _fmt(v.price),
              isSaleable: p.inStock ? '1' : '0',
            ),
          )
          .toList(),
    );
  }

  static CategoryModel categoryFromStore(StoreCategory c) => CategoryModel(
        id: c.id,
        status: '1',
        displayMode: 'products',
        translation: CategoryTranslation(
          id: c.id,
          name: c.name,
          slug: c.slug,
          urlPath: c.slug,
        ),
      );

  // ─── Búsquedas y categorías ──────────────────────────────────────

  /// Tells the store what was searched. Best effort: no existe endpoint
  /// propio todavía, así que solo se registra en debug.
  Future<void> logSearchTerm({
    required String term,
    required int results,
  }) async {
    debugPrint('[CategoryRepo] logSearchTerm "$term" → $results results');
  }

  /// Fetch a single category by id (cuid).
  Future<CategoryModel?> getCategory(
    String id, {
    FetchPolicy? fetchPolicy,
  }) async {
    try {
      final categories = await _store.categories();
      for (final c in categories) {
        if (c.id == id) return categoryFromStore(c);
      }
      return null;
    } catch (e) {
      debugPrint('[CategoryRepo] getCategory failed: $e');
      return null;
    }
  }

  /// Categorías planas del marketplace (la API no maneja árbol padre/hijo;
  /// `parentId` se ignora y `children` queda vacío).
  Future<List<CategoryModel>> getTreeCategories({
    String? parentId,
    FetchPolicy? fetchPolicy,
  }) async {
    final categories = await _store.categories();
    return categories.map(categoryFromStore).toList();
  }

  /// Categorías del tab Categorías: igual que el árbol (lista plana activa).
  Future<List<CategoryModel>> getCategoryTabCategories({
    FetchPolicy? fetchPolicy,
  }) async {
    final categories = await _store.categories();
    return categories.map(categoryFromStore).toList();
  }

  /// Categorías para secciones de inicio/búsqueda.
  Future<List<CategoryModel>> getHomeCategories({
    FetchPolicy? fetchPolicy,
  }) async {
    final categories = await _store.categories();
    return categories.map(categoryFromStore).toList();
  }

  // ─── Productos ───────────────────────────────────────────────────

  /// Parse del "filter string" legado de Bagisto (`'{"category_id":"x"}'`)
  /// a los parámetros REST. Atributos de filtro no soportados se ignoran;
  /// `price` ("min,max") sí se reenvía al backend.
  static ({String? categoryId, double? minPrice, double? maxPrice, bool promo})
      _parseFilter(String? filter) {
    if (filter == null || filter.isEmpty) {
      return (categoryId: null, minPrice: null, maxPrice: null, promo: false);
    }
    try {
      final map = json.decode(filter) as Map<String, dynamic>;
      String? categoryId;
      double? minPrice;
      double? maxPrice;
      var promo = false;
      for (final entry in map.entries) {
        final key = entry.key.toLowerCase();
        final value = entry.value.toString();
        if (key == 'category_id' || key == 'categoryid') {
          categoryId = value;
        } else if (key == 'price') {
          final parts = value.split(',');
          if (parts.length == 2) {
            minPrice = double.tryParse(parts[0]);
            maxPrice = double.tryParse(parts[1]);
          }
        } else if (key == 'promo' || key == 'special_price' || key == 'new') {
          promo = promo || value == '1' || value == 'true';
        }
      }
      return (
        categoryId: categoryId,
        minPrice: minPrice,
        maxPrice: maxPrice,
        promo: promo,
      );
    } catch (_) {
      return (categoryId: null, minPrice: null, maxPrice: null, promo: false);
    }
  }

  static String _sortKey(String? sortKey, bool? reverse) {
    final key = (sortKey ?? '').toUpperCase();
    final rev = reverse == true;
    switch (key) {
      case 'PRICE':
        return rev ? 'price_desc' : 'price_asc';
      case 'NAME':
        return 'name';
      default:
        return 'newest';
    }
  }

  /// `after`/`endCursor` codifica el número de página siguiente.
  static int _pageFromCursor(String? cursor, {int fallback = 1}) {
    if (cursor == null || cursor.isEmpty) return fallback;
    return int.tryParse(cursor) ?? fallback;
  }

  static PageInfo _pageInfo({
    required int page,
    required int pages,
    required int take,
  }) {
    final hasNext = page < pages;
    return PageInfo(
      endCursor: hasNext ? '${page + 1}' : null,
      hasNextPage: hasNext,
      hasPreviousPage: page > 1,
    );
  }

  static PaginatedProducts _paginated(
    ({List<StoreProduct> products, int page, int pages, int total}) result, {
    required int take,
  }) {
    return PaginatedProducts(
      totalCount: result.total,
      pageInfo: _pageInfo(page: result.page, pages: result.pages, take: take),
      products: result.products.map(productFromStore).toList(),
    );
  }

  /// Fetch products with pagination & filters.
  Future<PaginatedProducts> getProducts({
    String? query,
    String? sortKey,
    bool? reverse,
    int? first,
    int? last,
    String? after,
    String? before,
    String? channel,
    String? locale,
    String? filter,
  }) async {
    final take = (first ?? last ?? 20).clamp(1, 60);
    final result = await _store.products(
      q: query,
      sort: _sortKey(sortKey, reverse),
      page: _pageFromCursor(after),
      take: take,
    );
    return _paginated(result, take: take);
  }

  /// Fetch products filtered by category (filter string JSON de Bagisto).
  Future<PaginatedProducts> getFilterProducts({
    required String filter,
    String? sortKey,
    bool? reverse,
    int? first,
    int? last,
    String? after,
    String? before,
    bool useCacheFirst = false,
  }) async {
    final parsed = _parseFilter(filter);
    final take = (first ?? last ?? 12).clamp(1, 60);
    final result = await _store.products(
      categoryId: parsed.categoryId,
      promo: parsed.promo,
      minPrice: parsed.minPrice,
      maxPrice: parsed.maxPrice,
      sort: _sortKey(sortKey, reverse),
      page: _pageFromCursor(after),
      take: take,
    );
    return _paginated(result, take: take);
  }

  /// Fetch single product by URL key. En Puestito `urlKey == id` (cuid).
  Future<ProductModel> getProductByUrlKey(
    String urlKey, {
    String? productType,
    FetchPolicy fetchPolicy = FetchPolicy.cacheAndNetwork,
  }) async {
    final id = _normalizeProductId(urlKey);
    final product = await _store.product(id);
    if (product == null) {
      throw Exception('Producto no encontrado');
    }
    return productFromStore(product);
  }

  /// Fetch single product by ID.
  Future<ProductModel> getProductById(
    String productId, {
    String? productType,
    FetchPolicy fetchPolicy = FetchPolicy.cacheAndNetwork,
  }) async {
    final id = _normalizeProductId(productId);
    final product = await _store.product(id);
    if (product == null) {
      throw Exception('Producto no encontrado');
    }
    return productFromStore(product);
  }

  /// Acepta cuid puro o rutas legadas tipo `/api/shop/products/16`.
  static String _normalizeProductId(String raw) {
    var id = raw.trim();
    final idx = id.lastIndexOf('/');
    if (idx >= 0) id = id.substring(idx + 1);
    return id;
  }

  // ─── Booking / filtros / adjuntos (no soportados por Puestito) ───

  Future<List<BookingSlotOption>> getBookingSlots({
    required BookingProductData booking,
    required String date,
    String? rentingType,
  }) async {
    return const [];
  }

  Future<FilterAttribute?> getFilterOptions({
    required String attributeId,
    String locale = 'en',
  }) async {
    return null;
  }

  /// Puestito no tiene atributos configurables: no hay filtros dinámicos.
  Future<List<FilterAttribute>> getCategoryAttributeFilters({
    String categorySlug = '',
    int first = 50,
  }) async {
    return const [];
  }

  /// Las reseñas de Puestito no tienen adjuntos multimedia.
  Future<Map<String, List<ReviewAttachment>>> getProductReviewAttachments(
    int productId, {
    int first = 50,
  }) async {
    return const {};
  }

  /// Productos relacionados: misma categoría, excluyendo el actual.
  Future<List<ProductModel>> getRelatedProducts(
    String urlKey, {
    int first = 10,
  }) async {
    try {
      final id = _normalizeProductId(urlKey);
      final product = await _store.product(id);
      if (product?.category == null) return const [];
      final result = await _store.products(
        categoryId: product!.category!.id,
        take: first + 1,
      );
      return result.products
          .where((p) => p.id != id)
          .take(first)
          .map(productFromStore)
          .toList();
    } catch (e) {
      debugPrint('[CategoryRepo] getRelatedProducts failed: $e');
      return const [];
    }
  }
}
