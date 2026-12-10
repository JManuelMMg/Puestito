import 'dart:async';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../../../../core/theme/app_theme.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';

/// Marketplace para compradores: explorar mercados, puestos, buscar
/// productos y crear pedidos de recolección (el pago se realiza en el
/// mercado al recoger — no hay cobro en línea).
/// Usa solo endpoints públicos de /api/v1.
class MarketplacePage extends StatefulWidget {
  const MarketplacePage({super.key});

  @override
  State<MarketplacePage> createState() => _MarketplacePageState();
}

class _MarketplacePageState extends State<MarketplacePage> {
  final _repo = MerchantRepository();
  final _searchController = TextEditingController();
  Timer? _debounce;

  List<StorefrontMarket> _markets = [];
  StorefrontMarket? _selectedMarket;
  List<StorefrontStall> _stalls = [];
  List<PublicProduct> _products = [];
  final _orderCart = <String, _OrderLine>{};
  String? _orderStallId;
  String? _orderStallLabel;

  bool _loadingMarkets = true;
  bool _loadingProducts = false;
  bool _hasSearched = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadMarkets();
  }

  @override
  void dispose() {
    _searchController.dispose();
    _debounce?.cancel();
    super.dispose();
  }

  Future<void> _loadMarkets() async {
    setState(() {
      _loadingMarkets = true;
      _error = null;
    });
    try {
      final markets = await _repo.storefrontMarkets();
      if (mounted) setState(() => _markets = markets);
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loadingMarkets = false);
    }
  }

  Future<void> _selectMarket(StorefrontMarket market) async {
    setState(() {
      _selectedMarket = market;
      _stalls = [];
      _products = [];
      _hasSearched = false;
      _orderCart.clear();
    });
    try {
      final stalls = await _repo.marketStalls(market.id);
      if (mounted) setState(() => _stalls = stalls);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  void _onSearchChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () => _search(value.trim()));
  }

  Future<void> _search(String q) async {
    if (q.length < 2) {
      setState(() {
        _products = [];
        _hasSearched = false;
      });
      return;
    }
    setState(() {
      _loadingProducts = true;
      _hasSearched = true;
    });
    try {
      final products = await _repo.searchProducts(
        q: q,
        marketId: _selectedMarket?.id,
      );
      if (mounted) setState(() => _products = products);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => _loadingProducts = false);
    }
  }

  void _addToOrder(PublicProduct p) {
    if (_selectedMarket == null) return;
    if (_orderStallId != null && _orderStallId != p.stallId) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Tu pedido es de otro puesto. Termina o cancela el pedido actual.')),
      );
      return;
    }
    setState(() {
      _orderStallId = p.stallId;
      _orderStallLabel = 'Puesto ${p.stallNumber} · ${p.stallName}';
      final line = _orderCart[p.id];
      if (line == null) {
        _orderCart[p.id] = _OrderLine(product: p, quantity: 1);
      } else {
        line.quantity += 1;
      }
    });
  }

  void _changeQty(String productId, int delta) {
    setState(() {
      final line = _orderCart[productId];
      if (line == null) return;
      line.quantity += delta;
      if (line.quantity <= 0) _orderCart.remove(productId);
      if (_orderCart.isEmpty) {
        _orderStallId = null;
        _orderStallLabel = null;
      }
    });
  }

  double get _orderTotal => _orderCart.values.fold(
        0,
        (a, l) => a + l.product.price * l.quantity,
      );

  Future<void> _submitOrder() async {
    if (_orderCart.isEmpty || _orderStallId == null) return;
    final nameController = TextEditingController();
    final phoneController = TextEditingController();
    final notesController = TextEditingController();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Confirmar pedido'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text('$_orderStallLabel\nTotal estimado: \$${_orderTotal.toStringAsFixed(2)}'),
            const SizedBox(height: 12),
            TextField(
              controller: nameController,
              decoration: const InputDecoration(labelText: 'Tu nombre', border: OutlineInputBorder()),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: phoneController,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(labelText: 'Teléfono (opcional)', border: OutlineInputBorder()),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: notesController,
              decoration: const InputDecoration(labelText: 'Notas (opcional)', border: OutlineInputBorder()),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Enviar pedido')),
        ],
      ),
    );
    if (confirmed != true) return;

    try {
      final order = await _repo.createOrder(
        stallId: _orderStallId!,
        items: _orderCart.values
            .map((l) => {'productId': l.product.id, 'quantity': l.quantity})
            .toList(),
        customerName: nameController.text.trim().isEmpty ? null : nameController.text.trim(),
        customerPhone: phoneController.text.trim().isEmpty ? null : phoneController.text.trim(),
        notes: notesController.text.trim().isEmpty ? null : notesController.text.trim(),
      );
      if (!mounted) return;
      _orderCart.clear();
      _orderStallId = null;
      _orderStallLabel = null;
      setState(() {});
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Pedido ${order['number']} enviado. Paga al recoger en el puesto.')),
      );
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      appBar: AppBar(
        title: Text(_selectedMarket?.name ?? 'Mercado'),
        leading: _selectedMarket != null
            ? IconButton(
                icon: const Icon(Icons.arrow_back),
                onPressed: () => setState(() {
                  _selectedMarket = null;
                  _stalls = [];
                  _products = [];
                  _orderCart.clear();
                }),
              )
            : null,
      ),
      body: _loadingMarkets
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text(_error!))
              : _selectedMarket == null
                  ? _buildMarketsList(isDark)
                  : _buildMarketDetail(isDark),
      bottomNavigationBar: _orderCart.isNotEmpty
          ? SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                child: FilledButton.icon(
                  onPressed: _submitOrder,
                  icon: const Icon(Icons.shopping_bag_outlined),
                  label: Text(
                    'Pedir · \$${_orderTotal.toStringAsFixed(2)}',
                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                  ),
                  style: FilledButton.styleFrom(
                    backgroundColor: AppColors.primary500,
                    padding: const EdgeInsets.symmetric(vertical: 16),
                  ),
                ),
              ),
            )
          : null,
    );
  }

  Widget _buildMarketsList(bool isDark) {
    if (_markets.isEmpty) {
      return const Center(child: Text('No hay mercados disponibles'));
    }
    return RefreshIndicator(
      onRefresh: _loadMarkets,
      child: ListView.separated(
        padding: const EdgeInsets.all(16),
        itemCount: _markets.length,
        separatorBuilder: (_, _) => const SizedBox(height: 12),
        itemBuilder: (_, i) {
          final m = _markets[i];
          return Card(
            color: isDark ? AppColors.neutral800 : AppColors.white,
            child: ListTile(
              leading: ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: m.imageUrl != null && m.imageUrl!.isNotEmpty
                    ? CachedNetworkImage(
                        imageUrl: m.imageUrl!,
                        width: 52,
                        height: 52,
                        fit: BoxFit.cover,
                        errorWidget: (_, _, _) => _marketIcon(),
                      )
                    : _marketIcon(),
              ),
              title: Text(m.name, style: const TextStyle(fontWeight: FontWeight.w700)),
              subtitle: Text(
                '${m.activeStalls} puestos${m.address != null ? ' · ${m.address}' : ''}',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => _selectMarket(m),
            ),
          );
        },
      ),
    );
  }

  Widget _marketIcon() => Container(
        width: 52,
        height: 52,
        color: AppColors.primary500.withValues(alpha: 0.1),
        child: const Icon(Icons.storefront, color: AppColors.primary500),
      );

  Widget _buildMarketDetail(bool isDark) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
          child: TextField(
            controller: _searchController,
            onChanged: _onSearchChanged,
            decoration: InputDecoration(
              hintText: 'Buscar productos en ${_selectedMarket!.name}…',
              prefixIcon: const Icon(Icons.search),
              filled: true,
              fillColor: isDark ? AppColors.neutral800 : AppColors.white,
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide.none),
            ),
          ),
        ),
        if (_orderStallLabel != null)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Chip(
              avatar: const Icon(Icons.shopping_bag_outlined, size: 18),
              label: Text('Pedido: $_orderStallLabel'),
              onDeleted: () => setState(() {
                _orderCart.clear();
                _orderStallId = null;
                _orderStallLabel = null;
              }),
            ),
          ),
        if (_stalls.isNotEmpty && !_hasSearched)
          SizedBox(
            height: 44,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              children: _stalls.map((s) {
                return Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ActionChip(
                    avatar: const Icon(Icons.storefront, size: 16),
                    label: Text('Puesto ${s.number}'),
                    onPressed: () {
                      _searchController.text = '';
                      setState(() {
                        _hasSearched = false;
                        _products = [];
                      });
                      _search(s.name);
                    },
                  ),
                );
              }).toList(),
            ),
          ),
        Expanded(
          child: _loadingProducts
              ? const Center(child: CircularProgressIndicator())
              : !_hasSearched
                  ? Center(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.search, size: 48, color: Colors.grey[400]),
                          const SizedBox(height: 8),
                          Text(
                            'Busca productos o explora los puestos',
                            style: TextStyle(color: Colors.grey[600]),
                          ),
                        ],
                      ),
                    )
                  : _products.isEmpty
                      ? const Center(child: Text('Sin resultados'))
                      : ListView.separated(
                          padding: const EdgeInsets.all(16),
                          itemCount: _products.length,
                          separatorBuilder: (_, _) => const SizedBox(height: 8),
                          itemBuilder: (_, i) => _PublicProductTile(
                            product: _products[i],
                            inCart: _orderCart[_products[i].id]?.quantity ?? 0,
                            canAdd: _orderStallId == null || _orderStallId == _products[i].stallId,
                            onAdd: () => _addToOrder(_products[i]),
                            onChangeQty: (d) => _changeQty(_products[i].id, d),
                          ),
                        ),
        ),
      ],
    );
  }
}

