import 'package:flutter/foundation.dart';

import '../../../../core/api/store_api.dart';

/// Thrown when `POST /api/v1/store/newsletter` falla (email inválido,
/// error de red, etc.). "Ya suscrito" también responde éxito.
class NewsletterSubscribeException implements Exception {
  final String message;
  const NewsletterSubscribeException(this.message);

  @override
  String toString() => 'NewsletterSubscribeException: $message';
}

/// Caja de suscripción del footer — abierta a compradores sin sesión.
class NewsletterRepository {
  const NewsletterRepository();

  /// Suscribe [email]. Devuelve true cuando quedó registrado.
  /// Lanza [NewsletterSubscribeException] ante un error real.
  Future<bool> subscribe(String email) async {
    debugPrint('📰 NewsletterRepo.subscribe');
    try {
      final data = await StoreApi.post<Map<String, dynamic>>(
        '/api/v1/store/newsletter',
        data: {'email': email},
      );
      debugPrint('📰 NewsletterRepo.subscribe — ok');
      return data['subscribed'] == true;
    } on StoreApiException catch (e) {
      debugPrint('📰 NewsletterRepo.subscribe — error: ${e.message}');
      throw NewsletterSubscribeException(e.message);
    } catch (e) {
      debugPrint('📰 NewsletterRepo.subscribe — error: $e');
      throw const NewsletterSubscribeException(
        'Something went wrong. Please try again.',
      );
    }
  }
}
