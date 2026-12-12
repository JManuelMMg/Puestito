import 'dart:async';

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:qr_flutter/qr_flutter.dart';
import '../../../../core/constants/asset_constants.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../data/merchant_repository.dart';

/// Pantalla de cobro CoDi — Figma `66:494`, `66:533`, `66:575`, `66:656`, `66:694`, `66:726`.
/// La venta SOLO se considera pagada cuando el backend confirma el pago
/// (webhook PEY → Payment CONFIRMED). Nunca se marca como pagada por generar el QR.
class CodiPaymentPage extends StatefulWidget {
  final String saleId;
  final String saleNumber;
  final double amount;
  final String? qrString;
  final MerchantRepository repository;

  const CodiPaymentPage({
    super.key,
    required this.saleId,
    required this.saleNumber,
    required this.amount,
    required this.repository,
    this.qrString,
  });

  @override
  State<CodiPaymentPage> createState() => _CodiPaymentPageState();
}

class _CodiPaymentPageState extends State<CodiPaymentPage> {
  Timer? _pollTimer;
  Timer? _countdownTimer;
  bool _paid = false;
  bool _expired = false;
  bool _rejected = false;
  bool _cancelled = false;
  String _status = 'PENDING';
  int _remainingSeconds = 300; // 5:00 min ventana visual

