import 'package:puestito/core/api/store_api.dart';
import 'package:puestito/core/error/error_mapper.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('unmapped server errors keep the step context', () {
    final message = ErrorMapper.getUserMessage(
      const StoreApiException(
        'Variable "input" got invalid value {"firstName":"A","lastName":"B",'
        '"address1":"x","city":"c","state":"UP","country":"IN",'
        '"postcode":"1","phone":"1","defaultAddress":true,'
        '"useForShipping":true}; Field "useForShipping" is not defined '
        'by type "createAddUpdateCustomerAddressInput" and cannot be '
        'resolved by the server schema validator.',
      ),
      context: 'saving your address book',
    );

    expect(message, contains('saving your address book'));
  });

  test('untranslated server keys are not shown to users', () {
    final message = ErrorMapper.getUserMessage(
      const StoreApiException('bagistoapi::app.graphql.product.invalid-id-format'),
      context: 'loading the product',
    );

    expect(message, isNot(contains('::')));
    expect(message, contains('loading the product'));
  });

  test('readable server errors pass through unchanged', () {
    expect(
      ErrorMapper.getUserMessage(
        const StoreApiException('Coupon code is invalid.'),
        context: 'applying the coupon',
      ),
      'Coupon code is invalid.',
    );
  });
}
