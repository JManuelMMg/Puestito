import 'dart:async';
import 'dart:math';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../../../../core/api/puestito_api.dart';
import '../../../../core/theme/app_theme.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';
import '../domain/pos_cart.dart';
import 'codi_payment_page.dart';

/// Punto de Venta: catálogo del puesto, carrito y cobro.
///
/// Reglas financieras (espejo del backend):
/// - CASH → venta PAID inmediata.
/// - CODI/MIXED → venta PENDING_PAYMENT; el QR se genera después y la
///   confirmación llega solo por webhook PEY (nunca por el QR en sí).
/// - Cada intento de cobro lleva `idempotencyKey` para evitar duplicados.
class PosPage extends StatefulWidget {
  const PosPage({super.key});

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
      // Offline: intentar con el último dashboard cacheado.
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
      if (mounted) setState(() => _products = products.where((p) => p.status == 'ACTIVE').toList());
    } catch (e) {
      // Offline: usar el catálogo cacheado del puesto (solo sin búsqueda).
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
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Error cargando productos: $e')));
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

  // ── Carrito ──────────────────────────────────────────────────────

  void _addToCart(ProductItem p) {
    if (!p.inStock) return;
    final added = _cart.add(p);
    setState(() {});
    if (!added) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Solo hay ${p.available.toStringAsFixed(0)} disponibles')),
      );
    }
  }

  int get _cartCount => _cart.count;

  int get _cartTotalCents => _cart.subtotalCents;

  void _changeQty(String productId, double delta) {
    if (delta > 0) {
      _cart.increment(productId, delta);
    } else {
      _cart.decrement(productId, -delta);
    }
    setState(() {});
  }

  Future<void> _reviewCart() async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => DraggableScrollableSheet(
          expand: false,
          initialChildSize: 0.5,
          builder: (_, controller) => Column(
            children: [
              const Padding(
                padding: EdgeInsets.all(16),
                child: Text('Tu venta', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
              ),
              Expanded(
                child: ListView(
                  controller: controller,
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  children: _cart.items.values.map((l) {
                    final lineTotal = toCents(l.product.effectivePrice) * l.quantity / 100;
                    return ListTile(
                      dense: true,
                      title: Text(l.product.name, maxLines: 1, overflow: TextOverflow.ellipsis),
                      subtitle: Text('\$${lineTotal.toStringAsFixed(2)}'),
                      trailing: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          IconButton(
                            icon: const Icon(Icons.remove_circle_outline, size: 22),
                            onPressed: () {
                              _changeQty(l.product.id, -1);
                              setSheet(() {});
                              setState(() {});
                            },
                          ),
                          Text(l.quantity.round().toString()),
                          IconButton(
                            icon: const Icon(Icons.add_circle_outline, size: 22, color: AppColors.primary500),
                            onPressed: () {
                              _changeQty(l.product.id, 1);
                              setSheet(() {});
                              setState(() {});
                            },
                          ),
                        ],
                      ),
                    );
                  }).toList(),
                ),
              ),
              SafeArea(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: FilledButton(
                    onPressed: () => Navigator.of(ctx).pop(),
                    child: const Text('Continuar al cobro'),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _checkout() async {
    if (_cart.isEmpty || _stallId == null) return;
    if (_offline) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Sin conexión: las ventas requieren internet')),
      );
      return;
    }
    await _reviewCart();
    if (_cart.isEmpty || !mounted) return;
    final result = await showModalBottomSheet<_CheckoutResult>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _CheckoutSheet(
        totalCents: _cartTotalCents,
        onConfirm: (method, cash, codi, discount, notes) async {
          // Generar idempotency key por intento de cobro
          final idemKey =
              'pos-${_stallId}-${DateTime.now().microsecondsSinceEpoch}-${Random().nextInt(99999)}';
          final items = _cart.toSaleItems();
          final sale = await _repo.createSale(
            stallId: _stallId!,
            items: items,
            paymentMethod: method,
            discountTotal: discount,
            cashAmount: cash,
            codiAmount: codi,
            notes: notes,
            idempotencyKey: idemKey,
          );
          return sale;
        },
      ),
    );

    if (result == null || !mounted) return;

    if (result.method == 'CASH') {
      _cart.clear();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Venta ${result.sale['number']} registrada')),
      );
      setState(() {});
    } else {
      // CoDi / MIXED: la venta quedó PENDING_PAYMENT. Generar QR y mostrar.
      final saleId = result.sale['saleId']?.toString() ?? '';
      final total = toDouble(result.sale['total']);
      try {
        final qr = await _repo.createCodiQr(
          stallId: _stallId!,
          saleId: saleId,
          amount: total,
          concept: 'PUESTO · VENTA ${result.sale['number']}',
        );
        if (!mounted) return;
        final paid = await Navigator.of(context).push<bool>(
          MaterialPageRoute(
            builder: (_) => CodiPaymentPage(
              saleId: saleId,
              saleNumber: result.sale['number']?.toString() ?? '',
              amount: total,
              qrString: qr.qrString,
              repository: _repo,
            ),
          ),
        );
        if (paid == true && mounted) {
          _cart.clear();
          setState(() {});
        }
      } catch (e) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('No se pudo generar el QR: $e')),
          );
        }
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Vender'),
        actions: [
          if (_stalls.length > 1)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: Center(
                child: DropdownButtonHideUnderline(
                  child: DropdownButton<String>(
                    value: _stallId,
                    items: _stalls
                        .map((s) => DropdownMenuItem(value: s.id, child: Text(s.label)))
                        .toList(),
                    onChanged: (v) async {
                      if (v == null) return;
                      await PuestitoApi.selectStall(v);
                      setState(() => _stallId = v);
                      _loadProducts();
                    },
                  ),
                ),
              ),
            ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text(_error!))
              : Column(
                  children: [
                  if (_offline)
                    Container(
                      width: double.infinity,
                      color: Colors.orange.withValues(alpha: 0.15),
                      padding: const EdgeInsets.symmetric(vertical: 6),
                      child: const Text(
                        'Sin conexión — catálogo de la última sincronización. No se puede cobrar.',
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 12, color: Colors.orange),
                      ),
                    ),
                  Padding(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                      child: TextField(
                        controller: _searchController,
                        onChanged: _onSearchChanged,
                        decoration: InputDecoration(
                          hintText: 'Buscar producto…',
                          prefixIcon: const Icon(Icons.search),
                          suffixIcon: _searching
                              ? const Padding(
                                  padding: EdgeInsets.all(12),
                                  child: SizedBox(
                                    width: 16,
                                    height: 16,
                                    child: CircularProgressIndicator(strokeWidth: 2),
                                  ),
                                )
                              : null,
                          filled: true,
                          fillColor: isDark ? AppColors.neutral800 : AppColors.white,
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide.none,
                          ),
                        ),
                      ),
                    ),
                    Expanded(
                      child: _products.isEmpty
                          ? const Center(child: Text('Sin productos en este puesto'))
                          : GridView.builder(
                              padding: const EdgeInsets.fromLTRB(16, 0, 16, 90),
                              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                                crossAxisCount: 2,
                                childAspectRatio: 0.78,
                                crossAxisSpacing: 12,
                                mainAxisSpacing: 12,
                              ),
                              itemCount: _products.length,
                              itemBuilder: (_, i) => _ProductCard(
                                product: _products[i],
                                inCart: _cart[_products[i].id]?.quantity ?? 0,
                                onTap: () => _addToCart(_products[i]),
                              ),
                            ),
                    ),
                  ],
                ),
      bottomNavigationBar: !_cart.isEmpty
          ? SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                child: FilledButton.icon(
                  onPressed: _checkout,
                  icon: const Icon(Icons.shopping_cart_checkout),
                  label: Text(
                    'Cobrar \$${(_cartTotalCents / 100).toStringAsFixed(2)} · $_cartCount productos',
                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                  ),
                  style: FilledButton.styleFrom(
                    backgroundColor: AppColors.primary500,
                    padding: const EdgeInsets.symmetric(vertical: 16),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                ),
              ),
            )
          : null,
    );
  }
}