  @override
  void initState() {
    super.initState();
    _pollTimer = Timer.periodic(const Duration(seconds: 4), (_) => _poll());
    _countdownTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted || _paid || _expired || _rejected || _cancelled) return;
      setState(() {
        if (_remainingSeconds > 0) {
          _remainingSeconds--;
        } else {
          _expired = true;
          _pollTimer?.cancel();
          _countdownTimer?.cancel();
        }
      });
    });
    _poll();
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _countdownTimer?.cancel();
    super.dispose();
  }

  Future<void> _poll() async {
    if (_paid || _expired || _rejected || _cancelled) return;
    try {
      final status = await widget.repository.codiStatus(widget.saleId);
      if (!mounted) return;
      final nextStatus = status['status']?.toString().toUpperCase() ?? _status;
      final isPaid = status['isPaid'] == true;
      setState(() {
        _status = nextStatus;
        _paid = isPaid;
        if (!isPaid && (nextStatus == 'REJECTED' || nextStatus == 'FAILED')) {
          _rejected = true;
        } else if (!isPaid && nextStatus == 'CANCELLED') {
          _cancelled = true;
        } else if (!isPaid && nextStatus == 'EXPIRED') {
          _expired = true;
        }
      });
      if (_paid || _rejected || _cancelled || _expired) {
        _pollTimer?.cancel();
        _countdownTimer?.cancel();
      }
    } catch (_) {
      // Errores de red transitorios: seguir intentando.
    }
  }

  Future<void> _confirmCancel() async {
    final p = PuestitoPalette.of(context);
    final shouldCancel = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: p.bgSurface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: Text('¿Cancelar cobro CoDi?', style: PuestitoText.title3(ctx)),
        content: Text(
          'El código QR dejará de estar activo y no se realizará el cargo.',
          style: PuestitoText.subhead(ctx),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: Text(
              'Seguir esperando',
              style: PuestitoText.subheadSemibold(ctx),
            ),
          ),
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: Text(
              'Sí, cancelar',
              style: PuestitoText.subheadSemibold(ctx, color: p.statusError),
            ),
          ),
        ],
      ),
    );
    if (shouldCancel == true && mounted) {
      _pollTimer?.cancel();
      _countdownTimer?.cancel();
      setState(() => _cancelled = true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);

    if (_paid) return _buildPaidScreen(context, p);
    if (_expired) {
      return _buildTerminalState(
        context,
        p,
        icon: Icons.schedule_rounded,
        iconBg: p.fillMostazaTint,
        iconFg: p.textMostaza,
        title: 'El cobro expiró',
        subtitle:
            'No recibimos confirmación dentro del tiempo límite. No se realizó el cobro.',
        badge: PuestitoBadge.mostaza(context, 'Sin confirmar'),
        footnote: 'Verifica el estado antes de intentar cobrar de nuevo.',
        primaryLabel: 'Volver a intentar',
        onPrimary: () => Navigator.of(context).pop(false),
      );
    }
    if (_rejected) {
      return _buildTerminalState(
        context,
        p,
        icon: Icons.close_rounded,
        iconBg: p.fillErrorTint,
        iconFg: p.statusError,
        title: 'Pago rechazado',
        subtitle:
            'El banco del cliente rechazó la operación. No se realizó ningún cargo.',
        badge: PuestitoBadge.error(context, 'Rechazado'),
        footnote: 'Pide al cliente intentar con otro método de pago.',
        primaryLabel: 'Elegir otro método',
        onPrimary: () => Navigator.of(context).pop(false),
      );
    }
    if (_cancelled) {
      return _buildTerminalState(
        context,
        p,
        icon: Icons.block_rounded,
        iconBg: p.fillCrema,
        iconFg: p.labelSecondary,
        title: 'Cobro cancelado',
        subtitle: 'El cobro con CoDi fue cancelado antes de completarse.',
        badge: PuestitoBadge(
          label: 'Cancelado',
          backgroundColor: p.fillCrema,
          textColor: p.labelSecondary,
        ),
        footnote: 'Puedes iniciar una nueva venta o cobrar en efectivo.',
        primaryLabel: 'Volver al cobro',
        onPrimary: () => Navigator.of(context).pop(false),
      );
    }

    final mm = (_remainingSeconds ~/ 60).toString().padLeft(2, '0');
    final ss = (_remainingSeconds % 60).toString().padLeft(2, '0');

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
                backIcon: Icons.close_rounded,
                onBack: _confirmCancel,
              ),
              const SizedBox(height: 12),
              Text(
                'Esperando el pago',
                style: PuestitoText.largeTitle(context),
              ),
              const SizedBox(height: 6),
              Text(
                'Pide al cliente escanear el código desde su app bancaria.',
                style: PuestitoText.callout(context),
              ),
              const SizedBox(height: 16),
              PuestitoCard(
                padding:
                    const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('Total a cobrar', style: PuestitoText.callout(context)),
                    Text(
                      '\$${widget.amount.toStringAsFixed(2)}',
                      style: PuestitoText.title1(context),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              Expanded(
                child: SingleChildScrollView(
                  child: Column(
                    children: [
                      PuestitoCard(
                        color: p.bgRaised,
                        radius: PuestitoRadii.cardLg,
                        padding: const EdgeInsets.all(20),
                        child: Column(
                          children: [
                            PuestitoBadge.mostaza(
                              context,
                              'Código activo · $mm:$ss min restantes',
                            ),
                            const SizedBox(height: 14),
                            if (widget.qrString != null &&
                                widget.qrString!.isNotEmpty)
                              Container(
                                padding: const EdgeInsets.all(8),
                                decoration: BoxDecoration(
                                  color: Colors.white,
                                  borderRadius: BorderRadius.circular(16),
                                ),
                                child: QrImageView(
                                  data: widget.qrString!,
                                  size: 188,
                                  backgroundColor: Colors.white,
                                ),
                              )
                            else
                              SizedBox(
                                height: 188,
                                child: Center(
                                  child: Column(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Icon(
                                        Icons.qr_code_2_rounded,
                                        size: 96,
                                        color: p.labelTertiary,
                                      ),
                                      const SizedBox(height: 8),
                                      Text(
                                        'QR CoDi pendiente',
                                        style: PuestitoText.footnote(context),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            const SizedBox(height: 12),
                            Text(
                              'Pide al cliente escanear este código con la app de su banco.',
                              textAlign: TextAlign.center,
                              style: PuestitoText.footnote(context),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 14),
                      Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: p.fillMostazaTint,
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Row(
                          children: [
                            Icon(Icons.schedule_rounded,
                                size: 24, color: p.textMostaza),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'Esperando confirmación bancaria',
                                    style: PuestitoText.subheadSemibold(
                                      context,
                                      color: p.textMostaza,
                                    ),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    'No marques como pagado todavía.',
                                    style: PuestitoText.footnote(
                                      context,
                                      color: p.labelPrimary,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 12),
              PuestitoTintedButton(
                label: 'Cancelar cobro',
                isDanger: true,
                onPressed: _confirmCancel,
              ),
              const SizedBox(height: 16),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildPaidScreen(BuildContext context, PuestitoPalette p) {
    final nowText = DateFormat('h:mm a').format(DateTime.now());
    return Scaffold(
      backgroundColor: p.bgCanvas,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Column(
            children: [
              const Spacer(),
              Image.asset(
                AppAssets.canelitoPagoRecibido,
                width: 150,
                height: 160,
                fit: BoxFit.contain,
                errorBuilder: (_, _, _) => Icon(
                  Icons.check_circle_rounded,
                  size: 88,
                  color: p.brandOliva,
                ),
              ),
              const SizedBox(height: 12),
              Text(
                '¡Pago recibido!',
                textAlign: TextAlign.center,
                style: PuestitoText.title1(context),
              ),
              const SizedBox(height: 6),
              Text(
                'El banco confirmó el pago correctamente.',
                textAlign: TextAlign.center,
                style: PuestitoText.callout(context),
              ),
              const SizedBox(height: 20),
              PuestitoCard(
                radius: PuestitoRadii.card,
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    PuestitoBadge.oliva(context, 'Pago confirmado · CoDi'),
                    const SizedBox(height: 12),
                    Text(
                      '\$${widget.amount.toStringAsFixed(2)}',
                      style: PuestitoText.heroMetric(context),
                    ),
                    const SizedBox(height: 14),
                    Divider(height: 1, color: p.separator),
                    const SizedBox(height: 14),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text('Referencia', style: PuestitoText.subhead(context)),
                        Text(
                          widget.saleNumber,
                          style: PuestitoText.subheadSemibold(context),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text('Hora', style: PuestitoText.subhead(context)),
                        Text(
                          nowText,
                          style: PuestitoText.subheadSemibold(context),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: p.fillOlivaTint,
                  borderRadius: BorderRadius.circular(18),
                ),
                child: Row(
                  children: [
                    Icon(Icons.verified_user_outlined,
                        size: 20, color: p.textOliva),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        'La confirmación fue validada por el sistema.',
                        style: PuestitoText.footnote(
                          context,
                          color: p.labelPrimary,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const Spacer(),
              PuestitoPrimaryButton(
                label: 'Nueva venta',
                leadingIcon: Icons.add_rounded,
                onPressed: () => Navigator.of(context).pop(true),
              ),
              const SizedBox(height: 8),
              PuestitoGhostButton(
                label: 'Volver al inicio',
                onPressed: () => Navigator.of(context).pop(true),
              ),
              const SizedBox(height: 12),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildTerminalState(
    BuildContext context,
    PuestitoPalette p, {
    required IconData icon,
    required Color iconBg,
    required Color iconFg,
    required String title,
    required String subtitle,
    required Widget badge,
    required String footnote,
    required String primaryLabel,
    required VoidCallback onPrimary,
  }) {
    return Scaffold(
      backgroundColor: p.bgCanvas,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Column(
            children: [
              const Spacer(),
              Container(
                width: 96,
                height: 96,
                decoration: BoxDecoration(
                  color: iconBg,
                  shape: BoxShape.circle,
                ),
                child: Icon(icon, size: 44, color: iconFg),
              ),
              const SizedBox(height: 16),
              Text(title,
                  textAlign: TextAlign.center,
                  style: PuestitoText.title1(context)),
              const SizedBox(height: 8),
              Text(subtitle,
                  textAlign: TextAlign.center,
                  style: PuestitoText.callout(context)),
              const SizedBox(height: 20),
              PuestitoCard(
                radius: PuestitoRadii.card,
                padding: const EdgeInsets.all(20),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'IMPORTE',
                          style: PuestitoText.footnoteSemibold(context),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '\$${widget.amount.toStringAsFixed(2)}',
                          style: PuestitoText.title1(context),
                        ),
                      ],
                    ),
                    badge,
                  ],
                ),
              ),
              const SizedBox(height: 16),
              Text(
                footnote,
                textAlign: TextAlign.center,
                style: PuestitoText.footnote(context),
              ),
              const Spacer(),
              PuestitoPrimaryButton(
                label: primaryLabel,
                onPressed: onPrimary,
              ),
              const SizedBox(height: 8),
              PuestitoGhostButton(
                label: 'Cancelar cobro',
                onPressed: () => Navigator.of(context).pop(false),
              ),
              const SizedBox(height: 12),
            ],
          ),
        ),
      ),
    );
  }
}
