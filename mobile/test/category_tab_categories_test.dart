import 'package:bagisto_flutter/features/category/data/models/category_model.dart';
import 'package:bagisto_flutter/features/category/data/models/product_model.dart';
import 'package:bagisto_flutter/features/category/data/repository/category_repository.dart';
import 'package:bagisto_flutter/features/category/presentation/bloc/category_bloc.dart';
import 'package:bagisto_flutter/features/category/presentation/pages/category_page.dart';
import 'package:bagisto_flutter/features/category/presentation/widgets/category_banner.dart';
import 'package:bagisto_flutter/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:graphql_flutter/graphql_flutter.dart';

class _FakeRepository extends CategoryRepository {
  _FakeRepository()
    : super(
        client: GraphQLClient(
          link: HttpLink('https://example.com/graphql'),
          cache: GraphQLCache(store: InMemoryStore()),
        ),
      );

  bool treeCalled = false;

  @override
  Future<List<CategoryModel>> getCategoryTabCategories({FetchPolicy? fetchPolicy}) async => const [
    CategoryModel(
      id: '/api/shop/categories/2',
      numericId: 2,
      bannerUrl: 'https://example.com/men.webp',
      translation: CategoryTranslation(name: 'Men'),
      children: [
        CategoryModel(
          id: '/api/shop/categories/3',
          numericId: 3,
          translation: CategoryTranslation(name: 'Winter Wear'),
        ),
      ],
    ),
  ];

  @override
  Future<List<CategoryModel>> getTreeCategories({String? parentId, FetchPolicy? fetchPolicy}) async {
    treeCalled = true;
    return const [];
  }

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
  }) async => const PaginatedProducts(
    totalCount: 0,
    pageInfo: PageInfo(hasNextPage: false),
    products: [],
  );
}

void main() {
  descriptionTests();

  test('bloc loads the tab from the categories API', () async {
    final repository = _FakeRepository();
    final bloc = CategoryBloc(repository: repository);

    bloc.add(LoadCategories());
    final loaded = await bloc.stream.firstWhere(
      (s) => s.status == CategoryStatus.loaded,
    );

    expect(loaded.categories.map((c) => c.name), ['Men']);
    expect(loaded.subCategories.map((c) => c.name), ['Winter Wear']);
    expect(repository.treeCalled, isFalse);
    await bloc.close();
  });

  testWidgets('category name is absent from the category banner', (
    tester,
  ) async {
    final bloc = CategoryBloc(repository: _FakeRepository());
    bloc.add(LoadCategories());
    await bloc.stream.firstWhere(
      (state) => state.status == CategoryStatus.loaded,
    );

    await tester.pumpWidget(
      MaterialApp(
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: BlocProvider.value(value: bloc, child: const CategoryPage()),
      ),
    );

    final banner = find.byType(CategoryBanner);
    expect(banner, findsOneWidget);
    expect(
      find.descendant(of: banner, matching: find.text('Men')),
      findsNothing,
    );
  });
}

void descriptionTests() {
  test('plainDescription strips html and entities', () {
    final category = CategoryModel.fromTreeJson({
      'id': '/api/shop/categories/8',
      '_id': 8,
      'translation': {
        'name': 'Electronics',
        'description':
            '<p>Discover <b>cutting-edge</b>&nbsp;gear &amp; more</p>\n<p></p>',
      },
    });

    expect(category.plainDescription, 'Discover cutting-edge gear & more');
    expect(
      CategoryModel.fromTreeJson({
        'id': 'x',
        'translation': {'description': '<p> </p>'},
      }).plainDescription,
      isEmpty,
    );
  });
}
