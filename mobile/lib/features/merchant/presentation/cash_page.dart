import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../../../core/api/puestito_api.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_form_field.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';

/// Administración de caja — Figma `Puestito · Caja` (node 68:115).
class CashPage extends StatefulWidget {
  const CashPage({super.key});

  @override
  State<CashPage> createState() => _CashPageState();
}

class _CashPageState extends State<CashPage> {
  final _repo = MerchantRepository();
  List<CashSession> _sessions = [];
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
      final sessions = await _repo.cashSessions(stallId: _stallId);
      if (mounted) {
        setState(() {
          _sessions = sessions;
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

  CashSession? get _openSession {
    for (final s in _sessions) {
      if (s.status == 'OPEN') return s;
    }
    return null;
  }

  double _expectedFor(CashSession s) {
    final closingExpected = toDouble(s.closing?['expectedCash']);
    if (closingExpected > 0) return closingExpected;
    double delta = 0;
    for (final m in s.movements) {
      if (m.type == 'INCOME' || m.type == 'SALE') {
        delta += m.amount;
      } else if (m.type == 'EXPENSE' || m.type == 'WITHDRAWAL') {
        delta -= m.amount;
      }
    }
    return s.openingFloat + delta;
  }

  double _incomeFor(CashSession s) {
    double total = 0;
    for (final m in s.movements) {
      if (m.type == 'INCOME' || m.type == 'SALE') total += m.amount;
    }
    return total;
  }

  double _expenseFor(CashSession s) {
    double total = 0;
    for (final m in s.movements) {
      if (m.type == 'EXPENSE' || m.type == 'WITHDRAWAL') total += m.amount;
    }
    return total;
  }

  String _formatOpenedAt(String raw, String pattern) {
    final dt = DateTime.tryParse(raw);
    if (dt == null) return raw;
    return DateFormat(pattern).format(dt);
  }

  Future<void> _openCash() async {
    if (_stallId == null) return;
    final p = PuestitoPalette.of(context);
    final ctrl = TextEditingController(text: '500');
    final ok = await showModalBottomSheet<bool>(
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
            Text('Apertura de caja', style: PuestitoText.title2(ctx)),
            const SizedBox(height: 6),
            Text('Ingresa el fondo inicial en efectivo.',
                style: PuestitoText.subhead(ctx)),
            const SizedBox(height: 16),
            PuestitoFormField(
              label: 'Fondo inicial (\$)',
              hintText: '500.00',
              controller: ctrl,
              keyboardType:
                  const TextInputType.numberWithOptions(decimal: true),
            ),
            const SizedBox(height: 20),
            PuestitoPrimaryButton(
              label: 'Abrir caja',
              onPressed: () => Navigator.pop(ctx, true),
            ),
          ],
        ),
      ),
    );
    if (ok != true) return;
    final amount = double.tryParse(ctrl.text.trim()) ?? 0;
    try {
      await _repo.openCash(stallId: _stallId!, openingFloat: amount);
      _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  Future<void> _addMovement(CashSession session) async {
    final p = PuestitoPalette.of(context);
    String type = 'EXPENSE';
    final amountCtrl = TextEditingController();
    final reasonCtrl = TextEditingController();
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: p.bgSurface,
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
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Registrar movimiento de caja',
                  style: PuestitoText.title3(ctx)),
              const SizedBox(height: 14),
              Row(
                children: [
                  PuestitoChip(
                    label: 'Gasto / retiro',
                    selected: type == 'EXPENSE',
                    onTap: () => setSheet(() => type = 'EXPENSE'),
                  ),
                  const SizedBox(width: 8),
                  PuestitoChip(
                    label: 'Ingreso',
                    selected: type == 'INCOME',
                    onTap: () => setSheet(() => type = 'INCOME'),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              PuestitoFormField(
                label: 'Monto (\$)',
                hintText: '0.00',
                controller: amountCtrl,
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
              ),
              const SizedBox(height: 12),
              PuestitoFormField(
                label: 'Concepto',
                hintText: 'Ej. Bolsas, cambio, hielos',
                controller: reasonCtrl,
              ),
              const SizedBox(height: 20),
              PuestitoPrimaryButton(
                label: 'Guardar movimiento',
                onPressed: () => Navigator.pop(ctx, true),
              ),
            ],
          ),
        ),
      ),
    );
    if (ok != true) return;
    final amount = double.tryParse(amountCtrl.text.trim()) ?? 0;
    if (amount <= 0) return;
    try {
      await _repo.cashMovement(
        cashSessionId: session.id,
        type: type == 'EXPENSE' ? 'CASH_OUT' : 'CASH_IN',
        amount: amount,
        description: reasonCtrl.text.trim().isEmpty
            ? 'Movimiento manual'
            : reasonCtrl.text.trim(),
      );
      _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  Future<void> _closeCash(CashSession session) async {
    final p = PuestitoPalette.of(context);
    double expected = _expectedFor(session);
    try {
      final preview = await _repo.cashPreview(session.id);
      if (preview['expectedCash'] != null) {
        expected = toDouble(preview['expectedCash']);
      }
    } catch (_) {}
    if (!mounted) return;
    final countedCtrl = TextEditingController(
      text: expected.toStringAsFixed(2),
    );
    final notesCtrl = TextEditingController();
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: p.bgSurface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) {
          final counted = double.tryParse(countedCtrl.text.trim()) ?? 0;
          final diff = counted - expected;
          return Padding(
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
                Text('Corte de caja', style: PuestitoText.title2(ctx)),
                const SizedBox(height: 6),
                Text(
                  'Efectivo esperado: \$${expected.toStringAsFixed(2)}',
                  style: PuestitoText.subheadSemibold(ctx),
                ),
                const SizedBox(height: 14),
                PuestitoFormField(
                  label: 'Efectivo contado (\$)',
                  hintText: '0.00',
                  controller: countedCtrl,
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true),
                  onChanged: (_) => setSheet(() {}),
                ),
                const SizedBox(height: 10),
                PuestitoInfoBanner(
                  icon: diff.abs() < 0.01
                      ? Icons.check_circle_outline_rounded
                      : Icons.info_outline_rounded,
                  text: diff.abs() < 0.01
                      ? 'Arqueo cuadrado sin diferencia.'
                      : 'Diferencia: ${diff >= 0 ? '+' : ''}\$${diff.toStringAsFixed(2)}',
                  backgroundColor:
                      diff.abs() < 0.01 ? p.fillOlivaTint : p.fillMostazaTint,
                  iconColor: diff.abs() < 0.01 ? p.textOliva : p.textMostaza,
                ),
                const SizedBox(height: 12),
                PuestitoFormField(
                  label: 'Notas de cierre (opcional)',
                  hintText: 'Observaciones del turno',
                  controller: notesCtrl,
                ),
                const SizedBox(height: 20),
                PuestitoPrimaryButton(
                  label: 'Confirmar cierre de caja',
                  onPressed: () => Navigator.pop(ctx, true),
                ),
              ],
            ),
          );
        },
      ),
    );
    if (ok != true) return;
    final counted = double.tryParse(countedCtrl.text.trim()) ?? 0;
    try {
      await _repo.closeCash(
        session.id,
        countedCash: counted,
        notes: notesCtrl.text.trim().isEmpty ? null : notesCtrl.text.trim(),
      );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Caja cerrada con éxito')),
        );
      }
      _load();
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
    final open = _openSession;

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
                trailing: [
                  if (open != null)
                    PuestitoIconWell(
                      icon: Icons.add_rounded,
                      backgroundColor: p.fillTerracotaTint,
                      iconColor: p.brandTerracota,
                      tooltip: 'Registrar movimiento',
                      onTap: () => _addMovement(open),
                    ),
                ],
              ),
              const SizedBox(height: 12),
              Text('Caja', style: PuestitoText.largeTitle(context)),
              const SizedBox(height: 6),
              Row(
                children: [
                  open != null
                      ? PuestitoBadge.oliva(context, 'Abierta')
                      : PuestitoBadge.mostaza(context, 'Cerrada'),
                  const SizedBox(width: 8),
                  if (open != null)
                    Text(
                      'desde ${_formatOpenedAt(open.openedAt, 'h:mm a')}',
                      style: PuestitoText.subhead(context),
                    ),
                ],
              ),
              const SizedBox(height: 16),
              Expanded(
                child: _loading
                    ? const Center(child: CircularProgressIndicator())
                    : _error != null
                        ? PuestitoStateView(
                            title: 'Error en caja',
                            subtitle: _error!,
                            primaryActionLabel: 'Reintentar',
                            onPrimaryAction: _load,
                          )
                        : RefreshIndicator(
                            onRefresh: _load,
                            child: ListView(
                              children: [
                                if (open != null) ...[
                                  Container(
                                    padding: const EdgeInsets.all(20),
                                    decoration: BoxDecoration(
                                      color: const Color(0xFF302D24),
                                      borderRadius: BorderRadius.circular(28),
                                    ),
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          'Efectivo esperado en caja',
                                          style: PuestitoText.callout(
                                            context,
                                            color: Colors.white70,
                                          ),
                                        ),
                                        const SizedBox(height: 6),
                                        Text(
                                          '\$${_expectedFor(open).toStringAsFixed(2)}',
                                          style: PuestitoText.heroMetric(
                                            context,
                                            color: Colors.white,
                                          ),
                                        ),
                                        const SizedBox(height: 14),
                                        Divider(
                                          height: 1,
                                          color: Colors.white
                                              .withValues(alpha: 0.2),
                                        ),
                                        const SizedBox(height: 14),
                                        Row(
                                          children: [
                                            Expanded(
                                              child: _CashMetricCol(
                                                label: 'Ingresos',
                                                value:
                                                    '+\$${_incomeFor(open).toStringAsFixed(0)}',
                                                color: const Color(0xFFB5C779),
                                              ),
                                            ),
                                            Expanded(
                                              child: _CashMetricCol(
                                                label: 'Egresos',
                                                value:
                                                    '-\$${_expenseFor(open).toStringAsFixed(0)}',
                                                color: Colors.white,
                                              ),
                                            ),
                                            Expanded(
                                              child: _CashMetricCol(
                                                label: 'Fondo inicial',
                                                value:
                                                    '\$${open.openingFloat.toStringAsFixed(0)}',
                                                color: const Color(0xFFE5AD5B),
                                              ),
                                            ),
                                          ],
                                        ),
                                      ],
                                    ),
                                  ),
                                  const SizedBox(height: 20),
                                ],
                                const PuestitoSectionHeader(
                                  title: 'Historial de cortes',
                                ),
                                const SizedBox(height: 10),
                                if (_sessions.isEmpty)
                                  PuestitoCard(
                                    child: Text(
                                      'Aún no hay cortes de caja registrados.',
                                      style: PuestitoText.subhead(context),
                                    ),
                                  )
                                else
                                  PuestitoCard(
                                    padding: EdgeInsets.zero,
                                    child: Column(
                                      children: [
                                        for (int i = 0;
                                            i < _sessions.length;
                                            i++) ...[
                                          if (i > 0)
                                            Divider(
                                                height: 1, color: p.separator),
                                          _SessionRow(session: _sessions[i]),
                                        ],
                                      ],
                                    ),
                                  ),
                                const SizedBox(height: 20),
                              ],
                            ),
                          ),
              ),
              if (!_loading && _error == null) ...[
                PuestitoPrimaryButton(
                  label: open != null ? 'Cerrar caja' : 'Abrir caja',
                  onPressed: open != null ? () => _closeCash(open) : _openCash,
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

class _CashMetricCol extends StatelessWidget {
  final String label;
  final String value;
  final Color color;

  const _CashMetricCol({
    required this.label,
    required this.value,
    required this.color,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: PuestitoText.caption(context, color: Colors.white70),
        ),
        const SizedBox(height: 2),
        Text(
          value,
          style: PuestitoText.headline(context, color: color),
        ),
      ],
    );
  }
}

class _SessionRow extends StatelessWidget {
  final CashSession session;

  const _SessionRow({required this.session});

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final isOpen = session.status == 'OPEN';
    final dt = DateTime.tryParse(session.openedAt);
    final dateText =
        dt != null ? DateFormat('dd MMM · h:mm a').format(dt) : session.openedAt;
    final closingCounted = session.closing?['countedCash'];
    final amountText = closingCounted != null
        ? toDouble(closingCounted).toStringAsFixed(2)
        : session.openingFloat.toStringAsFixed(2);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      child: Row(
        children: [
          CircleAvatar(
            radius: 18,
            backgroundColor: isOpen ? p.fillOlivaTint : p.fillCrema,
            child: Icon(
              isOpen ? Icons.lock_open_rounded : Icons.lock_outline_rounded,
              size: 18,
              color: isOpen ? p.textOliva : p.labelSecondary,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  isOpen ? 'Caja abierta' : 'Corte cerrado',
                  style: PuestitoText.headline(context),
                ),
                Text(
                  dateText,
                  style: PuestitoText.footnote(context),
                ),
              ],
            ),
          ),
          Text(
            '\$$amountText',
            style: PuestitoText.headline(context),
          ),
        ],
      ),
    );
  }
}
