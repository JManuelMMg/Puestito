import 'package:flutter/material.dart';
import '../../../../core/api/puestito_api.dart';
import '../../../../core/theme/app_theme.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';

/// Clientes del puesto: listado, búsqueda y alta manual.
/// GET/POST /api/v1/customers — la escritura requiere `sale:write`.
class CustomersPage extends StatefulWidget {
  const CustomersPage({super.key});

  @override
  State<CustomersPage> createState() => _CustomersPageState();
}

class _CustomersPageState extends State<CustomersPage> {
  final _repo = MerchantRepository();
  final _searchController = TextEditingController();
  List<Map<String, dynamic>> _customers = [];
  List<StallInfo> _stalls = [];
  PuestitoUser? _user;
  String? _stallId;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _init();
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _init() async {
    try {
      final userJson = await PuestitoApi.currentUser();
      if (userJson != null) _user = PuestitoUser.fromJson(userJson);
      final dash = await _repo.dashboard();
      _stalls = dash.stalls;
      var selected = await PuestitoApi.selectedStallId();
      if (selected == null || !_stalls.any((s) => s.id == selected)) {
        selected = _stalls.isNotEmpty ? _stalls.first.id : null;
        if (selected != null) await PuestitoApi.selectStall(selected);
      }
      _stallId = selected;
      await _load();
    } catch (e) {
      _error = e.toString();
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _load({String? q}) async {
    if (_stallId == null) return;
    setState(() => _loading = true);
    try {
      final customers = await _repo.customers(stallId: _stallId, q: q);
      if (mounted) {
        setState(() {
          _customers = customers;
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

  Future<void> _addCustomer() async {
    final stallId = _stallId;
    if (stallId == null) return;

    final nameController = TextEditingController();
    final phoneController = TextEditingController();
    final notesController = TextEditingController();
    final formKey = GlobalKey<FormState>();

    final created = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Nuevo cliente'),
        content: Form(
          key: formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextFormField(
                controller: nameController,
                decoration: const InputDecoration(labelText: 'Nombre *'),
                textCapitalization: TextCapitalization.words,
                validator: (v) =>
                    (v == null || v.trim().isEmpty) ? 'Requerido' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: phoneController,
                decoration: const InputDecoration(labelText: 'Teléfono'),
                keyboardType: TextInputType.phone,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: notesController,
                decoration: const InputDecoration(labelText: 'Notas'),
                maxLines: 2,
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Cancelar'),
          ),
          FilledButton(
            onPressed: () async {
              if (!(formKey.currentState?.validate() ?? false)) return;
              try {
                await _repo.createCustomer(
                  stallId: stallId,
                  name: nameController.text.trim(),
                  phone: phoneController.text.trim(),
                  notes: notesController.text.trim(),
                );
                if (dialogContext.mounted) {
                  Navigator.of(dialogContext).pop(true);
                }
              } catch (e) {
                if (dialogContext.mounted) {
                  ScaffoldMessenger.of(dialogContext).showSnackBar(
                    SnackBar(content: Text('No se pudo guardar: $e')),
                  );
                }
              }
            },
            child: const Text('Guardar'),
          ),
        ],
      ),
    );

    nameController.dispose();
    phoneController.dispose();
    notesController.dispose();

    if (created == true) _load();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final canWrite = _user?.hasPermission('sale:write') ?? false;

    return Scaffold(
      appBar: AppBar(title: const Text('Clientes')),
      floatingActionButton: canWrite
          ? FloatingActionButton.extended(
              onPressed: _addCustomer,
              icon: const Icon(Icons.person_add_alt),
              label: const Text('Nuevo'),
            )
          : null,
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
            child: Row(
              children: [
                if (_stalls.length > 1)
                  Expanded(
                    flex: 2,
                    child: DropdownButtonFormField<String>(
                      initialValue: _stallId,
                      decoration: const InputDecoration(
                        labelText: 'Puesto',
                        border: OutlineInputBorder(),
                        isDense: true,
                      ),
                      items: _stalls
                          .map((s) => DropdownMenuItem(value: s.id, child: Text(s.label)))
                          .toList(),
                      onChanged: (v) async {
                        if (v == null) return;
                        await PuestitoApi.selectStall(v);
                        setState(() => _stallId = v);
                        _load();
                      },
                    ),
                  ),
                if (_stalls.length > 1) const SizedBox(width: 12),
                Expanded(
                  flex: 3,
                  child: TextField(
                    controller: _searchController,
                    decoration: InputDecoration(
                      hintText: 'Buscar…',
                      prefixIcon: const Icon(Icons.search),
                      filled: true,
                      fillColor: isDark ? AppColors.neutral800 : AppColors.white,
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide.none),
                      isDense: true,
                      contentPadding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                    onSubmitted: (v) => _load(q: v.trim().isEmpty ? null : v.trim()),
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _error != null
                    ? Center(child: Text(_error!))
                    : _customers.isEmpty
                        ? const Center(child: Text('Sin clientes'))
                        : ListView.separated(
                            padding: const EdgeInsets.fromLTRB(16, 0, 16, 90),
                            itemCount: _customers.length,
                            separatorBuilder: (_, _) => const SizedBox(height: 8),
                            itemBuilder: (_, i) => _CustomerTile(customer: _customers[i]),
                          ),
          ),
        ],
      ),
    );
  }
}

class _CustomerTile extends StatelessWidget {
  final Map<String, dynamic> customer;

  const _CustomerTile({required this.customer});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final name = customer['name']?.toString() ?? '';
    final phone = customer['phone']?.toString();
    final notes = customer['notes']?.toString();
    final count = customer['_count'];
    final sales = count is Map ? count['sales'] : null;

    return Card(
      color: isDark ? AppColors.neutral800 : AppColors.white,
      child: ListTile(
        leading: CircleAvatar(
          backgroundColor: AppColors.primary500.withValues(alpha: 0.15),
          child: Text(
            name.isNotEmpty ? name[0].toUpperCase() : '?',
            style: const TextStyle(color: AppColors.primary500),
          ),
        ),
        title: Text(name, maxLines: 1, overflow: TextOverflow.ellipsis),
        subtitle: Text(
          [
            if (phone != null && phone.isNotEmpty) phone,
            if (notes != null && notes.isNotEmpty) notes,
            if (sales is int) '$sales ${sales == 1 ? 'venta' : 'ventas'}',
          ].join(' · '),
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
        ),
      ),
    );
  }
}
