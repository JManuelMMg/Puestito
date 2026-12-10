import 'package:flutter/material.dart';
import '../../data/merchant_repository.dart';
import 'stalls_page.dart';

/// Administración de mercados (requiere `market:read`/`market:write`).
/// Lista los mercados visibles para el usuario y permite crearlos y
/// editarlos. Al tocar un mercado se gestionan sus puestos.
class MarketsPage extends StatefulWidget {
  const MarketsPage({super.key});

  @override
  State<MarketsPage> createState() => _MarketsPageState();
}

class _MarketsPageState extends State<MarketsPage> {
  final _repo = MerchantRepository();
  List<Map<String, dynamic>> _markets = [];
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
      final markets = await _repo.markets();
      if (mounted) {
        setState(() {
          _markets = markets;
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

  Future<void> _create() async {
    final orgs = await _repo.organizations();
    if (!mounted) return;
    if (orgs.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('No tienes organizaciones para crear un mercado')),
      );
      return;
    }
    final result = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (_) => _MarketFormDialog(orgs: orgs),
    );
    if (result != null) {
      try {
        await _repo.createMarket(result);
        _load();
      } catch (e) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
        }
      }
    }
  }

  Future<void> _edit(Map<String, dynamic> market) async {
    final result = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (_) => _MarketFormDialog(market: market),
    );
    if (result != null) {
      try {
        await _repo.updateMarket(market['id'].toString(), result);
        _load();
      } catch (e) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
        }
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Mercados')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _create,
        icon: const Icon(Icons.add_business_outlined),
        label: const Text('Nuevo mercado'),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text(_error!))
              : _markets.isEmpty
                  ? const Center(child: Text('No hay mercados'))
                  : RefreshIndicator(
                      onRefresh: _load,
                      child: ListView.separated(
                        padding: const EdgeInsets.all(12),
                        itemCount: _markets.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 8),
                        itemBuilder: (_, i) {
                          final m = _markets[i];
                          final org = m['organization'] as Map<String, dynamic>?;
                          final count = (m['_count'] as Map?)?['stalls'] as num?;
                          final status = m['status']?.toString() ?? 'ACTIVE';
                          return Card(
                            child: ListTile(
                              leading: CircleAvatar(
                                backgroundColor: status == 'ACTIVE'
                                    ? Colors.green.shade700
                                    : Colors.orange.shade700,
                                child: Text(
                                  status == 'ACTIVE' ? '✓' : '!',
                                  style: const TextStyle(color: Colors.white, fontSize: 16),
                                ),
                              ),
                              title: Text(m['name']?.toString() ?? ''),
                              subtitle: Text(
                                [
                                  org?['name']?.toString(),
                                  if (m['address'] != null) m['address'].toString(),
                                  '${count ?? 0} puestos',
                                ].whereType<String>().join(' · '),
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                              ),
                              trailing: const Icon(Icons.chevron_right),
                              onTap: () {
                                Navigator.push(
                                  context,
                                  MaterialPageRoute(
                                    builder: (_) => StallsPage(
                                      marketId: m['id'].toString(),
                                      marketName: m['name']?.toString() ?? 'Mercado',
                                    ),
                                  ),
                                );
                              },
                              onLongPress: () => _edit(m),
                            ),
                          );
                        },
                      ),
                    ),
    );
  }
}

class _MarketFormDialog extends StatefulWidget {
  final List<Map<String, dynamic>> orgs;
  final Map<String, dynamic>? market;

  const _MarketFormDialog({this.orgs = const [], this.market});

  @override
  State<_MarketFormDialog> createState() => _MarketFormDialogState();
}

class _MarketFormDialogState extends State<_MarketFormDialog> {
  late final _name = TextEditingController(text: widget.market?['name']?.toString());
  late final _desc = TextEditingController(text: widget.market?['description']?.toString());
  late final _address = TextEditingController(text: widget.market?['address']?.toString());
  late String? _orgId = widget.market?['organizationId']?.toString() ??
      (widget.orgs.isNotEmpty ? widget.orgs.first['id'].toString() : null);
  late String _status = widget.market?['status']?.toString() ?? 'ACTIVE';

  @override
  void dispose() {
    _name.dispose();
    _desc.dispose();
    _address.dispose();
    super.dispose();
  }

  void _submit() {
    if (_name.text.trim().length < 2) return;
    Navigator.pop(context, {
      if (widget.market == null) 'organizationId': _orgId,
      'name': _name.text.trim(),
      if (_desc.text.trim().isNotEmpty) 'description': _desc.text.trim(),
      if (_address.text.trim().isNotEmpty) 'address': _address.text.trim(),
      if (widget.market != null) 'status': _status,
    });
  }

  @override
  Widget build(BuildContext context) {
    final editing = widget.market != null;
    return AlertDialog(
      title: Text(editing ? 'Editar mercado' : 'Nuevo mercado'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (!editing)
              DropdownButtonFormField<String>(
                initialValue: _orgId,
                decoration: const InputDecoration(labelText: 'Organización'),
                items: widget.orgs
                    .map((o) => DropdownMenuItem(
                          value: o['id'].toString(),
                          child: Text(o['name']?.toString() ?? ''),
                        ))
                    .toList(),
                onChanged: (v) => setState(() => _orgId = v),
              ),
            TextField(
              controller: _name,
              decoration: const InputDecoration(labelText: 'Nombre'),
              autofocus: true,
            ),
            TextField(
              controller: _address,
              decoration: const InputDecoration(labelText: 'Dirección'),
            ),
            TextField(
              controller: _desc,
              decoration: const InputDecoration(labelText: 'Descripción'),
              maxLines: 2,
            ),
            if (editing)
              DropdownButtonFormField<String>(
                initialValue: _status,
                decoration: const InputDecoration(labelText: 'Estado'),
                items: const [
                  DropdownMenuItem(value: 'ACTIVE', child: Text('Activo')),
                  DropdownMenuItem(value: 'PENDING', child: Text('Pendiente')),
                  DropdownMenuItem(value: 'SUSPENDED', child: Text('Suspendido')),
                ],
                onChanged: (v) => setState(() => _status = v ?? 'ACTIVE'),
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
