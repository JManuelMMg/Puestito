import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../core/api/offline_cache.dart';
import '../../../core/api/puestito_api.dart';
import '../data/merchant_models.dart';
import '../data/merchant_repository.dart';

sealed class MerchantAuthState {
  const MerchantAuthState();
}

class MerchantAuthUnknown extends MerchantAuthState {
  const MerchantAuthUnknown();
}

class MerchantAuthUnauthenticated extends MerchantAuthState {
  const MerchantAuthUnauthenticated();
}

class MerchantAuthAuthenticated extends MerchantAuthState {
  final PuestitoUser user;
  const MerchantAuthAuthenticated(this.user);
}

/// Estado de sesión del módulo "Puesto" (comerciante).
/// Independiente del AuthBloc de Bagisto (storefront del cliente).
class MerchantAuthCubit extends Cubit<MerchantAuthState> {
  MerchantAuthCubit({MerchantRepository? repository})
    : _repository = repository ?? MerchantRepository(),
      super(const MerchantAuthUnknown());

  final MerchantRepository _repository;

  Future<void> restore() async {
    bool has;
    try {
      has = await PuestitoApi.hasSession();
    } catch (_) {
      has = false;
    }
    if (!has) {
      emit(const MerchantAuthUnauthenticated());
      return;
    }
    try {
      // Refresca el perfil por si cambiaron roles/permisos.
      await _refreshProfile();
    } catch (_) {
      // Token inválido: limpiar sesión.
      await PuestitoApi.clearSession();
      emit(const MerchantAuthUnauthenticated());
      return;
    }
  }

  Future<void> _refreshProfile() async {
    final data = await PuestitoApi.get<dynamic>('/api/v1/auth/me');
    final userJson = (data as Map)['user'] as Map<String, dynamic>;
    final user = PuestitoUser.fromJson(userJson);
    await PuestitoApi.saveUser(userJson);
    emit(MerchantAuthAuthenticated(user));
  }

  /// La cuenta usa verificación en dos pasos: el login debe pedir el código.
  bool codeRequired = false;

  /// Devuelve null si entró, o el mensaje de error para mostrar.
  Future<String?> login(String email, String password, {String? code}) async {
    try {
      final user = await _repository.login(
        email.trim(),
        password,
        code: code?.trim(),
      );
      codeRequired = false;
      emit(MerchantAuthAuthenticated(user));
      return null;
    } on MerchantCodeRequiredException catch (e) {
      codeRequired = true;
      return e.message;
    } on PuestitoApiException catch (e) {
      codeRequired = false;
      return e.message;
    } catch (e) {
      return 'Error de conexión. Verifica tu internet.';
    }
  }

  Future<void> logout() async {
    await _repository.logout();
    await OfflineCache.clear();
    emit(const MerchantAuthUnauthenticated());
  }
}
