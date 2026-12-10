import 'dart:io';

import 'package:flutter/material.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import '../data/merchant_repository.dart';

/// Descarga un CSV de /api/v1/exports/[kind] y abre la hoja de compartir
/// del sistema. `kind`: sales | payments | orders | products.
Future<void> shareCsvExport(
  BuildContext context,
  MerchantRepository repo,
  String kind, {
  String? stallId,
  required String subject,
}) async {
  try {
    final csv = await repo.exportCsv(kind, stallId: stallId);
    final dir = await getTemporaryDirectory();
    final file = File('${dir.path}/${kind}_${DateTime.now().millisecondsSinceEpoch}.csv');
    await file.writeAsString(csv);
    if (!context.mounted) return;
    await SharePlus.instance.share(
      ShareParams(files: [XFile(file.path)], subject: subject),
    );
  } catch (e) {
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('No se pudo exportar: $e')),
      );
    }
  }
}
