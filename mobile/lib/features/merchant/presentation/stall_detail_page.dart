import 'package:flutter/material.dart';
import '../../../../core/constants/asset_constants.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_form_field.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';

/// Detalle de puesto y Reseñas — Figma `72:96`, `80:158`, `80:209`.
class StallDetailPage extends StatefulWidget {
  final StorefrontStall stall;
  final String marketName;

  const StallDetailPage({
    super.key,
    required this.stall,
    required this.marketName,
  });

  @override
  State<StallDetailPage> createState() => _StallDetailPageState();
}

class _StallDetailPageState extends State<StallDetailPage> {
  final _repo = MerchantRepository();
  bool _loadingReviews = true;
  double? _avgRating;
  int _reviewCount = 0;
  List<Map<String, dynamic>> _reviews = [];
  bool _favorite = false;

  @override
  void initState() {
    super.initState();
    _avgRating = widget.stall.rating;
    _reviewCount = widget.stall.reviewCount ?? 0;
    _loadReviews();
  }

  Future<void> _loadReviews() async {
    setState(() => _loadingReviews = true);
    try {
      final res = await _repo.stallReviews(widget.stall.id);
      if (!mounted) return;
      setState(() {
        _avgRating = res['average'] != null ? toDouble(res['average']) : _avgRating;
        _reviewCount = (res['count'] as num?)?.toInt() ?? _reviewCount;
        _reviews = (res['reviews'] as List? ?? [])
            .whereType<Map<String, dynamic>>()
            .toList();
        _loadingReviews = false;
      });
    } catch (_) {
      if (mounted) setState(() => _loadingReviews = false);
    }
  }

  Future<void> _writeReview() async {
    final p = PuestitoPalette.of(context);
    int stars = 5;
    final nameCtrl = TextEditingController();
    final commentCtrl = TextEditingController();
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
              Text('Calificar puesto', style: PuestitoText.title2(ctx)),
              const SizedBox(height: 12),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: List.generate(5, (i) {
                  final val = i + 1;
                  return IconButton(
                    icon: Icon(
                      val <= stars ? Icons.star_rounded : Icons.star_border_rounded,
                      size: 36,
                      color: p.brandMostaza,
                    ),
                    onPressed: () => setSheet(() => stars = val),
                  );
                }),
              ),
              const SizedBox(height: 12),
              PuestitoFormField(
                label: 'Tu nombre (opcional)',
                hintText: 'Ej. María G.',
                controller: nameCtrl,
              ),
              const SizedBox(height: 12),
              PuestitoFormField(
                label: 'Tu opinión',
                hintText: '¿Qué tal la atención y frescura?',
                controller: commentCtrl,
                maxLines: 3,
              ),
              const SizedBox(height: 20),
              PuestitoPrimaryButton(
                label: 'Enviar reseña',
                onPressed: () => Navigator.pop(ctx, true),
              ),
            ],
          ),
        ),
      ),
    );
    if (ok != true) return;
    try {
      await _repo.postStallReview(
        stallId: widget.stall.id,
        rating: stars,
        comment: commentCtrl.text.trim(),
        name: nameCtrl.text.trim(),
      );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('¡Gracias por tu calificación!')),
        );
      }
      _loadReviews();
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
    final s = widget.stall;

    return Scaffold(
      backgroundColor: p.bgCanvas,
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
              child: PuestitoTopBar(
                trailing: [
                  PuestitoIconWell(
                    icon: _favorite
                        ? Icons.favorite_rounded
                        : Icons.favorite_border_rounded,
                    iconColor: _favorite ? p.brandTerracota : p.labelPrimary,
                    tooltip: 'Favorito',
                    onTap: () => setState(() => _favorite = !_favorite),
                  ),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.all(20),
                children: [
                  PuestitoCard(
                    radius: PuestitoRadii.cardLg,
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            CircleAvatar(
                              radius: 28,
                              backgroundColor: p.fillTerracotaTint,
                              child: Text(
                                s.name.isNotEmpty
                                    ? s.name[0].toUpperCase()
                                    : 'P',
                                style: PuestitoText.title1(
                                  context,
                                  color: p.brandTerracota,
                                ),
                              ),
                            ),
                            const SizedBox(width: 14),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(s.name,
                                      style: PuestitoText.title2(context)),
                                  const SizedBox(height: 2),
                                  Text(
                                    'Local ${s.number} · ${widget.marketName}',
                                    style: PuestitoText.subhead(context),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 14),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            PuestitoBadge.oliva(context, 'Abierto'),
                            if (_avgRating != null && _avgRating! > 0)
                              PuestitoBadge.mostaza(
                                context,
                                '★ ${_avgRating!.toStringAsFixed(1)} ($_reviewCount)',
                              ),
                            if (s.zone != null && s.zone!.isNotEmpty)
                              PuestitoBadge.terracota(
                                  context, 'Pasillo ${s.zone}'),
                          ],
                        ),
                        if (s.promotion != null && s.promotion!.isNotEmpty) ...[
                          const SizedBox(height: 12),
                          PuestitoInfoBanner(
                            icon: Icons.local_offer_outlined,
                            text: s.promotion!,
                            backgroundColor: p.fillMostazaTint,
                            iconColor: p.textMostaza,
                          ),
                        ],
                        if (s.description != null &&
                            s.description!.isNotEmpty) ...[
                          const SizedBox(height: 12),
                          Text(s.description!,
                              style: PuestitoText.subhead(context)),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 20),
                  PuestitoSectionHeader(
                    title: 'Reseñas del puesto',
                    actionLabel: 'Calificar',
                    onAction: _writeReview,
                  ),
                  const SizedBox(height: 10),
                  if (_loadingReviews)
                    const Center(child: CircularProgressIndicator())
                  else if (_reviews.isEmpty)
                    PuestitoCard(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        children: [
                          Image.asset(
                            AppAssets.canelitoCalificaciones,
                            width: 110,
                            height: 110,
                            fit: BoxFit.contain,
                          ),
                          const SizedBox(height: 8),
                          Text(
                            'Sé el primero en calificar',
                            style: PuestitoText.headline(context),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            'Comparte tu experiencia con este puesto.',
                            style: PuestitoText.footnote(context),
                          ),
                          const SizedBox(height: 14),
                          PuestitoTintedButton(
                            label: 'Escribir reseña',
                            onPressed: _writeReview,
                          ),
                        ],
                      ),
                    )
                  else
                    PuestitoCard(
                      padding: EdgeInsets.zero,
                      child: Column(
                        children: [
                          for (int i = 0; i < _reviews.length; i++) ...[
                            if (i > 0) Divider(height: 1, color: p.separator),
                            Padding(
                              padding: const EdgeInsets.all(14),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    mainAxisAlignment:
                                        MainAxisAlignment.spaceBetween,
                                    children: [
                                      Text(
                                        _reviews[i]['authorName']?.toString() ??
                                            'Cliente',
                                        style: PuestitoText.headline(context),
                                      ),
                                      Text(
                                        '★ ${_reviews[i]['rating'] ?? 5}',
                                        style: PuestitoText.subheadSemibold(
                                          context,
                                          color: p.textMostaza,
                                        ),
                                      ),
                                    ],
                                  ),
                                  if (_reviews[i]['comment'] != null) ...[
                                    const SizedBox(height: 4),
                                    Text(
                                      _reviews[i]['comment'].toString(),
                                      style: PuestitoText.subhead(context),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
