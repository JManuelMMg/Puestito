import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../../core/constants/asset_constants.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_form_field.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../../auth/presentation/pages/forgot_password_page.dart';
import '../../auth/presentation/pages/sign_up_page.dart';
import 'merchant_auth_cubit.dart';

/// Inicio de sesión del módulo "Puesto" (comerciante).
/// Diseño Figma: `Puestito · Inicio de sesión` (node 76:33).
/// Usa las credenciales de Puestito contra `POST /api/v1/auth/login`.
class MerchantLoginPage extends StatefulWidget {
  const MerchantLoginPage({super.key});

  @override
  State<MerchantLoginPage> createState() => _MerchantLoginPageState();
}

class _MerchantLoginPageState extends State<MerchantLoginPage> {
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _codeController = TextEditingController();
  final _formKey = GlobalKey<FormState>();
  bool _needsCode = false;
  bool _loading = false;
  bool _obscurePassword = true;
  String? _error;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    _codeController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    final cubit = context.read<MerchantAuthCubit>();
    final error = await cubit.login(
      _emailController.text,
      _passwordController.text,
      code: _needsCode ? _codeController.text : null,
    );
    if (!mounted) return;
    setState(() {
      _loading = false;
      _needsCode = cubit.codeRequired;
      _codeController.clear();
      _error = error;
    });
  }

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);

    return BlocListener<MerchantAuthCubit, MerchantAuthState>(
      listener: (context, state) {
        if (state is MerchantAuthAuthenticated &&
            Navigator.of(context).canPop()) {
          Navigator.of(context).pop();
        }
      },
      child: Scaffold(
        backgroundColor: p.bgCanvas,
        body: SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
            child: Form(
              key: _formKey,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const PuestitoTopBar(showWordmark: true),
                  const SizedBox(height: 16),
                  Text(
                    'Qué gusto verte',
                    style: PuestitoText.largeTitle(context),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Inicia sesión para administrar tu negocio.',
                    style: PuestitoText.subhead(context),
                  ),
                  const SizedBox(height: 20),
                  PuestitoFormField(
                    label: 'Correo o teléfono celular',
                    hintText: 'correo@puestito.mx',
                    controller: _emailController,
                    keyboardType: TextInputType.emailAddress,
                    textInputAction: TextInputAction.next,
                    validator: (v) =>
                        (v == null || !v.contains('@')) ? 'Correo inválido' : null,
                  ),
                  const SizedBox(height: 16),
                  PuestitoFormField(
                    label: 'Contraseña',
                    hintText: 'Ingresa tu contraseña',
                    controller: _passwordController,
                    obscureText: _obscurePassword,
                    textInputAction: TextInputAction.done,
                    onFieldSubmitted: (_) => _submit(),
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
                    validator: (v) => (v == null || v.length < 8)
                        ? 'Mínimo 8 caracteres'
                        : null,
                  ),
                  if (_needsCode) ...[
                    const SizedBox(height: 16),
                    PuestitoFormField(
                      label: 'Código de tu app (o uno de respaldo)',
                      hintText: '123456',
                      controller: _codeController,
                      textInputAction: TextInputAction.done,
                      onFieldSubmitted: (_) => _submit(),
                      validator: (v) => (v == null || v.trim().length < 6)
                          ? 'Escribe el código'
                          : null,
                    ),
                  ],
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
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: p.fillErrorTint,
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: Text(
                        _error!,
                        style: PuestitoText.footnoteSemibold(
                          context,
                          color: p.statusError,
                        ),
                        textAlign: TextAlign.center,
                      ),
                    ),
                  ],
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
                  PuestitoPrimaryButton(
                    label: _loading ? 'Entrando…' : 'Entrar',
                    loading: _loading,
                    onPressed: _submit,
                  ),
                  const SizedBox(height: 8),
                  PuestitoGhostButton(
                    label: 'Crear una cuenta',
                    onPressed: () {
                      Navigator.of(context).push(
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
