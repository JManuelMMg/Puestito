import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../../core/constants/asset_constants.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';
import 'stall_detail_page.dart';

/// Mapa / croquis del mercado y "Cómo llegar" — Figma `80:118` y `72:3`.
class MarketMapPage extends StatefulWidget {
  final StorefrontMarket market;

  const MarketMapPage({super.key, required this.market});

  @override
  State<MarketMapPage> createState() => _MarketMapPageState();
}

class _MarketMapPageState extends State<MarketMapPage> {
  final _repo = MerchantRepository();
  bool _loading = true;
  String? _error;
  Map<String, dynamic>? _marketData;
  List<Map<String, dynamic>> _stalls = [];
  String _selectedZone = 'Todas';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await _repo.marketStallsMap(widget.market.id);
      if (!mounted) return;
      setState(() {
        _marketData = res['market'] as Map<String, dynamic>?;
        _stalls = (res['stalls'] as List? ?? [])
            .whereType<Map<String, dynamic>>()
            .toList();
        _loading = false;
      });
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = e.toString();
          _loading = false;
        });
      }
    }
  }

  Future<void> _openMaps() async {
    final lat = _marketData?['latitude'];
    final lng = _marketData?['longitude'];
    final query = (lat != null && lng != null)
        ? '$lat,$lng'
        : Uri.encodeComponent(widget.market.address ?? widget.market.name);
    final uri = Uri.parse('https://www.google.com/maps/search/?api=1&query=$query');
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  List<String> get _zones {
    final set = <String>{'Todas'};
    for (final s in _stalls) {
      final z = s['zone']?.toString().trim();
      if (z != null && z.isNotEmpty) set.add(z);
    }
    return set.toList();
  }

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final filtered = _selectedZone == 'Todas'
        ? _stalls
        : _stalls
            .where((s) => (s['zone']?.toString().trim() ?? '') == _selectedZone)
            .toList();

    return Scaffold(
      backgroundColor: p.bgCanvas,
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Padding(
              padding: EdgeInsets.fromLTRB(20, 8, 20, 0),
              child: PuestitoTopBar(),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Cómo llegar', style: PuestitoText.largeTitle(context)),
                  const SizedBox(height: 4),
                  Text(widget.market.name, style: PuestitoText.callout(context)),
                ],
              ),
            ),
            const SizedBox(height: 14),
            Expanded(
              child: _loading
                  ? const Center(child: CircularProgressIndicator())
                  : _error != null
                      ? PuestitoStateView(
                          stickerAsset: AppAssets.canelitoUbicacion,
                          title: 'No pudimos cargar el mapa',
                          subtitle: _error!,
                          primaryActionLabel: 'Reintentar',
                          onPrimaryAction: _load,
                        )
                      : ListView(
                          padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
                          children: [
                            PuestitoCard(
                              radius: PuestitoRadii.card,
                              padding: const EdgeInsets.all(16),
                              child: Row(
                                children: [
                                  Image.asset(
                                    AppAssets.canelitoUbicacion,
                                    width: 68,
                                    height: 68,
                                    fit: BoxFit.contain,
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          widget.market.address ??
                                              'Ubicación del mercado',
                                          style: PuestitoText.headline(context),
                                        ),
                                        const SizedBox(height: 4),
                                        Text(
                                          '${_stalls.length} puestos activos en croquis',
                                          style: PuestitoText.footnote(context),
                                        ),
                                        const SizedBox(height: 10),
                                        SizedBox(
                                          height: 38,
                                          child: ElevatedButton.icon(
                                            onPressed: _openMaps,
                                            style: ElevatedButton.styleFrom(
                                              backgroundColor: p.brandTerracota,
                                              foregroundColor: p.onBrand,
                                              elevation: 0,
                                              shape: const StadiumBorder(),
                                            ),
                                            icon: const Icon(
                                                Icons.directions_rounded,
                                                size: 18),
                                            label: const Text('Abrir en mapa'),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            if (_zones.length > 1) ...[
                              const SizedBox(height: 14),
                              SizedBox(
                                height: 38,
                                child: ListView.separated(
                                  scrollDirection: Axis.horizontal,
                                  itemCount: _zones.length,
                                  separatorBuilder: (_, _) =>
                                      const SizedBox(width: 8),
                                  itemBuilder: (_, i) => PuestitoChip(
                                    label: _zones[i],
                                    selected: _selectedZone == _zones[i],
                                    onTap: () => setState(
                                        () => _selectedZone = _zones[i]),
                                  ),
                                ),
                              ),
                            ],
                            const SizedBox(height: 16),
                            const PuestitoSectionHeader(
                              title: 'Croquis de puestos',
                            ),
                            const SizedBox(height: 10),
                            PuestitoCard(
                              padding: EdgeInsets.zero,
                              child: Column(
                                children: [
                                  for (int i = 0; i < filtered.length; i++) ...[
                                    if (i > 0)
                                      Divider(height: 1, color: p.separator),
                                    ListTile(
                                      leading: CircleAvatar(
                                        backgroundColor: p.fillTerracotaTint,
                                        child: Text(
                                          filtered[i]['number']?.toString() ??
                                              'P',
                                          style: PuestitoText.footnoteSemibold(
                                            context,
                                            color: p.brandTerracota,
                                          ),
                                        ),
                                      ),
                                      title: Text(
                                        filtered[i]['name']?.toString() ??
                                            'Puesto',
                                        style: PuestitoText.headline(context),
                                      ),
                                      subtitle: Text(
                                        [
                                          if (filtered[i]['zone'] != null)
                                            'Pasillo ${filtered[i]['zone']}',
                                          if (filtered[i]['categoryName'] !=
                                              null)
                                            filtered[i]['categoryName'],
                                        ].join(' · '),
                                        style: PuestitoText.footnote(context),
                                      ),
                                      trailing: Icon(
                                        Icons.chevron_right_rounded,
                                        color: p.labelTertiary,
                                      ),
                                      onTap: () {
                                        final s = filtered[i];
                                        Navigator.of(context).push(
                                          MaterialPageRoute(
                                            builder: (_) => StallDetailPage(
                                              stall: StorefrontStall(
                                                id: s['id'].toString(),
                                                number:
                                                    s['number']?.toString() ??
                                                        '',
                                                name: s['name']?.toString() ??
                                                    'Puesto',
                                                zone: s['zone']?.toString(),
                                                promotion:
                                                    s['promotion']?.toString(),
                                                rating: toDouble(s['rating']),
                                                reviewCount:
                                                    (s['reviewCount'] as num?)
                                                        ?.toInt(),
                                              ),
                                              marketName: widget.market.name,
                                            ),
                                          ),
                                        );
                                      },
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          ],
                        ),
            ),
          ],
        ),
      ),
    );
  }
}
