import 'package:flutter/material.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';

/// Analítica de ventas (requiere permiso `analytics:read`).
/// Muestra totales, ventas por día, desglose por método de pago
/// y productos más vendidos — todo con datos reales del backend.
class AnalyticsPage extends StatefulWidget {
  const AnalyticsPage({super.key});

  @override
  State<AnalyticsPage> createState() => _AnalyticsPageState();
}

class _AnalyticsPageState extends State<AnalyticsPage> {
  final _repo = MerchantRepository();
  final _questionController = TextEditingController();
  final List<({String question, String answer})> _qa = [];
  Map<String, dynamic>? _data;
  int _days = 30;
  bool _loading = true;
  bool _asking = false;
  String? _error;

  @override
  void dispose() {
    _questionController.dispose();
    super.dispose();
  }

  Future<void> _ask() async {
    final q = _questionController.text.trim();
    if (q.length < 3 || _asking) return;
    setState(() => _asking = true);
    try {
      final answer = await _repo.askIntelligence(q);
      if (mounted) {
        setState(() {
          _qa.insert(0, (question: q, answer: answer));
          if (_qa.length > 5) _qa.removeLast();
        });
        _questionController.clear();
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('No se pudo responder: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _asking = false);
    }
  }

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
      final to = DateTime.now();
      final from = to.subtract(Duration(days: _days));
      final data = await _repo.analytics(from: from, to: to);
      if (mounted) {
        setState(() {
          _data = data;
          _loading = false;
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

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final totals = _data?['totals'] as Map<String, dynamic>?;
    final byDay = (_data?['byDay'] as List? ?? []).whereType<Map<String, dynamic>>().toList();
    final byMethod = (_data?['byMethod'] as List? ?? []).whereType<Map<String, dynamic>>().toList();
    final topProducts = (_data?['topProducts'] as List? ?? []).whereType<Map<String, dynamic>>().toList();

    return Scaffold(
      backgroundColor: p.bgCanvas,
      appBar: AppBar(
        backgroundColor: p.bgCanvas,
        title: Text('Reportes', style: PuestitoText.title2(context)),
        actions: [
          DropdownButton<int>(
            value: _days,
            underline: const SizedBox(),
            items: const [7, 30, 90]
                .map((d) => DropdownMenuItem(value: d, child: Text('$d días')))
                .toList(),
            onChanged: (v) {
              if (v != null) {
                setState(() => _days = v);
                _load();
              }
            },
          ),
          IconButton(onPressed: _load, icon: const Icon(Icons.refresh)),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text(_error!))
              : ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    _AssistantCard(
                      controller: _questionController,
                      asking: _asking,
                      qa: _qa,
                      onAsk: _ask,
                    ),
                    const SizedBox(height: 16),
                    _SummaryRow(totals: totals),
                    const SizedBox(height: 16),
                    _SectionTitle('Ventas por día', isDark: isDark),
                    const SizedBox(height: 8),
                    if (byDay.isEmpty)
                      const Text('Sin ventas en el periodo')
                    else
                      ...byDay.reversed.take(14).map(
                            (d) => _DayTile(day: d['day']?.toString() ?? '', total: toDouble(d['total']), count: (d['count'] as num?)?.toInt() ?? 0),
                          ),
                    const SizedBox(height: 16),
                    _SectionTitle('Por método de pago', isDark: isDark),
                    const SizedBox(height: 8),
                    ...byMethod.map(
                      (m) => _MethodTile(
                        method: m['method']?.toString() ?? '',
                        total: toDouble(m['total']),
                        count: (m['count'] as num?)?.toInt() ?? 0,
                      ),
                    ),
                    const SizedBox(height: 16),
                    _SectionTitle('Productos más vendidos', isDark: isDark),
                    const SizedBox(height: 8),
                    if (topProducts.isEmpty)
                      const Text('Sin datos')
                    else
                      ...topProducts.map(
                        (p) => ListTile(
                          dense: true,
                          contentPadding: EdgeInsets.zero,
                          title: Text(p['name']?.toString() ?? '', maxLines: 1, overflow: TextOverflow.ellipsis),
                          subtitle: Text('${p['quantity']} uds'),
                          trailing: Text('\$${toDouble(p['total']).toStringAsFixed(2)}',
                              style: const TextStyle(fontWeight: FontWeight.w700)),
                        ),
                      ),
                  ],
                ),
    );
  }
}

class _AssistantCard extends StatelessWidget {
  final TextEditingController controller;
  final bool asking;
  final List<({String question, String answer})> qa;
  final VoidCallback onAsk;

  const _AssistantCard({
    required this.controller,
    required this.asking,
    required this.qa,
    required this.onAsk,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Card(
      color: isDark ? AppColors.neutral800 : AppColors.white,
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(Icons.smart_toy_outlined, size: 18),
                const SizedBox(width: 8),
                const Expanded(
                  child: Text(
                    'Asistente de ventas',
                    style: TextStyle(fontWeight: FontWeight.w600),
                  ),
                ),
                IconButton(
                  onPressed: asking ? null : onAsk,
                  icon: asking
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.send, size: 20),
                  tooltip: 'Preguntar',
                ),
              ],
            ),
            TextField(
              controller: controller,
              decoration: const InputDecoration(
                hintText: '¿Cuánto vendí hoy? ¿Qué producto se vende más?',
                isDense: true,
                border: OutlineInputBorder(),
              ),
              onSubmitted: (_) => onAsk(),
              minLines: 1,
              maxLines: 3,
            ),
            if (qa.isNotEmpty) ...[
              const SizedBox(height: 12),
              for (final item in qa) ...[
                Text(
                  item.question,
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 2),
                Text(item.answer, style: const TextStyle(fontSize: 13)),
                const SizedBox(height: 10),
              ],
            ],
          ],
        ),
      ),
    );
  }
}

