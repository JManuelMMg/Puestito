import 'package:flutter/material.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../../data/merchant_repository.dart';
import '../analytics_page.dart';
import 'markets_page.dart';

/// Resumen de administración (RBAC) — Figma `73:3`, `77:1128`, `77:1219`, `77:1308`.
class AdminHubPage extends StatefulWidget {
  const AdminHubPage({super.key});

  @override
  State<AdminHubPage> createState() => _AdminHubPageState();
}

class _AdminHubPageState extends State<AdminHubPage> {
  final _repo = MerchantRepository();
  bool _loading = true;
  List<Map<String, dynamic>> _orgs = [];
  List<Map<String, dynamic>> _markets = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final results = await Future.wait([
        _repo.organizations().catchError((_) => <Map<String, dynamic>>[]),
        _repo.markets().catchError((_) => <Map<String, dynamic>>[]),
      ]);
      if (!mounted) return;
      setState(() {
        _orgs = results[0];
        _markets = results[1];
        _loading = false;
      });
    } catch (_) {
      if (mounted) setState(() => _loading = false);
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
              Text('Administración', style: PuestitoText.largeTitle(context)),
              const SizedBox(height: 4),
              Text(
                'Gestión de organizaciones, mercados y puestos.',
                style: PuestitoText.callout(context),
              ),
              const SizedBox(height: 16),
              Expanded(
                child: _loading
                    ? const Center(child: CircularProgressIndicator())
                    : RefreshIndicator(
                        onRefresh: _load,
                        child: ListView(
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: PuestitoCard(
                                    padding: const EdgeInsets.all(16),
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text('Mercados',
                                            style:
                                                PuestitoText.footnote(context)),
                                        const SizedBox(height: 4),
                                        Text('${_markets.length}',
                                            style: PuestitoText.title1(context)),
                                      ],
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: PuestitoCard(
                                    padding: const EdgeInsets.all(16),
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text('Organizaciones',
                                            style:
                                                PuestitoText.footnote(context)),
                                        const SizedBox(height: 4),
                                        Text('${_orgs.length}',
                                            style: PuestitoText.title1(context)),
                                      ],
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 18),
                            PuestitoCard(
                              padding: EdgeInsets.zero,
                              child: Column(
                                children: [
                                  ListTile(
                                    leading: Icon(
                                      Icons.store_mall_directory_outlined,
                                      color: p.brandTerracota,
                                    ),
                                    title: Text('Mercados y puestos',
                                        style: PuestitoText.headline(context)),
                                    subtitle: Text(
                                      'Crear, editar y asignar puestos',
                                      style: PuestitoText.footnote(context),
                                    ),
                                    trailing: Icon(Icons.chevron_right_rounded,
                                        color: p.labelTertiary),
                                    onTap: () => Navigator.of(context).push(
                                      MaterialPageRoute(
                                          builder: (_) => const MarketsPage()),
                                    ),
                                  ),
                                  Divider(height: 1, color: p.separator),
                                  ListTile(
                                    leading: Icon(
                                      Icons.analytics_outlined,
                                      color: p.brandTerracota,
                                    ),
                                    title: Text('Reportes y analítica',
                                        style: PuestitoText.headline(context)),
                                    subtitle: Text(
                                      'Indicadores globales de operación',
                                      style: PuestitoText.footnote(context),
                                    ),
                                    trailing: Icon(Icons.chevron_right_rounded,
                                        color: p.labelTertiary),
                                    onTap: () => Navigator.of(context).push(
                                      MaterialPageRoute(
                                          builder: (_) =>
                                              const AnalyticsPage()),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
