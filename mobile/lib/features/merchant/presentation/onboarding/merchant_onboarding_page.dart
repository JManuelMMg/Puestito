import 'package:flutter/material.dart';
import '../../../../core/constants/asset_constants.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_form_field.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../../data/merchant_models.dart';
import '../../data/merchant_repository.dart';

/// Flujo de alta de negocio / puesto — Figma `76:185`, `76:231`, `76:293`.
/// Conectado a `POST /api/v1/onboarding`.
class MerchantOnboardingPage extends StatefulWidget {
  const MerchantOnboardingPage({super.key});

  @override
  State<MerchantOnboardingPage> createState() => _MerchantOnboardingPageState();
}

class _MerchantOnboardingPageState extends State<MerchantOnboardingPage> {
  final _repo = MerchantRepository();
  final _businessCtrl = TextEditingController();
  final _stallNameCtrl = TextEditingController();
  final _stallNumberCtrl = TextEditingController();
  final _zoneCtrl = TextEditingController();

  int _step = 0; // 0: Alta de negocio, 1: Elegir mercado, 2: Config del puesto
  String _businessType = 'Frutas y verduras';
  List<StorefrontMarket> _markets = [];
  String? _selectedMarketId;
  bool _loadingMarkets = true;
  bool _submitting = false;

  static const _types = [
    'Frutas y verduras',
    'Carnes y pescados',
    'Comida preparada',
    'Abarrotes y semillas',
    'Panadería',
    'Flores y artesanías',
  ];

  @override
  void initState() {
    super.initState();
    _loadMarkets();
  }

