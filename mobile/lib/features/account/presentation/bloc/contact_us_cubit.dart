import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:equatable/equatable.dart';
import '../../../../core/api/store_api.dart';
import '../../../../core/error/error_mapper.dart';
import '../../data/models/account_models.dart';

/// State for the Contact Us form.
/// Manages form submission and response.
class ContactUsState extends Equatable {
  final bool isSubmitting;
  final bool isSuccess;
  final String? successMessage;
  final String? errorMessage;

  const ContactUsState({
    this.isSubmitting = false,
    this.isSuccess = false,
    this.successMessage,
    this.errorMessage,
  });

  static const Object _unset = Object();

  ContactUsState copyWith({
    bool? isSubmitting,
    bool? isSuccess,
    Object? successMessage = _unset,
    Object? errorMessage = _unset,
  }) {
    return ContactUsState(
      isSubmitting: isSubmitting ?? this.isSubmitting,
      isSuccess: isSuccess ?? this.isSuccess,
      successMessage: identical(successMessage, _unset)
          ? this.successMessage
          : successMessage as String?,
      errorMessage: identical(errorMessage, _unset)
          ? this.errorMessage
          : errorMessage as String?,
    );
  }

  @override
  List<Object?> get props => [
    isSubmitting,
    isSuccess,
    successMessage,
    errorMessage,
  ];
}

/// Cubit to manage Contact Us form submission.
class ContactUsCubit extends Cubit<ContactUsState> {
  ContactUsCubit() : super(const ContactUsState());

  /// Submit contact us form
  Future<void> submitContactForm({
    required String name,
    required String email,
    required String contact,
    required String message,
  }) async {
    emit(
      state.copyWith(
        isSubmitting: true,
        isSuccess: false,
        errorMessage: null,
        successMessage: null,
      ),
    );

    try {
      final submission = ContactUsSubmission(
        name: name,
        email: email,
        contact: contact,
        message: message,
      );

      await StoreApi.post<Map<String, dynamic>>(
        '/api/v1/store/contact',
        data: submission.toJson(),
      );

      emit(
        state.copyWith(
          isSubmitting: false,
          isSuccess: true,
          successMessage: 'Message sent successfully',
          errorMessage: null,
        ),
      );
      return;
    } on StoreApiException catch (e) {
      emit(
        state.copyWith(
          isSubmitting: false,
          isSuccess: false,
          errorMessage: e.message,
        ),
      );
      return;
    } catch (e) {
      emit(
        state.copyWith(
          isSubmitting: false,
          isSuccess: false,
          errorMessage: ErrorMapper.getUserMessage(
            e,
            context: 'submitting your message',
          ),
        ),
      );
    }
  }

  /// Reset form state
  void reset() {
    emit(const ContactUsState());
  }
}
