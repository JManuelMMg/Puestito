import 'package:equatable/equatable.dart';

import '../../../core/api/store_api.dart';

/// Acción sugerida que devuelve Canelito (enlace interno de la app web).
class ChatAction extends Equatable {
  final String label;
  final String href;

  const ChatAction({required this.label, required this.href});

  factory ChatAction.fromJson(Map<String, dynamic> json) => ChatAction(
        label: json['label']?.toString() ?? '',
        href: json['href']?.toString() ?? '',
      );

  @override
  List<Object?> get props => [label, href];
}

class ChatReply extends Equatable {
  final String reply;
  final List<String> suggestions;
  final List<ChatAction> actions;
  final String? conversationId;

  const ChatReply({
    required this.reply,
    this.suggestions = const [],
    this.actions = const [],
    this.conversationId,
  });

  factory ChatReply.fromJson(Map<String, dynamic> json) => ChatReply(
        reply: json['reply']?.toString() ?? '',
        suggestions: (json['suggestions'] as List?)
                ?.map((e) => e.toString())
                .toList() ??
            const [],
        actions: (json['actions'] as List?)
                ?.whereType<Map<String, dynamic>>()
                .map(ChatAction.fromJson)
                .toList() ??
            const [],
        conversationId: json['conversationId']?.toString(),
      );

  @override
  List<Object?> get props => [reply, suggestions, actions, conversationId];
}

class ChatHistoryEntry {
  final String role;
  final String content;
  const ChatHistoryEntry(this.role, this.content);
}

/// Repositorio del asistente Canelito (`POST /api/v1/chat`, contexto público).
class ChatRepository {
  const ChatRepository();

  static const _welcome = ChatReply(
    reply:
        '¡Hola! Soy Canelito, la mascota y asistente de Puestito. Puedo ayudarte a buscar productos, ver promociones y encontrar mercados y puestos. ¿Qué se te antoja?',
    suggestions: [
      '¿Qué promociones hay?',
      'Buscar aguacate',
      '¿Qué mercados hay?',
      '¿A qué hora abren?',
    ],
  );

  static ChatReply get welcome => _welcome;

  Future<ChatReply> send(
    String message, {
    required List<ChatHistoryEntry> history,
    String? conversationId,
  }) async {
    final data = await StoreApi.post<Map<String, dynamic>>(
      '/api/v1/chat',
      data: {
        'message': message,
        'context': 'storefront',
        'conversationId': ?conversationId,
        'history': history
            .map((h) => {'role': h.role, 'content': h.content})
            .toList(),
      },
    );
    return ChatReply.fromJson(data);
  }
}
