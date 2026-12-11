import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'channel_bootstrap_service.dart';

/// Gestiona el logo del canal.
///
/// Puestito no tiene logo remoto: el asset de la app se usa siempre, así que
/// este cubit queda como no-op compatible con el wiring existente.
class ChannelLogoCubit extends Cubit<String?> {
  ChannelLogoCubit() : super(null);

  void initialize(SharedPreferences prefs) {
    final cached = prefs.getString(ChannelBootstrapService.logoUrlCacheKey);
    if (cached != null && cached.isNotEmpty) {
      emit(cached);
    }
  }

  /// Sin logo remoto que refrescar.
  Future<void> refresh() async {}
}
