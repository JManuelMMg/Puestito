import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_form_field.dart';
import '../../../../core/widgets/puestito_ui.dart';

/// Verificación de teléfono — Figma `Puestito · Verificación de teléfono` (node 76:142).
class PhoneVerificationPage extends StatefulWidget {
  final String maskedPhone;
  final Future<bool> Function(String code)? onVerify;
  final VoidCallback? onResend;

  const PhoneVerificationPage({
    super.key,
    required this.maskedPhone,
    this.onVerify,
    this.onResend,
  });

  @override
  State<PhoneVerificationPage> createState() => _PhoneVerificationPageState();
}

class _PhoneVerificationPageState extends State<PhoneVerificationPage> {
  final List<TextEditingController> _controllers =
      List.generate(6, (_) => TextEditingController());
  final List<FocusNode> _focusNodes = List.generate(6, (_) => FocusNode());
  Timer? _timer;
  int _secondsLeft = 30;
  bool _verifying = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _startTimer();
  }

  void _startTimer() {
    _timer?.cancel();
    setState(() => _secondsLeft = 30);
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted) return;
      if (_secondsLeft <= 1) {
        t.cancel();
        setState(() => _secondsLeft = 0);
      } else {
        setState(() => _secondsLeft--);
      }
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    for (final c in _controllers) {
      c.dispose();
    }
    for (final f in _focusNodes) {
      f.dispose();
    }
    super.dispose();
  }

  String get _code => _controllers.map((c) => c.text).join();

  Future<void> _submit() async {
    final code = _code;
    if (code.length < 6) {
      setState(() => _error = 'Ingresa los 6 dígitos del código.');
      return;
    }
    setState(() {
      _verifying = true;
      _error = null;
    });
    final ok = widget.onVerify != null ? await widget.onVerify!(code) : true;
    if (!mounted) return;
    setState(() => _verifying = false);
    if (ok) {
      Navigator.of(context).pop(true);
    } else {
      setState(() => _error = 'Código incorrecto. Intenta de nuevo.');
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final mmss = '00:${_secondsLeft.toString().padLeft(2, '0')}';

    return Scaffold(
      backgroundColor: p.bgCanvas,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: 8),
              const PuestitoTopBar(),
              const SizedBox(height: 16),
              Text(
                'Verifica tu teléfono',
                style: PuestitoText.largeTitle(context),
              ),
              const SizedBox(height: 6),
              Text(
                'Escribe el código de 6 dígitos que enviamos al ${widget.maskedPhone}.',
                style: PuestitoText.subhead(context),
              ),
              const SizedBox(height: 24),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: List.generate(6, (i) {
                  final hasValue = _controllers[i].text.isNotEmpty;
                  return SizedBox(
                    width: 48,
                    height: 58,
                    child: TextField(
                      controller: _controllers[i],
                      focusNode: _focusNodes[i],
                      textAlign: TextAlign.center,
                      keyboardType: TextInputType.number,
                      maxLength: 1,
                      inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                      style: PuestitoText.title1(context),
                      decoration: InputDecoration(
                        counterText: '',
                        filled: true,
                        fillColor: p.bgSurface,
                        contentPadding: EdgeInsets.zero,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: BorderSide(
                            color: hasValue ? p.brandTerracota : p.separator,
                            width: 1.5,
                          ),
                        ),
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: BorderSide(
                            color: hasValue ? p.brandTerracota : p.separator,
                            width: 1.5,
                          ),
                        ),
                        focusedBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: BorderSide(
                            color: p.brandTerracota,
                            width: 2,
                          ),
                        ),
                      ),
                      onChanged: (val) {
                        setState(() => _error = null);
                        if (val.isNotEmpty && i < 5) {
                          _focusNodes[i + 1].requestFocus();
                        } else if (val.isEmpty && i > 0) {
                          _focusNodes[i - 1].requestFocus();
                        }
                      },
                    ),
                  );
                }),
              ),
              const SizedBox(height: 16),
              Center(
                child: _secondsLeft > 0
                    ? Text(
                        '¿No recibiste el código? Reenviar en $mmss',
                        style: PuestitoText.footnote(context),
                      )
                    : TextButton(
                        onPressed: () {
                          widget.onResend?.call();
                          _startTimer();
                        },
                        child: Text(
                          'Reenviar código',
                          style: PuestitoText.footnoteSemibold(
                            context,
                            color: p.brandTerracota,
                          ),
                        ),
                      ),
              ),
              if (_error != null) ...[
                const SizedBox(height: 8),
                Center(
                  child: Text(
                    _error!,
                    style: PuestitoText.footnoteSemibold(
                      context,
                      color: p.statusError,
                    ),
                  ),
                ),
              ],
              const SizedBox(height: 16),
              PuestitoInfoBanner(
                icon: Icons.verified_user_outlined,
                text: 'Nunca compartas tu código con otra persona.',
                backgroundColor: p.fillMostazaTint,
                iconColor: p.textMostaza,
              ),
              const Spacer(),
              PuestitoPrimaryButton(
                label: 'Verificar cuenta',
                loading: _verifying,
                onPressed: _submit,
              ),
              const SizedBox(height: 20),
            ],
          ),
        ),
      ),
    );
  }
}
