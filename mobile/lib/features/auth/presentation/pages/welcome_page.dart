import 'package:flutter/material.dart';
import '../../../../core/constants/asset_constants.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_ui.dart';
import 'login_page.dart';
import 'sign_up_page.dart';

/// Bienvenida y acceso — Figma `Puestito · Bienvenida y acceso` (node 76:3).
class WelcomePage extends StatelessWidget {
  final VoidCallback? onLoginPressed;
  final VoidCallback? onSignUpPressed;

  const WelcomePage({
    super.key,
    this.onLoginPressed,
    this.onSignUpPressed,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);

    return Scaffold(
      backgroundColor: p.bgCanvas,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Column(
            children: [
              const Spacer(flex: 2),
              Image.asset(
                AppAssets.puestitoBrandLogo,
                width: 280,
                height: 280,
                fit: BoxFit.contain,
                errorBuilder: (_, _, _) => Icon(
                  Icons.storefront_rounded,
                  size: 120,
                  color: p.brandTerracota,
                ),
              ),
              const SizedBox(height: 28),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: Column(
                  children: [
                    Text(
                      'Tu negocio, más fácil.',
                      textAlign: TextAlign.center,
                      style: PuestitoText.title2(context),
                    ),
                    const SizedBox(height: 14),
                    Text(
                      'Cobra, organiza tus productos y lleva el control de tu puesto desde un solo lugar.',
                      textAlign: TextAlign.center,
                      style: PuestitoText.subhead(context),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 20),
              Text(
                'Al continuar aceptas nuestros términos y aviso de privacidad.',
                textAlign: TextAlign.center,
                style: PuestitoText.footnote(context),
              ),
              const Spacer(flex: 3),
              PuestitoPrimaryButton(
                label: 'Iniciar sesión',
                onPressed: onLoginPressed ??
                    () {
                      Navigator.of(context).push(
                        MaterialPageRoute(builder: (_) => const LoginPage()),
                      );
                    },
              ),
              const SizedBox(height: 8),
              PuestitoGhostButton(
                label: 'Crear mi cuenta',
                onPressed: onSignUpPressed ??
                    () {
                      Navigator.of(context).push(
                        MaterialPageRoute(builder: (_) => const SignUpPage()),
                      );
                    },
              ),
              const SizedBox(height: 16),
            ],
          ),
        ),
      ),
    );
  }
}
