import 'package:flutter/material.dart';
import '../../../../core/api/puestito_api.dart';
import '../../../../core/theme/app_theme.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';

/// Administración de caja: apertura con fondo inicial, movimientos
/// manuales (ingreso/retiro/ajuste) y cierre con arqueo.
/// El efectivo físico y CoDi nunca se mezclan (regla del backend).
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

  Future<void> _openCash() async {
    final controller = TextEditingController();
    final amount = await showDialog<double>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Abrir caja'),
        content: TextField(
          controller: controller,
          autofocus: true,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: const InputDecoration(labelText: 'Fondo inicial en efectivo (\$)'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancelar')),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, double.tryParse(controller.text) ?? -1),
            child: const Text('Abrir'),
          ),
        ],
      ),
    );
    if (amount == null || amount < 0 || _stallId == null) return;
    try {
      await _repo.openCash(stallId: _stallId!, openingFloat: amount);
      _load();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  Future<void> _addMovement(CashSession session) async {
    String type = 'CASH_IN';
    final amountController = TextEditingController();
    final descController = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSt) => AlertDialog(
          title: const Text('Movimiento de caja'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              SegmentedButton<String>(
                segments: const [
                  ButtonSegment(value: 'CASH_IN', label: Text('Ingreso')),
                  ButtonSegment(value: 'CASH_OUT', label: Text('Retiro')),
                  ButtonSegment(value: 'ADJUSTMENT', label: Text('Ajuste')),
                ],
                selected: {type},
                onSelectionChanged: (s) => setSt(() => type = s.first),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: amountController,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: const InputDecoration(labelText: 'Monto (\$)'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: descController,
                decoration: const InputDecoration(labelText: 'Descripción'),
              ),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Guardar')),
          ],
        ),
      ),
    );
    if (ok != true) return;
    final amount = double.tryParse(amountController.text);
    if (amount == null || amount <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Monto inválido')));
      return;
    }
    try {
      await _repo.cashMovement(
        cashSessionId: session.id,
        type: type,
        amount: amount,
        description: descController.text.trim().isEmpty ? null : descController.text.trim(),
      );
      _load();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  Future<void> _closeCash(CashSession session) async {
    final controller = TextEditingController();
    final counted = await showDialog<double>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Cierre de caja'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text('Cuenta el efectivo físico y captura el total.'),
            const SizedBox(height: 12),
            TextField(
              controller: controller,
              autofocus: true,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: const InputDecoration(labelText: 'Efectivo contado (\$)'),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancelar')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: Colors.red),
            onPressed: () => Navigator.pop(ctx, double.tryParse(controller.text) ?? -1),
            child: const Text('Cerrar caja'),
          ),
        ],
      ),
    );
    if (counted == null || counted < 0) return;
    try {
      await _repo.closeCash(session.id, countedCash: counted);
      _load();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final open = _openSession;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Caja'),
        actions: [IconButton(onPressed: _load, icon: const Icon(Icons.refresh))],
      ),
      floatingActionButton: open == null
          ? FloatingActionButton.extended(
              onPressed: _openCash,
              icon: const Icon(Icons.point_of_sale),
              label: const Text('Abrir caja'),
            )
          : null,
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text(_error!))
              : ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    if (open != null) ...[
                      _OpenSessionCard(session: open),
                      const SizedBox(height: 12),
                      Row(
                        children: [
                          Expanded(
                            child: FilledButton.tonalIcon(
                              onPressed: () => _addMovement(open),
                              icon: const Icon(Icons.swap_vert),
                              label: const Text('Movimiento'),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: FilledButton.tonalIcon(
                              style: FilledButton.styleFrom(foregroundColor: Colors.red),
                              onPressed: () => _closeCash(open),
                              icon: const Icon(Icons.lock_outline),
                              label: const Text('Cerrar caja'),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 16),
                      const Text('Movimientos', style: TextStyle(fontWeight: FontWeight.w600)),
                      const SizedBox(height: 8),
                      if (open.movements.isEmpty)
                        const Text('Sin movimientos todavía')
                      else
                        ...open.movements.reversed.take(30).map((m) => _MovementTile(movement: m)),
                    ] else
                      const Center(
                        child: Padding(
                          padding: EdgeInsets.all(32),
                          child: Text('No hay caja abierta.\nUsa "Abrir caja" para iniciar el turno.'),
                        ),
                      ),
                    if (_sessions.length > 1) ...[
                      const SizedBox(height: 24),
                      const Text('Sesiones anteriores', style: TextStyle(fontWeight: FontWeight.w600)),
                      const SizedBox(height: 8),
                      ..._sessions.where((s) => s.status != 'OPEN').take(10).map(
                            (s) => Card(
                              color: isDark ? AppColors.neutral800 : AppColors.white,
                              child: ListTile(
                                title: Text('Cerrada el ${s.openedAt.length > 10 ? s.openedAt.substring(0, 10) : s.openedAt}'),
                                subtitle: Text('Apertura: \$${s.openingFloat.toStringAsFixed(2)}'),
                                trailing: const Icon(Icons.chevron_right),
                              ),
                            ),
                          ),
                    ],
                  ],
                ),
    );
  }
}