class _OrderLine {
  final PublicProduct product;
  int quantity;
  _OrderLine({required this.product, required this.quantity});
}

class _PublicProductTile extends StatelessWidget {
  final PublicProduct product;
  final int inCart;
  final bool canAdd;
  final VoidCallback onAdd;
  final ValueChanged<int> onChangeQty;

  const _PublicProductTile({
    required this.product,
    required this.inCart,
    required this.canAdd,
    required this.onAdd,
    required this.onChangeQty,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final hasPromo = product.promoPrice != null && product.promoPrice! < product.price;

    return Card(
      color: isDark ? AppColors.neutral800 : AppColors.white,
      child: ListTile(
        leading: ClipRRect(
          borderRadius: BorderRadius.circular(8),
          child: product.imageUrl != null && product.imageUrl!.isNotEmpty
              ? CachedNetworkImage(
                  imageUrl: product.imageUrl!,
                  width: 44,
                  height: 44,
                  fit: BoxFit.cover,
                  errorWidget: (_, _, _) => _icon(),
                )
              : _icon(),
        ),
        title: Text(product.name, maxLines: 1, overflow: TextOverflow.ellipsis),
        subtitle: Text(
          'Puesto ${product.stallNumber} · '
          '\$${(hasPromo ? product.promoPrice! : product.price).toStringAsFixed(2)}'
          '${hasPromo ? ' (antes \$${product.price.toStringAsFixed(2)})' : ''}'
          ' / ${product.unitLabel}'
          '${product.stallRating != null ? ' · ★${product.stallRating}' : ''}',
          style: TextStyle(fontSize: 12, color: isDark ? AppColors.neutral400 : AppColors.neutral500),
        ),
        trailing: inCart > 0
            ? Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  IconButton(
                    icon: const Icon(Icons.remove_circle_outline),
                    onPressed: () => onChangeQty(-1),
                  ),
                  Text('$inCart', style: const TextStyle(fontWeight: FontWeight.w700)),
                  IconButton(
                    icon: const Icon(Icons.add_circle_outline, color: AppColors.primary500),
                    onPressed: () => onChangeQty(1),
                  ),
                ],
              )
            : IconButton(
                icon: Icon(Icons.add_shopping_cart, color: canAdd ? AppColors.primary500 : Colors.grey),
                onPressed: canAdd ? onAdd : null,
              ),
      ),
    );
  }

  Widget _icon() => Container(
        width: 44,
        height: 44,
        color: AppColors.primary500.withValues(alpha: 0.1),
        child: const Icon(Icons.inventory_2_outlined, color: AppColors.primary500, size: 22),
      );
}
