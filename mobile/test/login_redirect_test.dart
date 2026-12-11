import 'package:puestito/core/navigation/app_navigator.dart';
import 'package:puestito/core/store_config/store_config.dart';
import 'package:puestito/features/auth/presentation/auth_redirect.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('admin login redirect picks the tab to open', () {
    expect(
      loginRedirectTab(StoreConfig.fromJson(const {'loginRedirectTo': 'home'})),
      AppNavigator.homeTab,
    );
    expect(
      loginRedirectTab(
        StoreConfig.fromJson(const {'loginRedirectTo': 'account'}),
      ),
      AppNavigator.accountTab,
    );
    // Not configured or unknown: stay where the shopper was.
    expect(loginRedirectTab(const StoreConfig()), isNull);
    expect(
      loginRedirectTab(StoreConfig.fromJson(const {'loginRedirectTo': 'x'})),
      isNull,
    );
  });

}
