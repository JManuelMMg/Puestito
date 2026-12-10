import 'dart:async';

import 'package:flutter/material.dart';
import 'package:qr_flutter/qr_flutter.dart';
import '../../../../core/theme/app_theme.dart';
import '../data/merchant_repository.dart';

/// Pantalla de cobro CoDi: muestra el QR dinámico y hace polling del
/// estado de la venta. La venta SOLO se considera pagada cuando el
/// backend confirma el pago (webhook PEY → Payment CONFIRMED).
/// Nunca se marca como pagada por generar el QR.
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
  bool _paid = false;
  bool _expired = false;
  String _status = 'PENDING';
  int _elapsedSeconds = 0;
  static const _maxSeconds = 600; // el QR expira a los ~10 min

  @override
  void initState() {
    super.initState();
    _pollTimer = Timer.periodic(const Duration(seconds: 4), (_) => _poll());
    _poll();
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    super.dispose();
  }

  Future<void> _poll() async {
    if (_paid || _expired) return;
    try {
      final status = await widget.repository.codiStatus(widget.saleId);
      if (!mounted) return;
      setState(() {
        _status = status['status']?.toString() ?? _status;
        _paid = status['isPaid'] == true;
      });
      if (_paid) {
        _pollTimer?.cancel();
        Future.delayed(const Duration(seconds: 2), () {
          if (mounted) Navigator.of(context).pop(true);
        });
      }
    } catch (_) {
      // Errores de red transitorios: seguir intentando.
    }
    setState(() => _elapsedSeconds += 4);
    if (_elapsedSeconds >= _maxSeconds && !_paid) {
      _expired = true;
      _pollTimer?.cancel();
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      appBar: AppBar(title: Text('Cobro CoDi · ${widget.saleNumber}')),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Text(
                'El cliente debe escanear con su app bancaria',
                textAlign: TextAlign.center,
                style: TextStyle(color: isDark ? AppColors.neutral400 : AppColors.neutral600),
              ),
              const SizedBox(height: 8),
              Text(
                '\$${widget.amount.toStringAsFixed(2)}',
                style: const TextStyle(fontSize: 36, fontWeight: FontWeight.w800, color: AppColors.primary600),
              ),
              const SizedBox(height: 24),
              if (_paid)
                const _PaidView()
              else if (_expired)
                const _ExpiredView()
              else if (widget.qrString != null && widget.qrString!.isNotEmpty)
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    boxShadow: [
                      BoxShadow(color: Colors.black.withValues(alpha: 0.1), blurRadius: 12),
                    ],
                  ),
                  child: QrImageView(
                    data: widget.qrString!,
                    version: QrVersions.auto,
                    size: 240,
                  ),
                )
              else
                const Text('QR no disponible — la venta quedó pendiente de pago'),
              const SizedBox(height: 24),
              if (!_paid && !_expired)
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      'Esperando confirmación del banco… (${_elapsedSeconds}s)',
                      style: TextStyle(color: isDark ? AppColors.neutral400 : AppColors.neutral600),
                    ),
                  ],
                ),
              const SizedBox(height: 24),
              OutlinedButton.icon(
                onPressed: () => Navigator.of(context).pop(false),
                icon: const Icon(Icons.close),
                label: const Text('Cerrar (la venta sigue pendiente)'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _PaidView extends StatelessWidget {
  const _PaidView();

  @override
  Widget build(BuildContext context) {
    return const Column(
      children: [
        Icon(Icons.check_circle, color: Colors.green, size: 72),
        SizedBox(height: 12),
        Text('¡Pago confirmado!', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
        SizedBox(height: 4),
        Text('El banco notificó la transferencia.'),
      ],
    );
  }
}

class _ExpiredView extends StatelessWidget {
  const _ExpiredView();

  @override
  Widget build(BuildContext context) {
    return const Column(
      children: [
        Icon(Icons.timer_off, color: Colors.orange, size: 72),
        SizedBox(height: 12),
        Text('QR expirado', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
        SizedBox(height: 4),
        Text(
          'La venta sigue pendiente. Puedes reintentar el cobro desde Ventas.',
          textAlign: TextAlign.center,
        ),
      ],
    );
  }
}
