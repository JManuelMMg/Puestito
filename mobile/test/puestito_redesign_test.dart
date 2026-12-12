import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:puestito/core/theme/app_theme.dart';
import 'package:puestito/core/widgets/puestito_tab_bar.dart';
import 'package:puestito/features/auth/presentation/pages/phone_verification_page.dart';
import 'package:puestito/features/auth/presentation/pages/welcome_page.dart';
import 'package:puestito/features/merchant/presentation/pos_flows.dart';

void main() {
  test('PuestitoPalette tokens match Figma light and dark palettes', () {
    expect(PuestitoPalette.light.bgCanvas, const Color(0xFFF7F1E3));
    expect(PuestitoPalette.light.brandTerracota, const Color(0xFFB75D29));
    expect(PuestitoPalette.light.brandMostaza, const Color(0xFFD99D48));
    expect(PuestitoPalette.light.brandOliva, const Color(0xFF7F913D));
    expect(PuestitoPalette.light.fillCrema, const Color(0xFFEFE3C9));

    expect(PuestitoPalette.dark.bgCanvas, const Color(0xFF17150F));
    expect(PuestitoPalette.dark.brandTerracota, const Color(0xFFD9763F));
  });

  testWidgets('WelcomePage renders Figma copy and primary actions',
      (tester) async {
    bool loginTapped = false;
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.lightTheme,
        home: WelcomePage(
          onLoginPressed: () => loginTapped = true,
          onSignUpPressed: () {},
        ),
      ),
    );
    expect(find.text('Tu negocio, más fácil.'), findsOneWidget);
    expect(find.text('Iniciar sesión'), findsOneWidget);
    expect(find.text('Crear mi cuenta'), findsOneWidget);

    await tester.tap(find.text('Iniciar sesión'));
    expect(loginTapped, isTrue);
  });

  testWidgets('PhoneVerificationPage renders 6 OTP boxes', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.lightTheme,
        home: const PhoneVerificationPage(maskedPhone: '+52 ••• ••• 4821'),
      ),
    );
    expect(find.text('Verifica tu teléfono'), findsOneWidget);
    expect(find.byType(TextField), findsNWidgets(6));
    expect(find.text('Verificar cuenta'), findsOneWidget);
  });

  testWidgets('PuestitoFloatingTabBar switches tabs and shows badge',
      (tester) async {
    int selected = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.lightTheme,
        home: Scaffold(
          bottomNavigationBar: StatefulBuilder(
            builder: (ctx, setState) => PuestitoFloatingTabBar(
              currentIndex: selected,
              onTap: (i) => setState(() => selected = i),
              items: const [
                PuestitoTabItem(icon: Icons.home_outlined, label: 'Inicio'),
                PuestitoTabItem(
                  icon: Icons.shopping_bag_outlined,
                  label: 'Vender',
                  badgeCount: 3,
                ),
              ],
            ),
          ),
        ),
      ),
    );
    expect(find.text('3'), findsOneWidget);
    await tester.tap(find.text('Vender'));
    await tester.pump();
    expect(selected, 1);
  });

  testWidgets('PosCashPaymentPage computes change accurately', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.lightTheme,
        home: PosCashPaymentPage(
          total: 185.0,
          discount: 0,
          onCreateSale: ({
            required method,
            required cashAmount,
            required codiAmount,
            required discountTotal,
            notes,
          }) async =>
              {'number': 'V-001'},
        ),
      ),
    );
    expect(find.text('\$185.00'), findsOneWidget);
    // Default quick amount is $200 -> change = $15.00
    expect(find.text('\$15.00'), findsOneWidget);

    await tester.tap(find.text('\$500'));
    await tester.pump();
    expect(find.text('\$315.00'), findsOneWidget);
  });
}
