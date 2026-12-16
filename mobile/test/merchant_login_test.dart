import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:puestito/core/api/puestito_api.dart';
import 'package:puestito/features/merchant/data/merchant_models.dart';
import 'package:puestito/features/merchant/data/merchant_repository.dart';
import 'package:puestito/features/merchant/presentation/merchant_auth_cubit.dart';
import 'package:puestito/features/merchant/presentation/merchant_login_page.dart';

class _FakeRepository extends MerchantRepository {
  String? errorToThrow;
  PuestitoUser? userToReturn;
  String? requiredCode;

  @override
  Future<PuestitoUser> login(
    String email,
    String password, {
    String? code,
  }) async {
    if (requiredCode != null && code != requiredCode) {
      throw const MerchantCodeRequiredException('Escribe el código de tu app');
    }
    if (errorToThrow != null) throw PuestitoApiException(errorToThrow!);
    return userToReturn ??
        PuestitoUser.fromJson({
          'id': 'u1',
          'email': email,
          'name': 'Vendedor',
          'roles': ['MERCHANT'],
          'permissions': ['sale:write'],
          'stallIds': ['s1'],
          'marketIds': [],
          'organizationIds': [],
          'isSuperAdmin': false,
        });
  }

  @override
  Future<void> logout() async {}
}

void main() {
  Widget buildPage(MerchantAuthCubit cubit) {
    return MaterialApp(
      home: BlocProvider<MerchantAuthCubit>.value(
        value: cubit,
        child: const MerchantLoginPage(),
      ),
    );
  }

  testWidgets('muestra error cuando las credenciales son inválidas', (tester) async {
    final repo = _FakeRepository()..errorToThrow = 'Credenciales inválidas';
    final cubit = MerchantAuthCubit(repository: repo);
    addTearDown(cubit.close);

    await tester.pumpWidget(buildPage(cubit));
    await tester.enterText(find.byType(TextFormField).first, 'vendedor@puesto.mx');
    await tester.enterText(find.byType(TextFormField).last, 'password123');
    await tester.tap(find.text('Entrar'));
    await tester.pumpAndSettle();

    expect(find.text('Credenciales inválidas'), findsOneWidget);
    expect(cubit.state, isNot(isA<MerchantAuthAuthenticated>()));
  });

  testWidgets('login exitoso emite estado autenticado', (tester) async {
    final repo = _FakeRepository();
    final cubit = MerchantAuthCubit(repository: repo);
    addTearDown(cubit.close);

    await tester.pumpWidget(buildPage(cubit));
    await tester.enterText(find.byType(TextFormField).first, 'vendedor@puesto.mx');
    await tester.enterText(find.byType(TextFormField).last, 'password123');
    await tester.tap(find.text('Entrar'));
    await tester.pumpAndSettle();

    expect(cubit.state, isA<MerchantAuthAuthenticated>());
  });

  testWidgets('con verificación en dos pasos pide el código y luego entra', (tester) async {
    final repo = _FakeRepository()..requiredCode = '123456';
    final cubit = MerchantAuthCubit(repository: repo);
    addTearDown(cubit.close);

    await tester.pumpWidget(buildPage(cubit));
    expect(find.byType(TextFormField), findsNWidgets(2));
    await tester.enterText(find.byType(TextFormField).first, 'vendedor@puesto.mx');
    await tester.enterText(find.byType(TextFormField).last, 'password123');
    await tester.ensureVisible(find.text('Entrar'));
    await tester.tap(find.text('Entrar'));
    await tester.pumpAndSettle();

    expect(find.byType(TextFormField), findsNWidgets(3));
    expect(cubit.state, isNot(isA<MerchantAuthAuthenticated>()));

    await tester.enterText(find.byType(TextFormField).last, '123456');
    await tester.ensureVisible(find.text('Entrar'));
    await tester.tap(find.text('Entrar'));
    await tester.pumpAndSettle();

    expect(cubit.state, isA<MerchantAuthAuthenticated>());
  });

  testWidgets('valida formulario vacío', (tester) async {
    final cubit = MerchantAuthCubit(repository: _FakeRepository());
    addTearDown(cubit.close);

    await tester.pumpWidget(buildPage(cubit));
    await tester.tap(find.text('Entrar'));
    await tester.pump();

    expect(find.text('Correo inválido'), findsOneWidget);
  });
}
