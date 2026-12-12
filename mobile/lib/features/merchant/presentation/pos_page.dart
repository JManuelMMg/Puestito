import 'dart:async';
import 'dart:math';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../../../../core/api/puestito_api.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';
import '../domain/pos_cart.dart';
import 'codi_payment_page.dart';
import 'pos_flows.dart';

/// Punto de Venta — Figma `Puestito · Punto de venta` (node 66:148).
///
/// Reglas financieras (espejo del backend):
/// - CASH → venta PAID inmediata.
/// - CODI/MIXED → venta PENDING_PAYMENT; el QR se genera después y la
///   confirmación llega solo por webhook PEY (nunca por el QR en sí).
/// - Cada intento de cobro lleva `idempotencyKey` para evitar duplicados.
class PosPage extends StatefulWidget {
  final bool embedded;
  final VoidCallback? onSaleCompleted;

  const PosPage({
    super.key,
    this.embedded = false,
    this.onSaleCompleted,
  });

  @override
  State<PosPage> createState() => _PosPageState();
}

class _PosPageState extends State<PosPage> {
  final _repo = MerchantRepository();
  final _searchController = TextEditingController();
  final _cart = PosCart();

  List<ProductItem> _products = [];
  List<StallInfo> _stalls = [];
  String? _stallId;
  String? _error;
  bool _loading = true;
  bool _searching = false;
  bool _offline = false;
  String _selectedCategory = 'Todos';
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    _init();
  }

  @override
  void dispose() {
    _searchController.dispose();
    _debounce?.cancel();
    super.dispose();
  }

  Future<void> _init() async {
    try {
      final dash = await _repo.dashboard();
      _stalls = dash.stalls;
      var selected = await PuestitoApi.selectedStallId();
      if (selected == null || !_stalls.any((s) => s.id == selected)) {
        selected = _stalls.isNotEmpty ? _stalls.first.id : null;
        if (selected != null) await PuestitoApi.selectStall(selected);
      }
      _stallId = selected;
      await _loadProducts();
    } catch (e) {
      final cached = await _repo.cachedDashboard();
      if (cached != null && cached.stalls.isNotEmpty) {
        _stalls = cached.stalls;
        var selected = await PuestitoApi.selectedStallId();
        if (selected == null || !_stalls.any((s) => s.id == selected)) {
          selected = _stalls.first.id;
        }
        _stallId = selected;
        _offline = true;
        await _loadProducts();
      } else {
        _error = e.toString();
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loadProducts({String? q}) async {
    if (_stallId == null) return;
    setState(() => _searching = true);
    try {
      final products = await _repo.products(stallId: _stallId, q: q);
      if (mounted) {
        setState(() => _products =
            products.where((p) => p.status == 'ACTIVE').toList());
      }
    } catch (e) {
      if (q == null || q.isEmpty) {
        final cached = await _repo.cachedProducts(_stallId!);
        if (cached != null && mounted) {
          setState(() {
            _products = cached.where((p) => p.status == 'ACTIVE').toList();
            _offline = true;
          });
          return;
        }
      }
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error cargando productos: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _searching = false);
    }
  }

  void _onSearchChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      _loadProducts(q: value.trim().isEmpty ? null : value.trim());
    });
  }

  void _addToCart(ProductItem prod) {
    if (!prod.inStock) return;
    final added = _cart.add(prod);
    setState(() {});
    if (!added) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
              'Solo hay ${prod.available.toStringAsFixed(0)} disponibles'),
        ),
      );
    }
  }

  Future<Map<String, dynamic>> _createSale({
    required String method,
    required double cashAmount,
    required double codiAmount,
    required double discountTotal,
    String? notes,
  }) async {
    final idemKey =
        'pos-$_stallId-${DateTime.now().microsecondsSinceEpoch}-${Random().nextInt(99999)}';
    return _repo.createSale(
      stallId: _stallId!,
      items: _cart.toSaleItems(),
      paymentMethod: method,
      discountTotal: discountTotal,
      cashAmount: cashAmount,
      codiAmount: codiAmount,
      notes: notes,
      idempotencyKey: idemKey,
    );
  }

  Future<void> _handleCodiFlow(Map<String, dynamic> sale) async {
    final saleId = sale['saleId']?.toString() ?? '';
    final saleNumber = sale['number']?.toString() ?? '';
    final total = toDouble(sale['total']);
    final qr = await _repo.createCodiQr(
      stallId: _stallId!,
      saleId: saleId,
      amount: total,
      concept: 'PUESTO · VENTA $saleNumber',
    );
    if (!mounted) return;
    await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => CodiPaymentPage(
          saleId: saleId,
          saleNumber: saleNumber,
          amount: total,
          qrString: qr.qrString,
          repository: _repo,
        ),
      ),
    );
  }

  Future<void> _openReview() async {
    if (_cart.isEmpty || _stallId == null) return;
    if (_offline) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
            content: Text('Sin conexión: las ventas requieren internet')),
      );
      return;
    }
    final completed = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => PosCartReviewPage(
          cart: _cart,
          onCreateSale: _createSale,
          onCodiFlow: _handleCodiFlow,
          onCartChanged: () => setState(() {}),
        ),
      ),
    );
    if (completed == true && mounted) {
      _cart.clear();
      setState(() {});
      widget.onSaleCompleted?.call();
      _loadProducts();
    }
  }

  List<String> get _categories {
    final set = <String>{'Todos'};
    for (final prod in _products) {
      final cat = prod.categoryName?.trim();
      if (cat != null && cat.isNotEmpty) set.add(cat);
    }
    return set.toList();
  }

  List<ProductItem> get _filteredProducts {
    if (_selectedCategory == 'Todos') return _products;
    return _products
        .where((p) => (p.categoryName ?? '').trim() == _selectedCategory)
        .toList();
  }

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final total = _cart.subtotalCents / 100.0;
    final items = _filteredProducts;

    return Scaffold(
      backgroundColor: p.bgCanvas,
      body: SafeArea(
        bottom: !widget.embedded,
        child: Stack(
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
                  child: PuestitoTopBar(
                    showWordmark: widget.embedded,
                    trailing: [
                      if (_stalls.length > 1)
                        PopupMenuButton<String>(
                          onSelected: (id) async {
                            await PuestitoApi.selectStall(id);
                            setState(() {
                              _stallId = id;
                              _cart.clear();
                            });
                            await _loadProducts();
                          },
                          itemBuilder: (_) => _stalls
                              .map((s) => PopupMenuItem(
                                    value: s.id,
                                    child: Text(s.name),
                                  ))
                              .toList(),
                          child: PuestitoIconWell(
                            icon: Icons.storefront_outlined,
                            tooltip: 'Cambiar puesto',
                          ),
                        ),
                      PuestitoIconWell(
                        icon: Icons.qr_code_scanner_rounded,
                        tooltip: 'Escanear código',
                        onTap: () {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(
                              content: Text(
                                  'Usa el buscador para ingresar nombre o SKU'),
                            ),
                          );
                        },
                      ),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Nueva venta',
                          style: PuestitoText.largeTitle(context)),
                      const SizedBox(height: 4),
                      Text(
                        'Agrega productos y cobra en segundos.',
                        style: PuestitoText.callout(context),
                      ),
                      const SizedBox(height: 14),
                      PuestitoSearchField(
                        controller: _searchController,
                        hintText: 'Buscar producto o escanear código',
                        onChanged: _onSearchChanged,
                        trailing: _searching
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child:
                                    CircularProgressIndicator(strokeWidth: 2),
                              )
                            : null,
                      ),
                      const SizedBox(height: 12),
                      SizedBox(
                        height: 38,
                        child: ListView.separated(
                          scrollDirection: Axis.horizontal,
                          itemCount: _categories.length,
                          separatorBuilder: (_, _) => const SizedBox(width: 8),
                          itemBuilder: (_, i) {
                            final cat = _categories[i];
                            return PuestitoChip(
                              label: cat,
                              selected: _selectedCategory == cat,
                              onTap: () =>
                                  setState(() => _selectedCategory = cat),
                            );
                          },
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                Expanded(
                  child: _loading
                      ? const Center(child: CircularProgressIndicator())
                      : _error != null
                          ? PuestitoStateView(
                              title: 'No pudimos cargar el catálogo',
                              subtitle: _error!,
                              primaryActionLabel: 'Reintentar',
                              onPrimaryAction: _init,
                            )
                          : items.isEmpty
                              ? PuestitoStateView(
                                  title: 'Sin productos',
                                  subtitle:
                                      'No encontramos productos activos en este filtro.',
                                )
                              : RefreshIndicator(
                                  onRefresh: () => _loadProducts(),
                                  child: ListView(
                                    padding: EdgeInsets.fromLTRB(
                                      20,
                                      0,
                                      20,
                                      _cart.isEmpty
                                          ? (widget.embedded ? 110 : 24)
                                          : (widget.embedded ? 195 : 110),
                                    ),
                                    children: [
                                      PuestitoCard(
                                        padding: EdgeInsets.zero,
                                        child: Column(
                                          children: [
                                            for (int i = 0;
                                                i < items.length;
                                                i++) ...[
                                              if (i > 0)
                                                Divider(
                                                    height: 1,
                                                    color: p.separator),
                                              _PosProductRow(
                                                product: items[i],
                                                qtyInCart:
                                                    _cart[items[i].id]?.quantity ?? 0,
                                                onAdd: () =>
                                                    _addToCart(items[i]),
                                              ),
                                            ],
                                          ],
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                ),
              ],
            ),
            if (!_cart.isEmpty)
              Positioned(
                left: 16,
                right: 16,
                bottom: widget.embedded ? 92 : 16,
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
                        blurRadius: 18,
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
                              'Tu venta · ${_cart.count} ${_cart.count == 1 ? 'producto' : 'productos'}',
                              style: PuestitoText.footnote(context),
                            ),
                            Text(
                              '\$${total.toStringAsFixed(2)}',
                              style: PuestitoText.title2(context),
                            ),
                          ],
                        ),
                      ),
                      ElevatedButton.icon(
                        onPressed: _openReview,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: p.brandTerracota,
                          foregroundColor: p.onBrand,
                          elevation: 0,
                          shape: const StadiumBorder(),
                          padding: const EdgeInsets.symmetric(
                              horizontal: 20, vertical: 12),
                        ),
                        iconAlignment: IconAlignment.end,
                        icon: const Icon(Icons.arrow_forward_rounded, size: 18),
                        label: Text(
                          'Cobrar',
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
}

class _PosProductRow extends StatelessWidget {
  final ProductItem product;
  final double qtyInCart;
  final VoidCallback onAdd;

  const _PosProductRow({
    required this.product,
    required this.qtyInCart,
    required this.onAdd,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final inStock = product.inStock;

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      child: Row(
        children: [
          Container(
            width: 44,
            height: 44,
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
                      size: 20,
                      color: p.brandTerracota,
                    ),
                  )
                : Icon(
                    Icons.local_offer_outlined,
                    size: 20,
                    color: p.brandTerracota,
                  ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  product.name,
                  style: PuestitoText.headline(context),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                const SizedBox(height: 2),
                Text(
                  '\$${product.effectivePrice.toStringAsFixed(0)} / ${product.unit}'
                  '${qtyInCart > 0 ? ' · En venta: ${qtyInCart.round()}' : ''}',
                  style: PuestitoText.subhead(
                    context,
                    color: p.brandTerracotaPressed,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Material(
            color: inStock ? p.brandTerracota : p.fillCrema,
            shape: const CircleBorder(),
            child: InkWell(
              onTap: inStock ? onAdd : null,
              customBorder: const CircleBorder(),
              child: SizedBox(
                width: 36,
                height: 36,
                child: Icon(
                  Icons.add_rounded,
                  size: 20,
                  color: inStock ? p.onBrand : p.labelTertiary,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