class _OpenSessionCard extends StatelessWidget {
  final CashSession session;
  const _OpenSessionCard({required this.session});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    double cashIn = 0, cashOut = 0;
    for (final m in session.movements) {
      if (m.method == 'CASH' || m.method == 'MIXED') {
        if (m.type == 'SALE' || m.type == 'CASH_IN') cashIn += m.amount;
        if (m.type == 'CASH_OUT' || m.type == 'REFUND') cashOut += m.amount;
      }
    }
    final expected = session.openingFloat + cashIn - cashOut;
    return Card(
      color: isDark ? AppColors.neutral800 : AppColors.white,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(Icons.point_of_sale, color: AppColors.primary500),
                const SizedBox(width: 8),
                const Text('Caja abierta', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                const Spacer(),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: Colors.green.withValues(alpha: 0.15),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Text('ACTIVA', style: TextStyle(color: Colors.green, fontSize: 11, fontWeight: FontWeight.w700)),
                ),
              ],
            ),
            const SizedBox(height: 12),
            _row('Fondo inicial', session.openingFloat),
            _row('Entradas de efectivo', cashIn),
            _row('Salidas de efectivo', -cashOut),
            const Divider(),
            _row('Efectivo esperado', expected, bold: true),
          ],
        ),
      ),
    );
  }

  Widget _row(String label, double value, {bool bold = false}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: TextStyle(fontWeight: bold ? FontWeight.w700 : FontWeight.w400)),
          Text(
            '\$${value.abs().toStringAsFixed(2)}${value < 0 ? ' (−)' : ''}',
            style: TextStyle(fontWeight: bold ? FontWeight.w700 : FontWeight.w500),
          ),
        ],
      ),
    );
  }
}

class _MovementTile extends StatelessWidget {
  final CashMovement movement;
  const _MovementTile({required this.movement});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final isIn = movement.type == 'SALE' || movement.type == 'CASH_IN';
    final color = isIn ? Colors.green : Colors.red;
    return Card(
      color: isDark ? AppColors.neutral800 : AppColors.white,
      margin: const EdgeInsets.only(bottom: 6),
      child: ListTile(
        dense: true,
        leading: Icon(isIn ? Icons.south_east : Icons.north_east, color: color, size: 20),
        title: Text(movement.description ?? movement.type, maxLines: 1, overflow: TextOverflow.ellipsis),
        subtitle: Text(
          '${movement.createdAt.length > 16 ? movement.createdAt.substring(0, 16) : movement.createdAt} · ${movement.method}',
          style: TextStyle(fontSize: 11, color: isDark ? AppColors.neutral400 : AppColors.neutral500),
        ),
        trailing: Text(
          '${isIn ? '+' : '-'}\$${movement.amount.toStringAsFixed(2)}',
          style: TextStyle(color: color, fontWeight: FontWeight.w700),
        ),
      ),
    );
  }
}