class _ProductCard extends StatelessWidget {
  final ProductItem product;
  final double inCart;
  final VoidCallback onTap;

  const _ProductCard({required this.product, required this.inCart, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final hasPromo = product.promoPrice != null && product.promoPrice! < product.price;

    return Card(
      color: isDark ? AppColors.neutral800 : AppColors.white,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: product.inStock ? onTap : null,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Stack(
                fit: StackFit.expand,
                children: [
                  if (product.imageUrl != null && product.imageUrl!.isNotEmpty)
                    CachedNetworkImage(
                      imageUrl: product.imageUrl!,
                      fit: BoxFit.cover,
                      errorWidget: (_, _, _) => _placeholder(),
                    )
                  else
                    _placeholder(),
                  if (inCart > 0)
                    Positioned(
                      top: 8,
                      right: 8,
                      child: CircleAvatar(
                        radius: 12,
                        backgroundColor: AppColors.primary500,
                        child: Text(
                          inCart.round().toString(),
                          style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700),
                        ),
                      ),
                    ),
                  if (!product.inStock)
                    Positioned.fill(
                      child: ColoredBox(
                        color: Colors.black45,
                        child: const Center(
                          child: Text('AGOTADO', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
                        ),
                      ),
                    ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    product.name,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
                  ),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      Text(
                        '\$${product.effectivePrice.toStringAsFixed(2)}',
                        style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15, color: AppColors.primary600),
                      ),
                      if (hasPromo) ...[
                        const SizedBox(width: 6),
                        Text(
                          '\$${product.price.toStringAsFixed(2)}',
                          style: TextStyle(
                            fontSize: 11,
                            decoration: TextDecoration.lineThrough,
                            color: isDark ? AppColors.neutral400 : AppColors.neutral500,
                          ),
                        ),
                      ],
                    ],
                  ),
                  if (product.trackStock)
                    Text(
                      'Exist. ${product.available.toStringAsFixed(0)} ${_unitLabel(product.unit)}',
                      style: TextStyle(fontSize: 11, color: isDark ? AppColors.neutral400 : AppColors.neutral500),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _placeholder() => Container(
        color: AppColors.primary500.withValues(alpha: 0.08),
        child: const Center(child: Icon(Icons.inventory_2_outlined, size: 40, color: AppColors.primary500)),
      );
}

String _unitLabel(String unit) => switch (unit) {
      'KILOGRAM' => 'kg',
      'GRAM' => 'g',
      'LITER' => 'L',
      'PACKAGE' => 'paq',
      'BOX' => 'caja',
      'DOZEN' => 'doc',
      _ => 'pzas',
    };

class _CheckoutResult {
  final String method;
  final Map<String, dynamic> sale;
  _CheckoutResult(this.method, this.sale);
}

class _CheckoutSheet extends StatefulWidget {
  final int totalCents;
  final Future<Map<String, dynamic>> Function(
    String method,
    double? cash,
    double? codi,
    double? discount,
    String? notes,
  ) onConfirm;

  const _CheckoutSheet({required this.totalCents, required this.onConfirm});

  @override
  State<_CheckoutSheet> createState() => _CheckoutSheetState();
}

class _CheckoutSheetState extends State<_CheckoutSheet> {
  String _method = 'CASH'; // CASH | CODI | MIXED
  final _cashController = TextEditingController();
  final _discountController = TextEditingController(text: '0');
  final _notesController = TextEditingController();
  bool _busy = false;

  double get _total => widget.totalCents / 100;
  double get _discount => double.tryParse(_discountController.text) ?? 0;
  double get _net => (_total - _discount).clamp(0, double.infinity);

  @override
  void dispose() {
    _cashController.dispose();
    _discountController.dispose();
    _notesController.dispose();
    super.dispose();
  }

  Future<void> _confirm() async {
    setState(() => _busy = true);
    try {
      double? cash;
      double? codi;
      if (_method == 'CASH') {
        cash = _net;
      } else if (_method == 'CODI') {
        codi = _net;
      } else {
        cash = double.tryParse(_cashController.text) ?? 0;
        codi = (_net - cash).clamp(0, double.infinity);
        if (codi <= 0) {
          setState(() => _busy = false);
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('En MIXTO el efectivo debe ser menor al total')),
          );
          return;
        }
      }
      final sale = await widget.onConfirm(
        _method,
        cash,
        codi,
        _discount > 0 ? _discount : null,
        _notesController.text,
      );
      if (mounted) Navigator.of(context).pop(_CheckoutResult(_method, sale));
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Padding(
      padding: EdgeInsets.only(
        left: 20,
        right: 20,
        top: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Cobrar', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 8),
          _totalRow('Subtotal', _total),
          const SizedBox(height: 8),
          TextField(
            controller: _discountController,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: const InputDecoration(
              labelText: 'Descuento (\$)',
              border: OutlineInputBorder(),
              isDense: true,
            ),
            onChanged: (_) => setState(() {}),
          ),
          const SizedBox(height: 8),
          _totalRow('Total', _net, bold: true),
          const SizedBox(height: 16),
          SegmentedButton<String>(
            segments: const [
              ButtonSegment(value: 'CASH', label: Text('Efectivo'), icon: Icon(Icons.payments_outlined)),
              ButtonSegment(value: 'CODI', label: Text('CoDi'), icon: Icon(Icons.qr_code_2)),
              ButtonSegment(value: 'MIXED', label: Text('Mixto'), icon: Icon(Icons.call_split)),
            ],
            selected: {_method},
            onSelectionChanged: (s) => setState(() => _method = s.first),
          ),
          if (_method == 'MIXED') ...[
            const SizedBox(height: 12),
            TextField(
              controller: _cashController,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: InputDecoration(
                labelText: 'Efectivo (\$) — el resto es CoDi',
                border: const OutlineInputBorder(),
                isDense: true,
                suffixText: 'CoDi: \$${(_net - (double.tryParse(_cashController.text) ?? 0)).clamp(0, double.infinity).toStringAsFixed(2)}',
              ),
              onChanged: (_) => setState(() {}),
            ),
          ],
          const SizedBox(height: 12),
          TextField(
            controller: _notesController,
            decoration: const InputDecoration(
              labelText: 'Nota (opcional)',
              border: OutlineInputBorder(),
              isDense: true,
            ),
            maxLines: 1,
          ),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _busy ? null : _confirm,
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.primary500,
              padding: const EdgeInsets.symmetric(vertical: 14),
            ),
            child: _busy
                ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                : Text(
                    _method == 'CASH' ? 'Cobrar en efectivo' : 'Generar QR CoDi',
                    style: const TextStyle(fontSize: 16),
                  ),
          ),
          const SizedBox(height: 8),
          Text(
            'Las ventas CoDi se confirman cuando el banco reporta el pago.',
            style: TextStyle(fontSize: 11, color: isDark ? AppColors.neutral400 : AppColors.neutral500),
            textAlign: TextAlign.center,
          ),
        ],
      ),
    );
  }

  Widget _totalRow(String label, double value, {bool bold = false}) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(label, style: TextStyle(fontWeight: bold ? FontWeight.w700 : FontWeight.w400, fontSize: bold ? 18 : 14)),
        Text(
          '\$${value.toStringAsFixed(2)}',
          style: TextStyle(fontWeight: bold ? FontWeight.w700 : FontWeight.w500, fontSize: bold ? 18 : 14),
        ),
      ],
    );
  }
}
