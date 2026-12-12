import 'package:flutter/material.dart';
import '../../../../core/api/puestito_api.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_form_field.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../data/merchant_repository.dart';

/// Vinculación de Telegram y reportes — Figma `77:863` y `77:926`.
class TelegramLinkPage extends StatefulWidget {
  const TelegramLinkPage({super.key});

  @override
  State<TelegramLinkPage> createState() => _TelegramLinkPageState();
}

class _TelegramLinkPageState extends State<TelegramLinkPage> {
  final _repo = MerchantRepository();
  final _codeCtrl = TextEditingController();
  bool _loading = true;
  bool _saving = false;
  bool _linked = false;
  String? _username;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _codeCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await _repo.telegramStatus();
      if (!mounted) return;
      setState(() {
        _linked = res['linked'] == true || res['chatId'] != null;
        _username = res['username']?.toString();
        _loading = false;
      });
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _link() async {
    final code = _codeCtrl.text.trim();
    if (code.isEmpty) return;
    setState(() => _saving = true);
    try {
      await PuestitoApi.post<dynamic>(
        '/api/v1/telegram',
        data: {'code': code},
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Telegram vinculado correctamente')),
      );
      _codeCtrl.clear();
      await _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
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
              const SizedBox(height: 12),
              Text('Avisos y Telegram',
                  style: PuestitoText.largeTitle(context)),
              const SizedBox(height: 6),
              Text(
                'Recibe resúmenes de ventas, alertas de stock y avisos CoDi al instante.',
                style: PuestitoText.subhead(context),
              ),
              const SizedBox(height: 16),
              Expanded(
                child: _loading
                    ? const Center(child: CircularProgressIndicator())
                    : ListView(
                        children: [
                          PuestitoInfoBanner(
                            icon: _linked
                                ? Icons.check_circle_outline_rounded
                                : Icons.send_rounded,
                            text: _linked
                                ? 'Telegram vinculado${_username != null ? ' (@$_username)' : ''}.'
                                : 'Abre @PuestitoBot en Telegram, escribe /vincular e ingresa el código aquí.',
                            backgroundColor: _linked
                                ? p.fillOlivaTint
                                : p.fillTalaveraTint,
                            iconColor: _linked ? p.textOliva : p.labelPrimary,
                          ),
                          const SizedBox(height: 16),
                          PuestitoFormField(
                            label: 'Código de vinculación',
                            hintText: 'Ej. 482910',
                            controller: _codeCtrl,
                          ),
                        ],
                      ),
              ),
              PuestitoPrimaryButton(
                label: _linked ? 'Actualizar vínculo' : 'Vincular Telegram',
                loading: _saving,
                onPressed: _link,
              ),
              const SizedBox(height: 16),
            ],
          ),
        ),
      ),
    );
  }
}
