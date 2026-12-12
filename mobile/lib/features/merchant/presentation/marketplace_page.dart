import 'dart:async';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_form_field.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';
import 'market_map_page.dart';
import 'stall_detail_page.dart';

/// Marketplace para compradores — Figma `Puestito · Explorar mercados` (69:273),
/// `Detalle de mercado` (72:3) y `Tu pedido` (71:2).
class MarketplacePage extends StatefulWidget {
  const MarketplacePage({super.key});

  @override
  State<MarketplacePage> createState() => _MarketplacePageState();
}

class _MarketplacePageState extends State<MarketplacePage> {
  final _repo = MerchantRepository();
  final _searchController = TextEditingController();
  Timer? _debounce;

  List<StorefrontMarket> _markets = [];
  StorefrontMarket? _selectedMarket;
  List<StorefrontStall> _stalls = [];
  List<PublicProduct> _products = [];
  final _orderCart = <String, _OrderLine>{};
  String? _orderStallId;
  String? _orderStallLabel;

  bool _loadingMarkets = true;
  bool _loadingProducts = false;
  bool _hasSearched = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadMarkets();
  }

  @override
  void dispose() {
    _searchController.dispose();
    _debounce?.cancel();
    super.dispose();
  }

  Future<void> _loadMarkets() async {
    setState(() {
      _loadingMarkets = true;
      _error = null;
    });
    try {
      final markets = await _repo.storefrontMarkets();
      if (mounted) setState(() => _markets = markets);
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loadingMarkets = false);
    }
  }

  Future<void> _selectMarket(StorefrontMarket market) async {
    setState(() {
      _selectedMarket = market;
      _stalls = [];
      _products = [];
      _hasSearched = false;
      _searchController.clear();
      _orderCart.clear();
      _orderStallId = null;
      _orderStallLabel = null;
    });
    try {
      final stalls = await _repo.marketStalls(market.id);
      if (mounted) setState(() => _stalls = stalls);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  void _onSearchChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(
      const Duration(milliseconds: 400),
      () => _search(value.trim()),
    );
  }

  Future<void> _search(String q) async {
    if (q.length < 2) {
      setState(() {
        _products = [];
        _hasSearched = false;
      });
      return;
    }
    setState(() {
      _loadingProducts = true;
      _hasSearched = true;
    });
    try {
      final products = await _repo.searchProducts(
        q: q,
        marketId: _selectedMarket?.id,
      );
      if (mounted) setState(() => _products = products);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => _loadingProducts = false);
    }
  }

  void _addToOrder(PublicProduct prod) {
    if (_selectedMarket == null) return;
    if (_orderStallId != null && _orderStallId != prod.stallId) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Tu pedido es de otro puesto. Termina o vacía el pedido actual.',
          ),
        ),
      );
      return;
    }
    setState(() {
      _orderStallId = prod.stallId;
      _orderStallLabel = 'Puesto ${prod.stallNumber} · ${prod.stallName}';
      final line = _orderCart[prod.id];
      if (line == null) {
        _orderCart[prod.id] = _OrderLine(product: prod, quantity: 1);
      } else {
        line.quantity += 1;
      }
    });
  }

  void _changeQty(String productId, int delta) {
    setState(() {
      final line = _orderCart[productId];
      if (line == null) return;
      line.quantity += delta;
      if (line.quantity <= 0) _orderCart.remove(productId);
      if (_orderCart.isEmpty) {
        _orderStallId = null;
        _orderStallLabel = null;
      }
    });
  }

  double get _orderTotal => _orderCart.values.fold(
        0,
        (a, l) => a + l.product.price * l.quantity,
      );

  int get _orderCount =>
      _orderCart.values.fold(0, (a, l) => a + l.quantity);

  Future<void> _openOrderReview() async {
    if (_orderCart.isEmpty || _orderStallId == null) return;
    final p = PuestitoPalette.of(context);
    final nameCtrl = TextEditingController();
    final phoneCtrl = TextEditingController();
    final notesCtrl = TextEditingController();

    final confirmed = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: p.bgCanvas,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(
            20,
            16,
            20,
            MediaQuery.of(ctx).viewInsets.bottom + 24,
          ),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Tu pedido', style: PuestitoText.title1(ctx)),
                const SizedBox(height: 4),
                Text(
                  _orderStallLabel ?? '',
                  style: PuestitoText.subhead(ctx),
                ),
                const SizedBox(height: 14),
                PuestitoCard(
                  padding: EdgeInsets.zero,
                  child: Column(
                    children: [
                      for (final l in _orderCart.values)
                        Padding(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 14, vertical: 10),
                          child: Row(
                            children: [
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(l.product.name,
                                        style: PuestitoText.headline(ctx)),
                                    Text(
                                      '${l.quantity} ${l.product.unit} × \$${l.product.price.toStringAsFixed(2)}',
                                      style: PuestitoText.footnote(ctx),
                                    ),
                                  ],
                                ),
                              ),
                              Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  IconButton(
                                    icon: const Icon(Icons.remove_rounded,
                                        size: 18),
                                    onPressed: () {
                                      _changeQty(l.product.id, -1);
                                      setSheet(() {});
                                      if (_orderCart.isEmpty) {
                                        Navigator.pop(ctx, false);
                                      }
                                    },
                                  ),
                                  Text('${l.quantity}',
                                      style:
                                          PuestitoText.subheadSemibold(ctx)),
                                  IconButton(
                                    icon: const Icon(Icons.add_rounded,
                                        size: 18),
                                    onPressed: () {
                                      _changeQty(l.product.id, 1);
                                      setSheet(() {});
                                    },
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                PuestitoFormField(
                  label: 'Tu nombre',
                  hintText: '¿A nombre de quién preparamos?',
                  controller: nameCtrl,
                ),
                const SizedBox(height: 12),
                PuestitoFormField(
                  label: 'Teléfono (opcional)',
                  hintText: '10 dígitos',
                  controller: phoneCtrl,
                  keyboardType: TextInputType.phone,
                ),
                const SizedBox(height: 12),
                PuestitoFormField(
                  label: 'Notas (opcional)',
                  hintText: 'Ej. Maduros para hoy',
                  controller: notesCtrl,
                ),
                const SizedBox(height: 14),
                PuestitoInfoBanner(
                  icon: Icons.storefront_outlined,
                  text:
                      'Recoge en el puesto y paga al recibir tu pedido.',
                ),
                const SizedBox(height: 16),
                PuestitoPrimaryButton(
                  label:
                      'Confirmar pedido · \$${_orderTotal.toStringAsFixed(2)}',
                  onPressed: () => Navigator.pop(ctx, true),
                ),
              ],
            ),
          ),
        ),
      ),
    );
    if (confirmed != true) return;

    try {
      final order = await _repo.createOrder(
        stallId: _orderStallId!,
        items: _orderCart.values
            .map((l) => {'productId': l.product.id, 'quantity': l.quantity})
            .toList(),
        customerName:
            nameCtrl.text.trim().isEmpty ? null : nameCtrl.text.trim(),
        customerPhone:
            phoneCtrl.text.trim().isEmpty ? null : phoneCtrl.text.trim(),
        notes: notesCtrl.text.trim().isEmpty ? null : notesCtrl.text.trim(),
      );
      if (!mounted) return;
      _orderCart.clear();
      _orderStallId = null;
      _orderStallLabel = null;
      setState(() {});
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Pedido ${order['number']} enviado. Paga al recoger en el puesto.',
          ),
        ),
      );
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final market = _selectedMarket;

    return Scaffold(
      backgroundColor: p.bgCanvas,
      body: SafeArea(
        child: Stack(
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
                  child: PuestitoTopBar(
                    onBack: market != null
                        ? () => setState(() {
                              _selectedMarket = null;
                              _stalls = [];
                              _products = [];
                              _hasSearched = false;
                            })
                        : () => Navigator.of(context).maybePop(),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        market?.name ?? 'Explorar',
                        style: PuestitoText.largeTitle(context),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        market != null
                            ? '${market.address ?? 'Mercado local'} · ${_stalls.length} puestos'
                            : 'Descubre mercados y puestos cercanos.',
                        style: PuestitoText.callout(context),
                      ),
                      if (market != null) ...[
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            PuestitoChip(
                              label: 'Mapa y cómo llegar',
                              icon: Icons.map_outlined,
                              onTap: () => Navigator.of(context).push(
                                MaterialPageRoute(
                                  builder: (_) => MarketMapPage(market: market),
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        PuestitoSearchField(
                          controller: _searchController,
                          hintText: 'Buscar productos en ${market.name}',
                          onChanged: _onSearchChanged,
                        ),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                Expanded(
                  child: market == null
                      ? _buildMarketsList(context, p)
                      : _buildMarketDetail(context, p),
                ),
              ],
            ),
            if (_orderCart.isNotEmpty)
              Positioned(
                left: 20,
                right: 20,
                bottom: 16,
                child: Container(
                  padding: const EdgeInsets.symmetric(
                      horizontal: 18, vertical: 14),
                  decoration: BoxDecoration(
                    color: p.bgSurface,
                    borderRadius: BorderRadius.circular(24),
                    border: Border.all(color: p.separator),
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withValues(alpha: 0.10),
                        blurRadius: 16,
                        offset: const Offset(0, 6),
                      ),
                    ],
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              'Tu pedido · $_orderCount',
                              style: PuestitoText.footnote(context),
                            ),
                            Text(
                              '\$${_orderTotal.toStringAsFixed(2)}',
                              style: PuestitoText.title2(context),
                            ),
                          ],
                        ),
                      ),
                      ElevatedButton(
                        onPressed: _openOrderReview,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: p.brandTerracota,
                          foregroundColor: p.onBrand,
                          elevation: 0,
                          shape: const StadiumBorder(),
                          padding: const EdgeInsets.symmetric(
                              horizontal: 20, vertical: 12),
                        ),
                        child: Text(
                          'Ver pedido',
                          style: PuestitoText.headline(context,
                              color: p.onBrand),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildMarketsList(BuildContext context, PuestitoPalette p) {
    if (_loadingMarkets) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_error != null) {
      return PuestitoStateView(
        title: 'No pudimos cargar los mercados',
        subtitle: _error!,
        primaryActionLabel: 'Reintentar',
        onPrimaryAction: _loadMarkets,
      );
    }
    if (_markets.isEmpty) {
      return const PuestitoStateView(
        title: 'Sin mercados disponibles',
        subtitle: 'Aún no hay mercados públicos registrados.',
      );
    }
    return RefreshIndicator(
      onRefresh: _loadMarkets,
      child: ListView.separated(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
        itemCount: _markets.length,
        separatorBuilder: (_, _) => const SizedBox(height: 14),
        itemBuilder: (_, i) {
          final m = _markets[i];
          return PuestitoCard(
            radius: PuestitoRadii.card,
            padding: EdgeInsets.zero,
            onTap: () => _selectMarket(m),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  height: 118,
                  width: double.infinity,
                  color: p.fillCrema,
                  padding: const EdgeInsets.all(14),
                  child: Stack(
                    children: [
                      Align(
                        alignment: Alignment.topLeft,
                        child: PuestitoBadge.oliva(context, 'Abierto ahora'),
                      ),
                      Center(
                        child: Icon(
                          Icons.store_mall_directory_rounded,
                          size: 48,
                          color: p.brandTerracota,
                        ),
                      ),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(m.name, style: PuestitoText.title3(context)),
                            const SizedBox(height: 4),
                            if (m.address != null)
                              Row(
                                children: [
                                  Icon(Icons.location_on_outlined,
                                      size: 14, color: p.labelSecondary),
                                  const SizedBox(width: 4),
                                  Expanded(
                                    child: Text(
                                      m.address!,
                                      style: PuestitoText.footnote(context),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                ],
                              ),
                            const SizedBox(height: 4),
                            Text(
                              '${m.activeStalls} puestos',
                              style: PuestitoText.footnoteSemibold(
                                context,
                                color: p.textOliva,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 12),
                      Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 16, vertical: 10),
                        decoration: BoxDecoration(
                          color: p.fillTerracotaTint,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          'Explorar',
                          style: PuestitoText.subheadSemibold(
                            context,
                            color: p.brandTerracota,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  Widget _buildMarketDetail(BuildContext context, PuestitoPalette p) {
    if (_loadingProducts) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_hasSearched) {
      if (_products.isEmpty) {
        return const PuestitoStateView(
          title: 'Sin resultados',
          subtitle: 'Intenta buscar otro producto o puesto.',
        );
      }
      return ListView(
        padding: EdgeInsets.fromLTRB(
            20, 0, 20, _orderCart.isEmpty ? 24 : 100),
        children: [
          PuestitoCard(
            padding: EdgeInsets.zero,
            child: Column(
              children: [
                for (int i = 0; i < _products.length; i++) ...[
                  if (i > 0) Divider(height: 1, color: p.separator),
                  _PublicProductRow(
                    product: _products[i],
                    onAdd: () => _addToOrder(_products[i]),
                  ),
                ],
              ],
            ),
          ),
        ],
      );
    }

    if (_stalls.isEmpty) {
      return const Center(child: CircularProgressIndicator());
    }
    return ListView(
      padding: EdgeInsets.fromLTRB(
          20, 0, 20, _orderCart.isEmpty ? 24 : 100),
      children: [
        const PuestitoSectionHeader(title: 'Puestos del mercado'),
        const SizedBox(height: 10),
        PuestitoCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              for (int i = 0; i < _stalls.length; i++) ...[
                if (i > 0) Divider(height: 1, color: p.separator),
                InkWell(
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => StallDetailPage(
                        stall: _stalls[i],
                        marketName: _selectedMarket?.name ?? 'Mercado',
                      ),
                    ),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                        horizontal: 14, vertical: 12),
                    child: Row(
                      children: [
                        CircleAvatar(
                          radius: 22,
                          backgroundColor: p.fillTerracotaTint,
                          child: Text(
                            _stalls[i].name.isNotEmpty
                                ? _stalls[i].name[0].toUpperCase()
                                : 'P',
                            style: PuestitoText.headline(
                              context,
                              color: p.brandTerracota,
                            ),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                _stalls[i].name,
                                style: PuestitoText.headline(context),
                              ),
                              Text(
                                'Local ${_stalls[i].number}${_stalls[i].zone != null ? ' · ${_stalls[i].zone}' : ''}',
                                style: PuestitoText.footnote(context),
                              ),
                            ],
                          ),
                        ),
                        if (_stalls[i].rating != null)
                          Text(
                            '★ ${_stalls[i].rating!.toStringAsFixed(1)}',
                            style: PuestitoText.footnoteSemibold(context),
                          ),
                        const SizedBox(width: 4),
                        Icon(Icons.chevron_right_rounded,
                            color: p.labelTertiary),
                      ],
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }
}

class _PublicProductRow extends StatelessWidget {
  final PublicProduct product;
  final VoidCallback onAdd;

  const _PublicProductRow({required this.product, required this.onAdd});

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      child: Row(
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(
              color: p.fillCrema,
              borderRadius: BorderRadius.circular(12),
            ),
            clipBehavior: Clip.antiAlias,
            child: product.imageUrl != null && product.imageUrl!.isNotEmpty
                ? CachedNetworkImage(
                    imageUrl: product.imageUrl!,
                    fit: BoxFit.cover,
                    errorWidget: (_, _, _) => Icon(
                      Icons.local_offer_outlined,
                      color: p.brandTerracota,
                    ),
                  )
                : Icon(Icons.local_offer_outlined, color: p.brandTerracota),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(product.name, style: PuestitoText.headline(context)),
                Text(
                  '${product.stallName} · \$${product.price.toStringAsFixed(0)} / ${product.unit}',
                  style: PuestitoText.footnote(context),
                ),
              ],
            ),
          ),
          Material(
            color: p.brandTerracota,
            shape: const CircleBorder(),
            child: InkWell(
              onTap: onAdd,
              customBorder: const CircleBorder(),
              child: SizedBox(
                width: 36,
                height: 36,
                child: Icon(Icons.add_rounded, size: 20, color: p.onBrand),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _OrderLine {
  final PublicProduct product;
  int quantity;
  _OrderLine({required this.product, required this.quantity});
}
