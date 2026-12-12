import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../../core/constants/asset_constants.dart';
import '../../../../core/navigation/app_navigator.dart';
import '../../../../core/store_config/store_config.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_form_field.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../../../merchant/presentation/merchant_home_page.dart';
import '../auth_redirect.dart';
import '../bloc/auth_bloc.dart';
import 'forgot_password_page.dart';
import 'sign_up_page.dart';

/// Login page for existing customers — Figma `Puestito · Inicio de sesión` (node 76:33).
class LoginPage extends StatefulWidget {
  const LoginPage({super.key});

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _obscurePassword = true;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  void _handleLogin() {
    if (_formKey.currentState?.validate() ?? false) {
      context.read<AuthBloc>().add(
            AuthLoginRequested(
              email: _emailController.text.trim(),
              password: _passwordController.text,
            ),
          );
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);

    return Scaffold(
      backgroundColor: p.bgCanvas,
      body: BlocListener<AuthBloc, AuthState>(
        listener: (context, state) {
          if (state is AuthAuthenticated) {
            final targetTab =
                loginRedirectTab(StoreConfig.of(context, listen: false));
            final nav = AppNavigator.of(context);
            Navigator.of(context).popUntil((route) => route.isFirst);
            if (targetTab != null && nav != null) {
              nav.switchToTab(targetTab);
            }
          } else if (state is AuthError) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(state.message),
                backgroundColor: p.statusError,
              ),
            );
          }
        },
        child: SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
            child: Form(
              key: _formKey,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  PuestitoTopBar(
                    showWordmark: false,
                    onBack: () => Navigator.of(context).maybePop(),
                    trailing: [
                      TextButton.icon(
                        onPressed: () {
                          Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) => const MerchantHomePage(),
                            ),
                          );
                        },
                        icon: Icon(
                          Icons.storefront_rounded,
                          size: 18,
                          color: p.brandTerracota,
                        ),
                        label: Text(
                          'Soy vendedor',
                          style: PuestitoText.footnoteSemibold(
                            context,
                            color: p.brandTerracota,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Text(
                    'Qué gusto verte',
                    style: PuestitoText.largeTitle(context),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Inicia sesión para hacer tus pedidos y administrar tu cuenta.',
                    style: PuestitoText.subhead(context),
                  ),
                  const SizedBox(height: 20),
                  PuestitoFormField(
                    label: 'Correo electrónico',
                    hintText: 'nombre@ejemplo.com',
                    controller: _emailController,
                    keyboardType: TextInputType.emailAddress,
                    textInputAction: TextInputAction.next,
                    validator: (value) {
                      if (value == null || value.trim().isEmpty) {
                        return 'Ingresa tu correo electrónico';
                      }
                      if (!value.contains('@')) {
                        return 'Ingresa un correo válido';
                      }
                      return null;
                    },
                  ),
                  const SizedBox(height: 16),
                  PuestitoFormField(
                    label: 'Contraseña',
                    hintText: 'Ingresa tu contraseña',
                    controller: _passwordController,
                    obscureText: _obscurePassword,
                    textInputAction: TextInputAction.done,
                    onFieldSubmitted: (_) => _handleLogin(),
                    suffixIcon: IconButton(
                      icon: Icon(
                        _obscurePassword
                            ? Icons.visibility_outlined
                            : Icons.visibility_off_outlined,
                        color: p.labelSecondary,
                      ),
                      onPressed: () =>
                          setState(() => _obscurePassword = !_obscurePassword),
                    ),
                    validator: (value) {
                      if (value == null || value.isEmpty) {
                        return 'Ingresa tu contraseña';
                      }
                      if (value.length < 6) {
                        return 'Mínimo 6 caracteres';
                      }
                      return null;
                    },
                  ),
                  const SizedBox(height: 12),
                  Center(
                    child: GestureDetector(
                      onTap: () {
                        Navigator.of(context).push(
                          MaterialPageRoute(
                            builder: (_) => const ForgotPasswordPage(),
                          ),
                        );
                      },
                      child: Text(
                        '¿Olvidaste tu contraseña?',
                        style: PuestitoText.footnoteSemibold(
                          context,
                          color: p.brandTerracotaPressed,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    'Al continuar aceptas nuestros términos y aviso de privacidad.',
                    textAlign: TextAlign.center,
                    style: PuestitoText.footnote(context),
                  ),
                  const SizedBox(height: 12),
                  Center(
                    child: Image.asset(
                      AppAssets.canelitoHola,
                      width: 148,
                      height: 148,
                      fit: BoxFit.contain,
                      errorBuilder: (_, _, _) => const SizedBox(height: 40),
                    ),
                  ),
                  const SizedBox(height: 16),
                  BlocBuilder<AuthBloc, AuthState>(
                    builder: (context, state) {
                      final loading = state is AuthLoading;
                      return PuestitoPrimaryButton(
                        label: 'Iniciar sesión',
                        loading: loading,
                        onPressed: _handleLogin,
                      );
                    },
                  ),
                  const SizedBox(height: 8),
                  PuestitoGhostButton(
                    label: 'Crear una cuenta',
                    onPressed: () {
                      Navigator.of(context).pushReplacement(
                        MaterialPageRoute(builder: (_) => const SignUpPage()),
                      );
                    },
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
