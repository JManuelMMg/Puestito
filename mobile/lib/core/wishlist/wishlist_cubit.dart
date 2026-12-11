import 'package:equatable/equatable.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../features/auth/domain/services/auth_storage.dart';
import '../../features/store/data/store_repository.dart';

class WishlistCubitState extends Equatable {
  /// productId (cuid) → true. En REST no hace falta guardar IRI.
  final Map<String, bool> wishlistedProducts;
  final bool isLoaded;
  final Set<String> processingIds;

  const WishlistCubitState({
    this.wishlistedProducts = const {},
    this.isLoaded = false,
    this.processingIds = const {},
  });

  bool isWishlisted(String productId) =>
      wishlistedProducts.containsKey(productId);

  bool isProcessing(String productId) => processingIds.contains(productId);

  WishlistCubitState copyWith({
    Map<String, bool>? wishlistedProducts,
    bool? isLoaded,
    Set<String>? processingIds,
  }) {
    return WishlistCubitState(
      wishlistedProducts: wishlistedProducts ?? this.wishlistedProducts,
      isLoaded: isLoaded ?? this.isLoaded,
      processingIds: processingIds ?? this.processingIds,
    );
  }

  @override
  List<Object?> get props => [wishlistedProducts, isLoaded, processingIds];
}

/// Wishlist del comprador sobre `/api/v1/store/favorites` (REST).
class WishlistCubit extends Cubit<WishlistCubitState> {
  final StoreRepository _store = StoreRepository();

  WishlistCubit() : super(const WishlistCubitState());

  /// Carga los favoritos del usuario autenticado.
  Future<void> loadWishlist() async {
    try {
      final token = await AuthStorage.getToken();
      if (token == null) {
        emit(const WishlistCubitState(isLoaded: true));
        return;
      }
      final products = await _store.favorites();
      emit(WishlistCubitState(
        wishlistedProducts: {for (final p in products) p.id: true},
        isLoaded: true,
      ));
    } catch (e) {
      debugPrint('❤️ WishlistCubit: failed to load wishlist — $e');
      emit(state.copyWith(isLoaded: true));
    }
  }

  /// Alterna favorito: agrega si no está, quita si ya está.
  /// Retorna true=agregado, false=quitado, null=sin sesión/error.
  Future<bool?> toggleWishlist({required String productId}) async {
    if (productId.isEmpty || state.isProcessing(productId)) return null;

    emit(state.copyWith(
      processingIds: {...state.processingIds, productId},
    ));

    try {
      final token = await AuthStorage.getToken();
      if (token == null) {
        final updatedProcessing = Set<String>.from(state.processingIds)
          ..remove(productId);
        emit(state.copyWith(processingIds: updatedProcessing));
        return null;
      }

      if (state.isWishlisted(productId)) {
        await _store.removeFavorite(productId);
        final updatedMap = Map<String, bool>.from(state.wishlistedProducts)
          ..remove(productId);
        final updatedProcessing = Set<String>.from(state.processingIds)
          ..remove(productId);
        emit(state.copyWith(
          wishlistedProducts: updatedMap,
          processingIds: updatedProcessing,
        ));
        return false;
      } else {
        await _store.addFavorite(productId);
        final updatedMap = Map<String, bool>.from(state.wishlistedProducts)
          ..[productId] = true;
        final updatedProcessing = Set<String>.from(state.processingIds)
          ..remove(productId);
        emit(state.copyWith(
          wishlistedProducts: updatedMap,
          processingIds: updatedProcessing,
        ));
        return true;
      }
    } catch (e) {
      debugPrint('❤️ WishlistCubit: toggle failed for $productId — $e');
      final updatedProcessing = Set<String>.from(state.processingIds)
        ..remove(productId);
      emit(state.copyWith(processingIds: updatedProcessing));
      rethrow;
    }
  }

  /// Recarga desde el servidor.
  Future<void> refreshWishlist() => loadWishlist();

  /// Limpia el estado (logout).
  void clearWishlist() {
    emit(const WishlistCubitState(isLoaded: true));
  }

  /// Quita un producto del estado local.
  void removeProductFromWishlist(String productId) {
    final updatedMap = Map<String, bool>.from(state.wishlistedProducts)
      ..remove(productId);
    emit(state.copyWith(wishlistedProducts: updatedMap));
  }
}
