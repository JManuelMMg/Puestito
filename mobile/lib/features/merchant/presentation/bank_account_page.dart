import 'package:flutter/material.dart';
import '../../../../core/api/puestito_api.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_form_field.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../data/merchant_repository.dart';

/// Métodos de cobro / Cuenta bancaria CLABE — Figma `80:1775`.
class BankAccountPage extends StatefulWidget {
  const BankAccountPage({super.key});

  @override
  State<BankAccountPage> createState() => _BankAccountPageState();
}

class _BankAccountPageState extends State<BankAccountPage> {
  final _repo = MerchantRepository();
  final _bankCtrl = TextEditingController();
  final _clabeCtrl = TextEditingController();
  final _holderCtrl = TextEditingController();
  String? _stallId;
  bool _loading = true;
  bool _saving = false;
  String? _maskedClabe;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _bankCtrl.dispose();
    _clabeCtrl.dispose();
    _holderCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      _stallId = await PuestitoApi.selectedStallId();
      if (_stallId != null) {
        final data = await _repo.stallBankAccount(_stallId!);
        final acc = data['bankAccount'] as Map<String, dynamic>?;
        if (acc != null && mounted) {
          _bankCtrl.text = acc['bankName']?.toString() ?? '';
          _holderCtrl.text = acc['holderName']?.toString() ?? '';
          _maskedClabe = acc['clabeMasked']?.toString() ??
              acc['clabeLast4']?.toString();
        }
      }
    } catch (_) {
      // Sin cuenta configurada aún.
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _save() async {
    if (_stallId == null) return;
    final clabe = _clabeCtrl.text.replaceAll(RegExp(r'\s+'), '');
    if (clabe.length != 18) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('La CLABE debe tener 18 dígitos.')),
      );
      return;
    }
    setState(() => _saving = true);
    try {
      await _repo.saveStallBankAccount(_stallId!, {
        'bankName': _bankCtrl.text.trim(),
        'holderName': _holderCtrl.text.trim(),
        'clabe': clabe,
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Cuenta bancaria guardada')),
      );
      _clabeCtrl.clear();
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
              Text('Métodos de cobro', style: PuestitoText.largeTitle(context)),
              const SizedBox(height: 6),
              Text(
                'Configura tu cuenta CLABE para recibir cobros CoDi.',
                style: PuestitoText.subhead(context),
              ),
              const SizedBox(height: 16),
              Expanded(
                child: _loading
                    ? const Center(child: CircularProgressIndicator())
                    : ListView(
                        children: [
                          if (_maskedClabe != null &&
                              _maskedClabe!.isNotEmpty) ...[
                            PuestitoInfoBanner(
                              icon: Icons.verified_user_outlined,
                              text: 'CLABE vinculada: •••• $_maskedClabe',
                              backgroundColor: p.fillOlivaTint,
                              iconColor: p.textOliva,
                            ),
                            const SizedBox(height: 16),
                          ],
                          PuestitoFormField(
                            label: 'Banco',
                            hintText: 'Ej. BBVA, Banorte, NU',
                            controller: _bankCtrl,
                          ),
                          const SizedBox(height: 14),
                          PuestitoFormField(
                            label: 'Titular de la cuenta',
                            hintText: 'Nombre completo',
                            controller: _holderCtrl,
                          ),
                          const SizedBox(height: 14),
                          PuestitoFormField(
                            label: 'CLABE interbancaria (18 dígitos)',
                            hintText: '000000000000000000',
                            controller: _clabeCtrl,
                            keyboardType: TextInputType.number,
                          ),
                          const SizedBox(height: 14),
                          const PuestitoInfoBanner(
                            icon: Icons.lock_outline_rounded,
                            text:
                                'Tu CLABE se almacena cifrada en el servidor para liquidar pagos CoDi.',
                          ),
                        ],
                      ),
              ),
              PuestitoPrimaryButton(
                label: 'Guardar cuenta',
                loading: _saving,
                onPressed: _save,
              ),
              const SizedBox(height: 16),
            ],
          ),
        ),
      ),
    );
  }
}
