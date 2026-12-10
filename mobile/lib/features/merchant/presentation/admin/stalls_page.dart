import 'package:flutter/material.dart';
import '../../data/merchant_repository.dart';

/// Gestión de puestos dentro de un mercado (requiere `stall:write` para
/// crear/editar estado; el comerciante dueño puede editar su promoción).
class StallsPage extends StatefulWidget {
  final String marketId;
  final String marketName;

  const StallsPage({super.key, required this.marketId, required this.marketName});

  @override
  State<StallsPage> createState() => _StallsPageState();
}

class _StallsPageState extends State<StallsPage> {
  final _repo = MerchantRepository();
  List<Map<String, dynamic>> _stalls = [];
  bool _loading = true;
  String? _error;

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
      final stalls = await _repo.adminStalls(widget.marketId);
      if (mounted) {
        setState(() {
          _stalls = stalls;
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

  String _statusLabel(String s) => switch (s) {
        'ACTIVE' => 'Activo',
        'INACTIVE' => 'Inactivo',
        'PENDING' => 'Pendiente',
        'SUSPENDED' => 'Suspendido',
        'BANK_VALIDATION_PENDING' => 'Validando banco',
        'BANK_VALIDATION_ERROR' => 'Error banco',
        _ => s,
      };

  Color _statusColor(String s) => switch (s) {
        'ACTIVE' => Colors.green.shade700,
        'SUSPENDED' => Colors.red.shade700,
        'BANK_VALIDATION_ERROR' => Colors.red.shade700,
        _ => Colors.orange.shade700,
      };

  Future<void> _create() async {
    final result = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (_) => const _StallFormDialog(),
    );
    if (result == null) return;
    try {
      await _repo.createStall(widget.marketId, result);
      _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
      }
    }
  }

  Future<void> _edit(Map<String, dynamic> stall) async {
    final result = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (_) => _StallFormDialog(stall: stall),
    );
    if (result == null) return;
    try {
      await _repo.updateStall(stall['id'].toString(), result);
      _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('Puestos · ${widget.marketName}')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _create,
        icon: const Icon(Icons.add_location_alt_outlined),
        label: const Text('Nuevo puesto'),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text(_error!))
              : _stalls.isEmpty
                  ? const Center(child: Text('No hay puestos en este mercado'))
                  : RefreshIndicator(
                      onRefresh: _load,
                      child: ListView.separated(
                        padding: const EdgeInsets.all(12),
                        itemCount: _stalls.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 8),
                        itemBuilder: (_, i) {
                          final s = _stalls[i];
                          final status = s['status']?.toString() ?? 'PENDING';
                          final merchant = s['merchant'] as Map<String, dynamic>?;
                          final merchantUser = merchant?['user'] as Map<String, dynamic>?;
                          final count = (s['_count'] as Map?)?['products'] as num?;
                          final promo = s['promotion']?.toString();
                          return Card(
                            child: ListTile(
                              leading: CircleAvatar(
                                backgroundColor: _statusColor(status),
                                child: Text(
                                  s['number']?.toString() ?? '?',
                                  style: const TextStyle(color: Colors.white, fontSize: 13),
                                ),
                              ),
                              title: Text(s['name']?.toString() ?? ''),
                              subtitle: Text(
                                [
                                  _statusLabel(status),
                                  if (merchantUser?['name'] != null)
                                    merchantUser!['name'].toString(),
                                  if (promo != null && promo.isNotEmpty) promo,
                                  '${count ?? 0} productos',
                                ].join(' · '),
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                              ),
                              trailing: const Icon(Icons.edit_outlined),
                              onTap: () => _edit(s),
                            ),
                          );
                        },
                      ),
                    ),
    );
  }
}

class _StallFormDialog extends StatefulWidget {
  final Map<String, dynamic>? stall;

  const _StallFormDialog({this.stall});

  @override
  State<_StallFormDialog> createState() => _StallFormDialogState();
}

class _StallFormDialogState extends State<_StallFormDialog> {
  late final _number = TextEditingController(text: widget.stall?['number']?.toString());
  late final _name = TextEditingController(text: widget.stall?['name']?.toString());
  late final _desc = TextEditingController(text: widget.stall?['description']?.toString());
  late final _zone = TextEditingController(text: widget.stall?['zone']?.toString());
  late final _promo = TextEditingController(text: widget.stall?['promotion']?.toString());
  late final _merchantEmail = TextEditingController();
  late String _status = widget.stall?['status']?.toString() ?? 'PENDING';

  @override
  void dispose() {
    _number.dispose();
    _name.dispose();
    _desc.dispose();
    _zone.dispose();
    _promo.dispose();
    _merchantEmail.dispose();
    super.dispose();
  }

  void _submit() {
    if (_name.text.trim().length < 2) return;
    Navigator.pop(context, {
      if (widget.stall == null) 'number': _number.text.trim(),
      'name': _name.text.trim(),
      if (_desc.text.trim().isNotEmpty) 'description': _desc.text.trim(),
      if (_zone.text.trim().isNotEmpty) 'zone': _zone.text.trim(),
      if (_promo.text.trim().isNotEmpty) 'promotion': _promo.text.trim(),
      if (widget.stall == null && _merchantEmail.text.trim().isNotEmpty)
        'merchantEmail': _merchantEmail.text.trim(),
      if (widget.stall != null) 'status': _status,
    });
  }

  @override
  Widget build(BuildContext context) {
    final editing = widget.stall != null;
    return AlertDialog(
      title: Text(editing ? 'Editar puesto' : 'Nuevo puesto'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (!editing)
              TextField(
                controller: _number,
                decoration: const InputDecoration(labelText: 'Número de puesto'),
                autofocus: true,
              ),
            TextField(
              controller: _name,
              decoration: const InputDecoration(labelText: 'Nombre'),
              autofocus: editing,
            ),
            TextField(
              controller: _desc,
              decoration: const InputDecoration(labelText: 'Descripción'),
              maxLines: 2,
            ),
            TextField(
              controller: _zone,
              decoration: const InputDecoration(labelText: 'Zona / ubicación'),
            ),
            TextField(
              controller: _promo,
              decoration: const InputDecoration(labelText: 'Promoción visible'),
              maxLength: 140,
            ),
            if (!editing)
              TextField(
                controller: _merchantEmail,
                decoration: const InputDecoration(
                  labelText: 'Email del comerciante (opcional)',
                  helperText: 'Vincula un usuario existente como merchant',
                ),
                keyboardType: TextInputType.emailAddress,
              ),
            if (editing)
              DropdownButtonFormField<String>(
                initialValue: _status,
                decoration: const InputDecoration(labelText: 'Estado'),
                items: const [
                  DropdownMenuItem(value: 'ACTIVE', child: Text('Activo')),
                  DropdownMenuItem(value: 'INACTIVE', child: Text('Inactivo')),
                  DropdownMenuItem(value: 'PENDING', child: Text('Pendiente')),
                  DropdownMenuItem(value: 'SUSPENDED', child: Text('Suspendido')),
                  DropdownMenuItem(
                      value: 'BANK_VALIDATION_PENDING', child: Text('Validando banco')),
                  DropdownMenuItem(
                      value: 'BANK_VALIDATION_ERROR', child: Text('Error banco')),
                ],
                onChanged: (v) => setState(() => _status = v ?? 'PENDING'),
              ),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancelar')),
        FilledButton(onPressed: _submit, child: Text(editing ? 'Guardar' : 'Crear')),
      ],
    );
  }
}
