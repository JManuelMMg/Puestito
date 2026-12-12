import 'package:flutter/material.dart';
import '../../../../core/constants/asset_constants.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_form_field.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../data/merchant_models.dart';
import '../domain/pos_cart.dart';

typedef PosCreateSaleFn = Future<Map<String, dynamic>> Function({
  required String method,
  required double cashAmount,
  required double codiAmount,
  required double discountTotal,
  String? notes,
});

/// 1. Revisión de carrito — Figma `Puestito · Carrito de venta` (node 66:261).
class PosCartReviewPage extends StatefulWidget {
  final PosCart cart;
  final PosCreateSaleFn onCreateSale;
  final Future<void> Function(Map<String, dynamic> sale) onCodiFlow;
  final VoidCallback onCartChanged;

  const PosCartReviewPage({
    super.key,
    required this.cart,
    required this.onCreateSale,
    required this.onCodiFlow,
    required this.onCartChanged,
  });

  @override
  State<PosCartReviewPage> createState() => _PosCartReviewPageState();
}

class _PosCartReviewPageState extends State<PosCartReviewPage> {
  double _discount = 0;

  double get _subtotal => widget.cart.subtotalCents / 100.0;
  double get _total => (_subtotal - _discount).clamp(0, double.infinity);

  Future<void> _openDiscountSheet() async {
    final p = PuestitoPalette.of(context);
    final ctrl = TextEditingController(
      text: _discount > 0 ? _discount.toStringAsFixed(2) : '',
    );
    final val = await showModalBottomSheet<double>(
      context: context,
      isScrollControlled: true,
      backgroundColor: p.bgSurface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(
          20,
          16,
          20,
          MediaQuery.of(ctx).viewInsets.bottom + 24,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: p.separator,
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
            ),
            const SizedBox(height: 16),
            Text('Aplicar descuento', style: PuestitoText.title2(ctx)),
            const SizedBox(height: 4),
            Text(
              'Ingresa el monto a descontar del total.',
              style: PuestitoText.subhead(ctx),
            ),
            const SizedBox(height: 16),
            PuestitoFormField(
              label: 'Descuento (\$)',
              hintText: '0.00',
              controller: ctrl,
              keyboardType:
                  const TextInputType.numberWithOptions(decimal: true),
            ),
            const SizedBox(height: 20),
            PuestitoPrimaryButton(
              label: 'Aplicar descuento',
              onPressed: () {
                final parsed = double.tryParse(ctrl.text.trim()) ?? 0;
                Navigator.of(ctx).pop(parsed.clamp(0, _subtotal));
              },
            ),
            if (_discount > 0) ...[
              const SizedBox(height: 8),
              PuestitoGhostButton(
                label: 'Quitar descuento',
                onPressed: () => Navigator.of(ctx).pop(0),
              ),
            ],
          ],
        ),
      ),
    );
    if (val != null && mounted) {
      setState(() => _discount = val);
    }
  }

  Future<void> _continueToPayment() async {
    if (widget.cart.isEmpty) return;
    final done = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => PosPaymentMethodPage(
          total: _total,
          discount: _discount,
          onCreateSale: widget.onCreateSale,
          onCodiFlow: widget.onCodiFlow,
        ),
      ),
    );
    if (done == true && mounted) {
      Navigator.of(context).pop(true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final lines = widget.cart.items.values.toList();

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
              Text('Tu venta', style: PuestitoText.largeTitle(context)),
              const SizedBox(height: 4),
              Text(
                'Revisa los productos y ajusta las cantidades.',
                style: PuestitoText.callout(context),
              ),
              const SizedBox(height: 16),
              Expanded(
                child: lines.isEmpty
                    ? PuestitoStateView(
                        title: 'Tu venta está vacía',
                        subtitle: 'Agrega productos desde el punto de venta.',
                        primaryActionLabel: 'Volver a productos',
                        onPrimaryAction: () => Navigator.of(context).pop(false),
                      )
                    : ListView(
                        children: [
                          PuestitoCard(
                            padding: EdgeInsets.zero,
                            child: Column(
                              children: [
                                for (int i = 0; i < lines.length; i++) ...[
                                  if (i > 0)
                                    Divider(height: 1, color: p.separator),
                                  _CartLineRow(
                                    line: lines[i],
                                    onDecrement: () {
                                      widget.cart
                                          .decrement(lines[i].product.id, 1);
                                      widget.onCartChanged();
                                      setState(() {});
                                    },
                                    onIncrement: () {
                                      widget.cart
                                          .increment(lines[i].product.id, 1);
                                      widget.onCartChanged();
                                      setState(() {});
                                    },
                                  ),
                                ],
                              ],
                            ),
                          ),
                          const SizedBox(height: 16),
                          PuestitoCard(
                            padding: const EdgeInsets.all(18),
                            child: Column(
                              children: [
                                Row(
                                  mainAxisAlignment:
                                      MainAxisAlignment.spaceBetween,
                                  children: [
                                    Text('Subtotal',
                                        style: PuestitoText.callout(context)),
                                    Text(
                                      '\$${_subtotal.toStringAsFixed(2)}',
                                      style: PuestitoText.headline(context),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 10),
                                Row(
                                  mainAxisAlignment:
                                      MainAxisAlignment.spaceBetween,
                                  children: [
                                    Text('Descuento',
                                        style: PuestitoText.callout(context)),
                                    GestureDetector(
                                      onTap: _openDiscountSheet,
                                      child: Text(
                                        _discount > 0
                                            ? '-\$${_discount.toStringAsFixed(2)}'
                                            : 'Agregar',
                                        style: PuestitoText.subheadSemibold(
                                          context,
                                          color: p.brandTerracota,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 12),
                                Divider(height: 1, color: p.separator),
                                const SizedBox(height: 12),
                                Row(
                                  mainAxisAlignment:
                                      MainAxisAlignment.spaceBetween,
                                  children: [
                                    Text('Total a cobrar',
                                        style: PuestitoText.headline(context)),
                                    Text(
                                      '\$${_total.toStringAsFixed(2)}',
                                      style: PuestitoText.title1(context),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 20),
                        ],
                      ),
              ),
              if (lines.isNotEmpty) ...[
                PuestitoPrimaryButton(
                  label: 'Continuar al pago',
                  leadingIcon: Icons.arrow_forward_rounded,
                  onPressed: _continueToPayment,
                ),
                const SizedBox(height: 16),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _CartLineRow extends StatelessWidget {
  final PosCartItem line;
  final VoidCallback onDecrement;
  final VoidCallback onIncrement;

  const _CartLineRow({
    required this.line,
    required this.onDecrement,
    required this.onIncrement,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final unitPrice = line.product.effectivePrice;
    final lineTotal = toCents(unitPrice) * line.quantity / 100.0;
    final qtyText = line.quantity == line.quantity.roundToDouble()
        ? line.quantity.round().toString()
        : line.quantity.toStringAsFixed(1);

    return Padding(
      padding: const EdgeInsets.all(14),
      child: Row(
        children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: p.fillCrema,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Icon(Icons.shopping_bag_outlined,
                size: 22, color: p.brandTerracota),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  line.product.name,
                  style: PuestitoText.headline(context),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                const SizedBox(height: 2),
                Text(
                  '$qtyText ${line.product.unit} × \$${unitPrice.toStringAsFixed(2)}',
                  style: PuestitoText.footnote(context),
                ),
                const SizedBox(height: 8),
                Container(
                  height: 34,
                  decoration: BoxDecoration(
                    color: p.fillCrema,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      IconButton(
                        padding: EdgeInsets.zero,
                        constraints:
                            const BoxConstraints(minWidth: 34, minHeight: 34),
                        icon: Icon(Icons.remove_rounded,
                            size: 18, color: p.labelPrimary),
                        onPressed: onDecrement,
                      ),
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 6),
                        child: Text(qtyText,
                            style: PuestitoText.subheadSemibold(context)),
                      ),
                      IconButton(
                        padding: EdgeInsets.zero,
                        constraints:
                            const BoxConstraints(minWidth: 34, minHeight: 34),
                        icon: Icon(Icons.add_rounded,
                            size: 18, color: p.labelPrimary),
                        onPressed: onIncrement,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          Text(
            '\$${lineTotal.toStringAsFixed(2)}',
            style: PuestitoText.headline(context),
          ),
        ],
      ),
    );
  }
}

/// 2. Selección de método de pago — Figma `Puestito · Método de pago` (node 66:346).
class PosPaymentMethodPage extends StatefulWidget {
  final double total;
  final double discount;
  final PosCreateSaleFn onCreateSale;
  final Future<void> Function(Map<String, dynamic> sale) onCodiFlow;

  const PosPaymentMethodPage({
    super.key,
    required this.total,
    required this.discount,
    required this.onCreateSale,
    required this.onCodiFlow,
  });

  @override
  State<PosPaymentMethodPage> createState() => _PosPaymentMethodPageState();
}

class _PosPaymentMethodPageState extends State<PosPaymentMethodPage> {
  String _method = 'CASH';
  bool _submitting = false;

  Future<void> _continue() async {
    if (_method == 'CASH') {
      final done = await Navigator.of(context).push<bool>(
        MaterialPageRoute(
          builder: (_) => PosCashPaymentPage(
            total: widget.total,
            discount: widget.discount,
            onCreateSale: widget.onCreateSale,
          ),
        ),
      );
      if (done == true && mounted) {
        Navigator.of(context).pop(true);
      }
      return;
    }

    if (_method == 'MIXED') {
      await _openMixedSheet();
      return;
    }

    // CoDi
    setState(() => _submitting = true);
    try {
      final sale = await widget.onCreateSale(
        method: 'CODI',
        cashAmount: 0,
        codiAmount: widget.total,
        discountTotal: widget.discount,
      );
      if (!mounted) return;
      setState(() => _submitting = false);
      await widget.onCodiFlow(sale);
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Error al iniciar cobro CoDi: $e')),
      );
    }
  }

  Future<void> _openMixedSheet() async {
    final p = PuestitoPalette.of(context);
    final half = (widget.total / 2).toStringAsFixed(2);
    final cashCtrl = TextEditingController(text: half);
    final confirm = await showModalBottomSheet<double>(
      context: context,
      isScrollControlled: true,
      backgroundColor: p.bgSurface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(
          20,
          16,
          20,
          MediaQuery.of(ctx).viewInsets.bottom + 24,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Pago combinado', style: PuestitoText.title2(ctx)),
            const SizedBox(height: 6),
            Text(
              'Indica cuánto se paga en efectivo; el resto se cobrará por CoDi.',
              style: PuestitoText.subhead(ctx),
            ),
            const SizedBox(height: 16),
            PuestitoFormField(
              label: 'Efectivo recibido (\$)',
              hintText: half,
              controller: cashCtrl,
              keyboardType:
                  const TextInputType.numberWithOptions(decimal: true),
            ),
            const SizedBox(height: 20),
            PuestitoPrimaryButton(
              label: 'Continuar con CoDi',
              onPressed: () {
                final c = double.tryParse(cashCtrl.text.trim()) ?? 0;
                Navigator.of(ctx).pop(c);
              },
            ),
          ],
        ),
      ),
    );
    if (confirm == null || !mounted) return;
    final codi = (widget.total - confirm).clamp(0.0, widget.total);
    setState(() => _submitting = true);
    try {
      final sale = await widget.onCreateSale(
        method: 'MIXED',
        cashAmount: confirm,
        codiAmount: codi,
        discountTotal: widget.discount,
      );
      if (!mounted) return;
      setState(() => _submitting = false);
      await widget.onCodiFlow(sale);
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Error al registrar pago combinado: $e')),
      );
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
              Text(
                '¿Cómo te van a pagar?',
                style: PuestitoText.title1(context),
              ),
              const SizedBox(height: 6),
              Text(
                'Selecciona una forma de pago para esta venta.',
                style: PuestitoText.callout(context),
              ),
              const SizedBox(height: 16),
              Container(
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  color: p.fillCrema,
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('Total de la venta',
                        style: PuestitoText.callout(context,
                            color: p.labelPrimary)),
                    Text(
                      '\$${widget.total.toStringAsFixed(2)}',
                      style: PuestitoText.title1(context),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              Expanded(
                child: ListView(
                  children: [
                    _MethodTile(
                      icon: Icons.payments_outlined,
                      iconBg: p.fillCrema,
                      iconFg: p.labelPrimary,
                      title: 'Efectivo',
                      subtitle: 'Registra el monto recibido',
                      selected: _method == 'CASH',
                      onTap: () => setState(() => _method = 'CASH'),
                    ),
                    const SizedBox(height: 10),
                    _MethodTile(
                      icon: Icons.qr_code_2_rounded,
                      iconBg: p.fillTalaveraTint,
                      iconFg: p.labelPrimary,
                      title: 'CoDi',
                      subtitle: 'Cobro con código QR',
                      selected: _method == 'CODI',
                      onTap: () => setState(() => _method = 'CODI'),
                    ),
                    const SizedBox(height: 10),
                    _MethodTile(
                      icon: Icons.add_rounded,
                      iconBg: p.fillCrema,
                      iconFg: p.labelPrimary,
                      title: 'Pago combinado',
                      subtitle: 'Efectivo + CoDi',
                      selected: _method == 'MIXED',
                      onTap: () => setState(() => _method = 'MIXED'),
                    ),
                    const SizedBox(height: 16),
                    Text(
                      'El pago se registra cuando se confirma la operación.',
                      textAlign: TextAlign.center,
                      style: PuestitoText.footnote(context),
                    ),
                    const SizedBox(height: 12),
                    Center(
                      child: Image.asset(
                        AppAssets.canelitoMetodosPago,
                        width: 148,
                        height: 138,
                        fit: BoxFit.contain,
                        errorBuilder: (_, _, _) => const SizedBox(height: 24),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              PuestitoPrimaryButton(
                label: 'Continuar',
                loading: _submitting,
                onPressed: _continue,
              ),
              const SizedBox(height: 16),
            ],
          ),
        ),
      ),
    );
  }
}

class _MethodTile extends StatelessWidget {
  final IconData icon;
  final Color iconBg;
  final Color iconFg;
  final String title;
  final String subtitle;
  final bool selected;
  final VoidCallback onTap;

  const _MethodTile({
    required this.icon,
    required this.iconBg,
    required this.iconFg,
    required this.title,
    required this.subtitle,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    return PuestitoCard(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      border: BorderSide(
        color: selected ? p.brandTerracota : p.separator,
        width: selected ? 1.8 : 1,
      ),
      onTap: onTap,
      child: Row(
        children: [
          Container(
            width: 42,
            height: 42,
            decoration: BoxDecoration(color: iconBg, shape: BoxShape.circle),
            child: Icon(icon, size: 22, color: iconFg),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: PuestitoText.headline(context)),
                const SizedBox(height: 2),
                Text(subtitle, style: PuestitoText.footnote(context)),
              ],
            ),
          ),
          Container(
            width: 24,
            height: 24,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: selected ? p.brandTerracota : Colors.transparent,
              border: Border.all(
                color: selected ? p.brandTerracota : p.labelTertiary,
                width: 1.5,
              ),
            ),
            child: selected
                ? Icon(Icons.check_rounded, size: 16, color: p.onBrand)
                : null,
          ),
        ],
      ),
    );
  }
}

/// 3. Pago en efectivo — Figma `Puestito · Pago en efectivo` (node 66:405).
class PosCashPaymentPage extends StatefulWidget {
  final double total;
  final double discount;
  final PosCreateSaleFn onCreateSale;

  const PosCashPaymentPage({
    super.key,
    required this.total,
    required this.discount,
    required this.onCreateSale,
  });

  @override
  State<PosCashPaymentPage> createState() => _PosCashPaymentPageState();
}

class _PosCashPaymentPageState extends State<PosCashPaymentPage> {
  late final TextEditingController _receivedCtrl;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    final suggested = _suggestQuickAmounts(widget.total).first;
    _receivedCtrl = TextEditingController(text: suggested.toStringAsFixed(2));
  }

  @override
  void dispose() {
    _receivedCtrl.dispose();
    super.dispose();
  }

  List<double> _suggestQuickAmounts(double total) {
    if (total <= 200) return const [200, 500, 1000];
    if (total <= 500) return const [500, 1000, 1500];
    final rounded = ((total / 500).ceil() * 500).toDouble();
    return [rounded, rounded + 500, rounded + 1000];
  }

  double get _received =>
      double.tryParse(_receivedCtrl.text.replaceAll(',', '').trim()) ?? 0;

  double get _change => (_received - widget.total).clamp(0, double.infinity);

  Future<void> _confirm() async {
    if (_received < widget.total) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('El efectivo recibido debe cubrir el total.'),
        ),
      );
      return;
    }
    setState(() => _submitting = true);
    try {
      await widget.onCreateSale(
        method: 'CASH',
        cashAmount: widget.total,
        codiAmount: 0,
        discountTotal: widget.discount,
      );
      if (!mounted) return;
      setState(() => _submitting = false);
      await Navigator.of(context).pushReplacement(
        MaterialPageRoute(
          builder: (_) => PosCashConfirmedPage(
            total: widget.total,
            received: _received,
            change: _change,
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Error al confirmar venta: $e')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final quicks = _suggestQuickAmounts(widget.total);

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
              Text('Pago en efectivo', style: PuestitoText.largeTitle(context)),
              const SizedBox(height: 6),
              Text(
                'Ingresa cuánto dinero recibiste del cliente.',
                style: PuestitoText.callout(context),
              ),
              const SizedBox(height: 16),
              Expanded(
                child: SingleChildScrollView(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        padding: const EdgeInsets.all(18),
                        decoration: BoxDecoration(
                          color: p.fillCrema,
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text('Total a cobrar',
                                style: PuestitoText.callout(context,
                                    color: p.labelPrimary)),
                            Text(
                              '\$${widget.total.toStringAsFixed(2)}',
                              style: PuestitoText.title1(context),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),
                      Text(
                        'Efectivo recibido',
                        style: PuestitoText.footnoteSemibold(context,
                            color: p.labelSecondary),
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        controller: _receivedCtrl,
                        keyboardType: const TextInputType.numberWithOptions(
                            decimal: true),
                        onChanged: (_) => setState(() {}),
                        style: PuestitoText.largeTitle(context),
                        decoration: InputDecoration(
                          prefixText: '\$ ',
                          prefixStyle: PuestitoText.largeTitle(context),
                          filled: true,
                          fillColor: p.bgRaised,
                          contentPadding: const EdgeInsets.symmetric(
                              horizontal: 18, vertical: 16),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(20),
                            borderSide:
                                BorderSide(color: p.brandTerracota, width: 1.8),
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(20),
                            borderSide:
                                BorderSide(color: p.brandTerracota, width: 1.8),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(20),
                            borderSide:
                                BorderSide(color: p.brandTerracota, width: 2),
                          ),
                        ),
                      ),
                      const SizedBox(height: 16),
                      Text(
                        'Monto rápido',
                        style: PuestitoText.footnoteSemibold(context,
                            color: p.labelSecondary),
                      ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          for (int i = 0; i < quicks.length; i++) ...[
                            if (i > 0) const SizedBox(width: 8),
                            Expanded(
                              child: OutlinedButton(
                                onPressed: () {
                                  _receivedCtrl.text =
                                      quicks[i].toStringAsFixed(2);
                                  setState(() {});
                                },
                                style: OutlinedButton.styleFrom(
                                  backgroundColor:
                                      (_received - quicks[i]).abs() < 0.01
                                          ? p.fillTerracotaTint
                                          : p.bgSurface,
                                  foregroundColor:
                                      (_received - quicks[i]).abs() < 0.01
                                          ? p.brandTerracota
                                          : p.labelPrimary,
                                  side: BorderSide(
                                    color: (_received - quicks[i]).abs() < 0.01
                                        ? p.brandTerracota
                                        : p.separator,
                                  ),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(14),
                                  ),
                                  padding:
                                      const EdgeInsets.symmetric(vertical: 12),
                                ),
                                child: Text(
                                  '\$${quicks[i].toStringAsFixed(0)}',
                                  style: PuestitoText.headline(context),
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                      const SizedBox(height: 16),
                      Container(
                        padding: const EdgeInsets.all(18),
                        decoration: BoxDecoration(
                          color: p.fillOlivaTint,
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              'Cambio',
                              style: PuestitoText.headline(context,
                                  color: p.textOliva),
                            ),
                            Text(
                              '\$${_change.toStringAsFixed(2)}',
                              style: PuestitoText.title1(context,
                                  color: p.textOliva),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),
                      Center(
                        child: Image.asset(
                          AppAssets.canelitoEfectivo,
                          width: 132,
                          height: 120,
                          fit: BoxFit.contain,
                          errorBuilder: (_, _, _) => const SizedBox(height: 20),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 12),
              PuestitoPrimaryButton(
                label: 'Confirmar venta',
                leadingIcon: Icons.check_rounded,
                loading: _submitting,
                onPressed: _confirm,
              ),
              const SizedBox(height: 16),
            ],
          ),
        ),
      ),
    );
  }
}

/// 4. Venta en efectivo confirmada — Figma `Puestito · Venta en efectivo confirmada` (node 66:451).
class PosCashConfirmedPage extends StatelessWidget {
  final double total;
  final double received;
  final double change;

  const PosCashConfirmedPage({
    super.key,
    required this.total,
    required this.received,
    required this.change,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    return Scaffold(
      backgroundColor: p.bgCanvas,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Column(
            children: [
              const Spacer(),
              Image.asset(
                AppAssets.canelitoPagoRecibido,
                width: 150,
                height: 160,
                fit: BoxFit.contain,
              ),
              const SizedBox(height: 12),
              Text(
                '¡Venta registrada!',
                textAlign: TextAlign.center,
                style: PuestitoText.title1(context),
              ),
              const SizedBox(height: 6),
              Text(
                'El pago en efectivo fue registrado.',
                textAlign: TextAlign.center,
                style: PuestitoText.callout(context),
              ),
              const SizedBox(height: 20),
              PuestitoCard(
                radius: PuestitoRadii.card,
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    PuestitoBadge.oliva(
                        context, 'Venta completada · Efectivo'),
                    const SizedBox(height: 12),
                    Text(
                      '\$${total.toStringAsFixed(2)}',
                      style: PuestitoText.heroMetric(context),
                    ),
                    const SizedBox(height: 14),
                    Divider(height: 1, color: p.separator),
                    const SizedBox(height: 14),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text('Efectivo recibido',
                            style: PuestitoText.subhead(context)),
                        Text('\$${received.toStringAsFixed(2)}',
                            style: PuestitoText.subheadSemibold(context)),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text('Cambio', style: PuestitoText.subhead(context)),
                        Text('\$${change.toStringAsFixed(2)}',
                            style: PuestitoText.subheadSemibold(context)),
                      ],
                    ),
                  ],
                ),
              ),
              if (change > 0) ...[
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: p.fillMostazaTint,
                    borderRadius: BorderRadius.circular(18),
                  ),
                  child: Row(
                    children: [
                      Icon(Icons.payments_outlined,
                          size: 20, color: p.textMostaza),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          'Entrega \$${change.toStringAsFixed(2)} de cambio al cliente.',
                          style: PuestitoText.footnote(context,
                              color: p.labelPrimary),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
              const Spacer(),
              PuestitoPrimaryButton(
                label: 'Nueva venta',
                leadingIcon: Icons.add_rounded,
                onPressed: () => Navigator.of(context).pop(true),
              ),
              const SizedBox(height: 8),
              PuestitoGhostButton(
                label: 'Volver al inicio',
                onPressed: () => Navigator.of(context).pop(true),
              ),
              const SizedBox(height: 12),
            ],
          ),
        ),
      ),
    );
  }
}