class _SummaryRow extends StatelessWidget {
  final Map<String, dynamic>? totals;
  const _SummaryRow({required this.totals});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        _Kpi(label: 'Ingresos', value: '\$${toDouble(totals?['revenue']).toStringAsFixed(2)}'),
        _Kpi(label: 'Ventas', value: '${(totals?['salesCount'] as num?)?.toInt() ?? 0}'),
        _Kpi(label: 'Ticket prom.', value: '\$${toDouble(totals?['avgTicket']).toStringAsFixed(2)}'),
      ],
    );
  }
}

class _Kpi extends StatelessWidget {
  final String label;
  final String value;
  const _Kpi({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            children: [
              Text(value, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
              const SizedBox(height: 4),
              Text(label, style: const TextStyle(fontSize: 11, color: Colors.grey)),
            ],
          ),
        ),
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  final String text;
  final bool isDark;
  const _SectionTitle(this.text, {required this.isDark});

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 8, bottom: 4),
        child: Text(text, style: TextStyle(fontWeight: FontWeight.w600, fontSize: 15,
            color: isDark ? AppColors.neutral200 : AppColors.neutral800)),
      );
}

class _DayTile extends StatelessWidget {
  final String day;
  final double total;
  final int count;
  const _DayTile({required this.day, required this.total, required this.count});

  @override
  Widget build(BuildContext context) {
    return ListTile(
      dense: true,
      contentPadding: EdgeInsets.zero,
      title: Text(day),
      subtitle: Text('$count ventas'),
      trailing: Text('\$${total.toStringAsFixed(2)}', style: const TextStyle(fontWeight: FontWeight.w600)),
    );
  }
}

class _MethodTile extends StatelessWidget {
  final String method;
  final double total;
  final int count;
  const _MethodTile({required this.method, required this.total, required this.count});

  String get _label => switch (method) {
        'CASH' => 'Efectivo',
        'CODI' => 'CoDi',
        'CARD' => 'Tarjeta',
        'MIXED' => 'Mixto',
        _ => method,
      };

  @override
  Widget build(BuildContext context) {
    return ListTile(
      dense: true,
      contentPadding: EdgeInsets.zero,
      leading: Icon(_icon(), size: 20),
      title: Text(_label),
      subtitle: Text('$count pagos'),
      trailing: Text('\$${total.toStringAsFixed(2)}', style: const TextStyle(fontWeight: FontWeight.w600)),
    );
  }

  IconData _icon() => switch (method) {
        'CASH' => Icons.payments_outlined,
        'CODI' => Icons.qr_code_2,
        'CARD' => Icons.credit_card,
        _ => Icons.call_split,
      };
}
