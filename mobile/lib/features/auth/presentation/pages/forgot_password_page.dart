import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_form_field.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../bloc/auth_bloc.dart';

/// Forgot Password page — Figma `Puestito · Recuperar contraseña` (node 76:107).
class ForgotPasswordPage extends StatefulWidget {
  const ForgotPasswordPage({super.key});

  @override
  State<ForgotPasswordPage> createState() => _ForgotPasswordPageState();
}

class _ForgotPasswordPageState extends State<ForgotPasswordPage> {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();

  @override
  void dispose() {
    _emailController.dispose();
    super.dispose();
  }

  void _handleSubmit() {
    if (_formKey.currentState?.validate() ?? false) {
      context.read<AuthBloc>().add(
            AuthForgotPasswordRequested(email: _emailController.text.trim()),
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
          if (state is AuthForgotPasswordSuccess) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(state.message),
                backgroundColor: p.brandOliva,
              ),
            );
            Navigator.of(context).pop();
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
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
            child: Form(
              key: _formKey,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const PuestitoTopBar(),
                  const SizedBox(height: 16),
                  Text(
                    'Recupera tu acceso',
                    style: PuestitoText.largeTitle(context),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Te enviaremos un código o enlace para verificar tu identidad.',
                    style: PuestitoText.subhead(context),
                  ),
                  const SizedBox(height: 20),
                  PuestitoFormField(
                    label: 'Correo electrónico',
                    hintText: 'Correo registrado en Puestito',
                    controller: _emailController,
                    keyboardType: TextInputType.emailAddress,
                    textInputAction: TextInputAction.done,
                    onFieldSubmitted: (_) => _handleSubmit(),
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
                  const PuestitoInfoBanner(
                    icon: Icons.verified_user_outlined,
                    text:
                        'Usaremos este correo únicamente para enviarte las instrucciones de recuperación.',
                  ),
                  const Spacer(),
                  BlocBuilder<AuthBloc, AuthState>(
                    builder: (context, state) {
                      final loading = state is AuthLoading;
                      return PuestitoPrimaryButton(
                        label: 'Enviar código',
                        loading: loading,
                        onPressed: _handleSubmit,
                      );
                    },
                  ),
                  const SizedBox(height: 8),
                  PuestitoGhostButton(
                    label: 'Volver a iniciar sesión',
                    onPressed: () => Navigator.of(context).maybePop(),
                  ),
                  const SizedBox(height: 8),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