  @override
  void dispose() {
    _businessCtrl.dispose();
    _stallNameCtrl.dispose();
    _stallNumberCtrl.dispose();
    _zoneCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadMarkets() async {
    try {
      final list = await _repo.storefrontMarkets();
      if (mounted) {
        setState(() {
          _markets = list;
          if (list.isNotEmpty) _selectedMarketId = list.first.id;
          _loadingMarkets = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loadingMarkets = false);
    }
  }

  Future<void> _submit() async {
    if (_stallNameCtrl.text.trim().isEmpty ||
        _stallNumberCtrl.text.trim().isEmpty ||
        _selectedMarketId == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Completa los datos del puesto.')),
      );
      return;
    }
    setState(() => _submitting = true);
    try {
      await _repo.onboardingSetup({
        'organizationName': _businessCtrl.text.trim().isEmpty
            ? _stallNameCtrl.text.trim()
            : _businessCtrl.text.trim(),
        'marketId': _selectedMarketId,
        'stallName': _stallNameCtrl.text.trim(),
        'stallNumber': _stallNumberCtrl.text.trim(),
        'businessType': _businessType,
        if (_zoneCtrl.text.trim().isNotEmpty) 'zone': _zoneCtrl.text.trim(),
      });
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(e.toString())));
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
              PuestitoTopBar(
                onBack: _step > 0
                    ? () => setState(() => _step--)
                    : () => Navigator.of(context).maybePop(),
              ),
              const SizedBox(height: 12),
              LinearProgressIndicator(
                value: (_step + 1) / 3,
                backgroundColor: p.fillCrema,
                color: p.brandTerracota,
                borderRadius: BorderRadius.circular(4),
              ),
              const SizedBox(height: 16),
              Expanded(
                child: switch (_step) {
                  0 => _buildStepBusiness(context),
                  1 => _buildStepMarket(context, p),
                  _ => _buildStepStall(context),
                },
              ),
              const SizedBox(height: 12),
              PuestitoPrimaryButton(
                label: _step < 2 ? 'Continuar' : 'Crear mi puesto',
                loading: _submitting,
                onPressed: () {
                  if (_step < 2) {
                    setState(() => _step++);
                  } else {
                    _submit();
                  }
                },
              ),
              const SizedBox(height: 16),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildStepBusiness(BuildContext context) {
    return ListView(
      children: [
        Text('Alta de negocio', style: PuestitoText.largeTitle(context)),
        const SizedBox(height: 6),
        Text(
          'Cuéntanos cómo se llama tu negocio y qué vendes.',
          style: PuestitoText.subhead(context),
        ),
        const SizedBox(height: 20),
        PuestitoFormField(
          label: 'Nombre comercial',
          hintText: 'Ej. Frutas Doña Rosa',
          controller: _businessCtrl,
        ),
        const SizedBox(height: 16),
        Text('Giro del puesto', style: PuestitoText.footnoteSemibold(context)),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: _types
              .map(
                (t) => PuestitoChip(
                  label: t,
                  selected: _businessType == t,
                  onTap: () => setState(() => _businessType = t),
                ),
              )
              .toList(),
        ),
        const SizedBox(height: 20),
        Center(
          child: Image.asset(
            AppAssets.canelitoBienvenido,
            width: 130,
            height: 130,
            fit: BoxFit.contain,
          ),
        ),
      ],
    );
  }

  Widget _buildStepMarket(BuildContext context, PuestitoPalette p) {
    return ListView(
      children: [
        Text('Selecciona tu mercado', style: PuestitoText.largeTitle(context)),
        const SizedBox(height: 6),
        Text(
          'Elige el mercado o tianguis donde está tu puesto.',
          style: PuestitoText.subhead(context),
        ),
        const SizedBox(height: 16),
        if (_loadingMarkets)
          const Center(child: CircularProgressIndicator())
        else if (_markets.isEmpty)
          const PuestitoInfoBanner(
            icon: Icons.info_outline_rounded,
            text: 'No hay mercados disponibles en este momento.',
          )
        else
          PuestitoCard(
            padding: EdgeInsets.zero,
            child: Column(
              children: [
                for (int i = 0; i < _markets.length; i++) ...[
                  if (i > 0) Divider(height: 1, color: p.separator),
                  ListTile(
                    leading: CircleAvatar(
                      backgroundColor: _markets[i].id == _selectedMarketId
                          ? p.fillTerracotaTint
                          : p.fillCrema,
                      child: Icon(
                        Icons.store_mall_directory_rounded,
                        color: _markets[i].id == _selectedMarketId
                            ? p.brandTerracota
                            : p.labelSecondary,
                      ),
                    ),
                    title: Text(_markets[i].name,
                        style: PuestitoText.headline(context)),
                    subtitle: _markets[i].address != null
                        ? Text(_markets[i].address!,
                            style: PuestitoText.footnote(context))
                        : null,
                    trailing: _markets[i].id == _selectedMarketId
                        ? Icon(Icons.check_circle_rounded,
                            color: p.brandTerracota)
                        : null,
                    onTap: () =>
                        setState(() => _selectedMarketId = _markets[i].id),
                  ),
                ],
              ],
            ),
          ),
      ],
    );
  }

  Widget _buildStepStall(BuildContext context) {
    return ListView(
      children: [
        Text('Tu puesto', style: PuestitoText.largeTitle(context)),
        const SizedBox(height: 6),
        Text(
          'Configura los datos visibles para tus clientes.',
          style: PuestitoText.subhead(context),
        ),
        const SizedBox(height: 20),
        PuestitoFormField(
          label: 'Nombre del puesto',
          hintText: 'Ej. Puesto 24 · Frutas frescas',
          controller: _stallNameCtrl,
        ),
        const SizedBox(height: 14),
        PuestitoFormField(
          label: 'Número de local o puesto',
          hintText: 'Ej. 24',
          controller: _stallNumberCtrl,
        ),
        const SizedBox(height: 14),
        PuestitoFormField(
          label: 'Pasillo o zona (opcional)',
          hintText: 'Ej. Pasillo B',
          controller: _zoneCtrl,
        ),
      ],
    );
  }
}
