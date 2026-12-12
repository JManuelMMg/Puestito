import 'package:flutter/material.dart';
import '../../../../core/api/puestito_api.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';
import 'codi_payment_page.dart';
import 'export_csv.dart';

/// Historial de ventas del puesto: listado, detalle y reembolso.
/// Las ventas PENDING_PAYMENT (CoDi) pueden reintentar el cobro generando
/// un nuevo QR; la confirmación sigue llegando solo por webhook PEY.
class SalesPage extends StatefulWidget {
  const SalesPage({super.key});

  @override
  State<SalesPage> createState() => _SalesPageState();
}

class _SalesPageState extends State<SalesPage> {
  final _repo = MerchantRepository();
  List<SaleRecord> _sales = [];
  String? _stallId;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    try {
      _stallId = await PuestitoApi.selectedStallId();
      await _load();
    } catch (e) {
      _error = e.toString();
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final sales = await _repo.sales(stallId: _stallId);
      if (mounted) {
        setState(() {
          _sales = sales;
          _loading = false;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = e.toString();
          _loading = false;
        });
      }
    }
  }

  Future<void> _openDetail(SaleRecord sale) async {
    try {
      final detail = await _repo.saleDetail(sale.id);
      if (!mounted) return;
      await showModalBottomSheet(
        context: context,
        isScrollControlled: true,
        builder: (_) => _SaleDetailSheet(sale: detail, repository: _repo, onChanged: _load),
      );
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  Future<void> _exportCsv() => shareCsvExport(
        context,
        _repo,
        'sales',
        stallId: _stallId,
        subject: 'Ventas Puestito',
      );

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);

    return Scaffold(
      backgroundColor: p.bgCanvas,
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
              child: PuestitoTopBar(
                trailing: [
                  PuestitoIconWell(
                    icon: Icons.ios_share_rounded,
                    tooltip: 'Exportar CSV',
                    onTap: _exportCsv,
                  ),
                  PuestitoIconWell(
                    icon: Icons.refresh_rounded,
                    tooltip: 'Actualizar',
                    onTap: _load,
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
              child: Text('Ventas', style: PuestitoText.largeTitle(context)),
            ),
            Expanded(
              child: _loading
                  ? const Center(child: CircularProgressIndicator())
                  : _error != null
                      ? PuestitoStateView(
                          title: 'Error al cargar ventas',
                          subtitle: _error!,
                          primaryActionLabel: 'Reintentar',
                          onPrimaryAction: _load,
                        )
                      : _sales.isEmpty
                          ? const PuestitoStateView(
                              title: 'Sin ventas registradas',
                              subtitle:
                                  'Las ventas en efectivo y CoDi aparecerán aquí.',
                            )
                          : RefreshIndicator(
                              onRefresh: _load,
                              child: ListView(
                                padding:
                                    const EdgeInsets.fromLTRB(20, 0, 20, 24),
                                children: [
                                  PuestitoCard(
                                    padding: EdgeInsets.zero,
                                    child: Column(
                                      children: [
                                        for (int i = 0;
                                            i < _sales.length;
                                            i++) ...[
                                          if (i > 0)
                                            Divider(
                                                height: 1, color: p.separator),
                                          ListTile(
                                            leading: CircleAvatar(
                                              backgroundColor:
                                                  _statusColor(_sales[i].status)
                                                      .withValues(alpha: 0.15),
                                              child: Icon(
                                                Icons.receipt_long_rounded,
                                                color: _statusColor(
                                                    _sales[i].status),
                                                size: 20,
                                              ),
                                            ),
                                            title: Text(_sales[i].number,
                                                style: PuestitoText.headline(
                                                    context)),
                                            subtitle: Text(
                                              '${_statusLabel(_sales[i].status)} · ${_sales[i].createdAt.length > 16 ? _sales[i].createdAt.substring(0, 16).replaceAll('T', ' ') : _sales[i].createdAt}',
                                              style:
                                                  PuestitoText.footnote(context),
                                            ),
                                            trailing: Text(
                                              '\$${_sales[i].total.toStringAsFixed(2)}',
                                              style: PuestitoText.headline(
                                                  context),
                                            ),
                                            onTap: () =>
                                                _openDetail(_sales[i]),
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
      ),
    );
  }

  Color _statusColor(String s) => switch (s) {
        'PAID' => Colors.green,
        'PENDING_PAYMENT' => Colors.orange,
        'PARTIALLY_REFUNDED' => Colors.blue,
        'REFUNDED' => Colors.red,
        'CANCELLED' => Colors.grey,
        _ => Colors.grey,
      };

  String _statusLabel(String s) => switch (s) {
        'PAID' => 'Pagada',
        'PENDING_PAYMENT' => 'Pendiente de pago',
        'PARTIALLY_REFUNDED' => 'Reembolso parcial',
        'REFUNDED' => 'Reembolsada',
        'CANCELLED' => 'Cancelada',
        _ => s,
      };
}

class _SaleDetailSheet extends StatefulWidget {
  final SaleRecord sale;
  final MerchantRepository repository;
  final VoidCallback onChanged;

  const _SaleDetailSheet({required this.sale, required this.repository, required this.onChanged});

  @override
  State<_SaleDetailSheet> createState() => _SaleDetailSheetState();
}

class _SaleDetailSheetState extends State<_SaleDetailSheet> {
  bool _busy = false;

  Future<void> _retryCodi() async {
    if (_stallId() == null) return;
    setState(() => _busy = true);
    try {
      final qr = await widget.repository.createCodiQr(
        stallId: _stallId()!,
        saleId: widget.sale.id,
        amount: widget.sale.total,
        concept: 'VENTA ${widget.sale.number}',
      );
      if (!mounted) return;
      final paid = await Navigator.of(context).push<bool>(
        MaterialPageRoute(
          builder: (_) => CodiPaymentPage(
            saleId: widget.sale.id,
            saleNumber: widget.sale.number,
            amount: widget.sale.total,
            qrString: qr.qrString,
            repository: widget.repository,
          ),
        ),
      );
      if (paid == true) {
        widget.onChanged();
        if (mounted) Navigator.of(context).pop();
      }
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String? _stallId() => widget.sale.stallId.isEmpty ? null : widget.sale.stallId;

  Future<void> _refund() async {
    final amountController = TextEditingController(text: widget.sale.total.toStringAsFixed(2));
    final reasonController = TextEditingController();
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Reembolso'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: amountController,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: const InputDecoration(labelText: 'Monto a reembolsar (\$)'),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: reasonController,
              decoration: const InputDecoration(labelText: 'Motivo'),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: Colors.red),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Reembolsar'),
          ),
        ],
      ),
    );
    if (confirm != true) return;
    final amount = double.tryParse(amountController.text);
    if (amount == null || amount <= 0) return;
    setState(() => _busy = true);
    try {
      await widget.repository.refundSale(
        widget.sale.id,
        amount: amount,
        reason: reasonController.text.trim().isEmpty ? null : reasonController.text.trim(),
      );
      widget.onChanged();
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final sale = widget.sale;
    final canRefund = sale.status == 'PAID' || sale.status == 'PARTIALLY_REFUNDED';
    final canRetryCodi = sale.status == 'PENDING_PAYMENT';

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.6,
      builder: (_, controller) => ListView(
        controller: controller,
        padding: const EdgeInsets.all(20),
        children: [
          Text('Venta ${sale.number}', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 4),
          Text(
            '${sale.status} · ${sale.createdAt}',
            style: TextStyle(color: isDark ? AppColors.neutral400 : AppColors.neutral500, fontSize: 12),
          ),
          const SizedBox(height: 16),
          const Text('Productos', style: TextStyle(fontWeight: FontWeight.w600)),
          const SizedBox(height: 8),
          ...sale.items.map(
            (i) => Padding(
              padding: const EdgeInsets.symmetric(vertical: 3),
              child: Row(
                children: [
                  Expanded(
                    child: Text('${i['quantity']} × ${i['name']}', maxLines: 1, overflow: TextOverflow.ellipsis),
                  ),
                  Text('\$${toDouble(i['total']).toStringAsFixed(2)}'),
                ],
              ),
            ),
          ),
          const Divider(height: 24),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text('Total', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
              Text('\$${sale.total.toStringAsFixed(2)}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
            ],
          ),
          const SizedBox(height: 8),
          ...sale.payments.map(
            (p) => Text(
              'Pago: ${p['method']} · ${p['status']} · \$${toDouble(p['amount']).toStringAsFixed(2)}',
              style: TextStyle(fontSize: 12, color: isDark ? AppColors.neutral400 : AppColors.neutral500),
            ),
          ),
          const SizedBox(height: 20),
          PuestitoTintedButton(
            label: 'Ver comprobante',
            leadingIcon: Icons.receipt_outlined,
            onPressed: _busy
                ? null
                : () async {
                    try {
                      final rec = await widget.repository.saleReceipt(sale.id);
                      if (!context.mounted) return;
                      await showDialog<void>(
                        context: context,
                        builder: (ctx) => AlertDialog(
                          title: Text('Comprobante ${sale.number}'),
                          content: Text(
                            rec['receiptText']?.toString() ??
                                'Total: \$${sale.total.toStringAsFixed(2)}\nEstado: ${sale.status}',
                          ),
                          actions: [
                            TextButton(
                              onPressed: () => Navigator.pop(ctx),
                              child: const Text('Cerrar'),
                            ),
                          ],
                        ),
                      );
                    } catch (e) {
                      if (context.mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(content: Text(e.toString())),
                        );
                      }
                    }
                  },
          ),
          if (canRetryCodi)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: PuestitoPrimaryButton(
                label: 'Reintentar cobro CoDi',
                leadingIcon: Icons.qr_code_2_rounded,
                onPressed: _busy ? null : _retryCodi,
              ),
            ),
          if (canRefund) ...[
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: _busy ? null : _refund,
              icon: const Icon(Icons.undo, color: Colors.red),
              label: const Text('Reembolsar', style: TextStyle(color: Colors.red)),
            ),
          ],
        ],
      ),
    );
  }
}
