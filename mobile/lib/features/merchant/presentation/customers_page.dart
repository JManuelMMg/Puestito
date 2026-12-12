import 'package:flutter/material.dart';
import '../../../../core/api/puestito_api.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_ui.dart';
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
    final p = PuestitoPalette.of(context);
    final canWrite = _user?.hasPermission('sale:write') ?? false;

    return Scaffold(
      backgroundColor: p.bgCanvas,
      floatingActionButton: canWrite
          ? FloatingActionButton.extended(
              backgroundColor: p.brandTerracota,
              foregroundColor: p.onBrand,
              onPressed: _addCustomer,
              icon: const Icon(Icons.person_add_alt_1_rounded),
              label: const Text('Nuevo'),
            )
          : null,
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Padding(
              padding: EdgeInsets.fromLTRB(20, 8, 20, 0),
              child: PuestitoTopBar(),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Clientes', style: PuestitoText.largeTitle(context)),
                  const SizedBox(height: 12),
                  PuestitoSearchField(
                    controller: _searchController,
                    hintText: 'Buscar cliente…',
                    onSubmitted: (v) =>
                        _load(q: v.trim().isEmpty ? null : v.trim()),
                  ),
                ],
              ),
            ),
            Expanded(
              child: _loading
                  ? const Center(child: CircularProgressIndicator())
                  : _error != null
                      ? PuestitoStateView(
                          title: 'Error al cargar clientes',
                          subtitle: _error!,
                          primaryActionLabel: 'Reintentar',
                          onPrimaryAction: _load,
                        )
                      : _customers.isEmpty
                          ? const PuestitoStateView(
                              title: 'Sin clientes',
                              subtitle:
                                  'Agrega clientes frecuentes de tu puesto.',
                            )
                          : ListView.separated(
                              padding:
                                  const EdgeInsets.fromLTRB(20, 6, 20, 90),
                              itemCount: _customers.length,
                              separatorBuilder: (_, _) =>
                                  const SizedBox(height: 8),
                            itemBuilder: (_, i) =>
                                _CustomerTile(customer: _customers[i]),
                          ),
            ),
          ],
        ),
      ),
    );
  }
}

class _CustomerTile extends StatelessWidget {
  final Map<String, dynamic> customer;

  const _CustomerTile({required this.customer});

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final name = customer['name']?.toString() ?? '';
    final phone = customer['phone']?.toString();
    final notes = customer['notes']?.toString();
    final count = customer['_count'];
    final sales = count is Map ? count['sales'] : null;

    return PuestitoCard(
      padding: EdgeInsets.zero,
      child: ListTile(
        leading: CircleAvatar(
          backgroundColor: p.fillTerracotaTint,
          child: Text(
            name.isNotEmpty ? name[0].toUpperCase() : '?',
            style: PuestitoText.headline(context, color: p.brandTerracota),
          ),
        ),
        title: Text(name,
            style: PuestitoText.headline(context),
            maxLines: 1,
            overflow: TextOverflow.ellipsis),
        subtitle: Text(
          [
            if (phone != null && phone.isNotEmpty) phone,
            if (notes != null && notes.isNotEmpty) notes,
            if (sales is int) '$sales ${sales == 1 ? 'venta' : 'ventas'}',
          ].join(' · '),
          style: PuestitoText.footnote(context),
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
        ),
      ),
    );
  }
}
