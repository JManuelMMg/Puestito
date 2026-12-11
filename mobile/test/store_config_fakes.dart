import 'package:bagisto_flutter/core/store_config/store_config.dart';
import 'package:bagisto_flutter/core/store_config/store_config_cubit.dart';
import 'package:bagisto_flutter/core/store_config/store_config_repository.dart';
import 'package:bagisto_flutter/features/category/data/models/category_model.dart';
import 'package:bagisto_flutter/features/category/data/models/product_model.dart';
import 'package:bagisto_flutter/features/category/data/repository/category_repository.dart';
import 'package:graphql_flutter/graphql_flutter.dart';

/// A [StoreConfigCubit] that starts with [json] parsed as the store config.
StoreConfigCubit seededStoreConfigCubit(Map<String, dynamic> json) {
  return _SeededStoreConfigCubit(StoreConfig.fromJson(json));
}

class _SeededStoreConfigCubit extends StoreConfigCubit {
  _SeededStoreConfigCubit(StoreConfig config)
    : super(
        repository: StoreConfigRepository(
          client: GraphQLClient(
            link: HttpLink('https://example.com/graphql'),
            cache: GraphQLCache(),
          ),
        ),
      ) {
    emit(config);
  }

  @override
  Future<void> load() async {}
}

/// CategoryRepository fake que no toca la red: devuelve listas vacías para
/// los métodos que los blocs de búsqueda/categoría invocan en tests de UI.
class EmptyCategoryRepository extends CategoryRepository {
  EmptyCategoryRepository()
    : super(
        client: GraphQLClient(
          link: HttpLink('https://example.com/graphql'),
          cache: GraphQLCache(),
        ),
      );

  @override
  Future<List<CategoryModel>> getHomeCategories({
    FetchPolicy? fetchPolicy,
  }) async =>
      const [];

  @override
  Future<List<CategoryModel>> getCategoryTabCategories({
    FetchPolicy? fetchPolicy,
  }) async =>
      const [];

  @override
  Future<List<CategoryModel>> getTreeCategories({
    String? parentId,
    FetchPolicy? fetchPolicy,
  }) async =>
      const [];

  @override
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
  }) async =>
      const PaginatedProducts(
        totalCount: 0,
        pageInfo: PageInfo(hasNextPage: false),
        products: [],
      );

  @override
  Future<PaginatedProducts> getFilterProducts({
    required String filter,
    String? sortKey,
    bool? reverse,
    int? first,
    int? last,
    String? after,
    String? before,
    bool useCacheFirst = false,
  }) async =>
      const PaginatedProducts(
        totalCount: 0,
        pageInfo: PageInfo(hasNextPage: false),
        products: [],
      );

  @override
  Future<void> logSearchTerm({
    required String term,
    required int results,
  }) async {}
}
