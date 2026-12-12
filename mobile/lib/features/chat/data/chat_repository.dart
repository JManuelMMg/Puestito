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

  static ChatReply welcomeFor(String context) {
    if (context == 'seller') {
      return const ChatReply(
        reply:
            '¡Hola! Soy Canelito, tu asistente en el puesto. Puedo ayudarte a revisar ventas de hoy, stock bajo o cobrar con CoDi.',
        suggestions: [
          'Resumen de hoy',
          'Productos con poco inventario',
          '¿Cómo cobro con CoDi?',
        ],
      );
    }
    if (context == 'admin') {
      return const ChatReply(
        reply:
            '¡Hola! Soy Canelito en modo administración. Puedo ayudarte a consultar mercados, puestos y reportes.',
        suggestions: [
          'Resumen de mercados',
          'Puestos activos',
          'Reporte semanal',
        ],
      );
    }
    return _welcome;
  }

  Future<ChatReply> send(
    String message, {
    required List<ChatHistoryEntry> history,
    String? conversationId,
    String context = 'storefront',
    String? stallId,
  }) async {
    final data = await StoreApi.post<Map<String, dynamic>>(
      '/api/v1/chat',
      data: {
        'message': message,
        'context': context,
        'stallId': ?stallId,
        'conversationId': ?conversationId,
        'history': history
            .map((h) => {'role': h.role, 'content': h.content})
            .toList(),
      },
    );
    return ChatReply.fromJson(data);
  }

  Future<List<Map<String, dynamic>>> conversations() async {
    final data = await StoreApi.get<Map<String, dynamic>>(
      '/api/v1/chat/conversations',
    );
    return (data['conversations'] as List? ?? [])
        .whereType<Map<String, dynamic>>()
        .toList();
  }

  Future<List<ChatHistoryEntry>> conversationMessages(String id) async {
    final data = await StoreApi.get<Map<String, dynamic>>(
      '/api/v1/chat/conversations/$id',
    );
    return (data['messages'] as List? ?? [])
        .whereType<Map<String, dynamic>>()
        .map((m) => ChatHistoryEntry(
              m['role']?.toString() ?? 'assistant',
              m['content']?.toString() ?? '',
            ))
        .toList();
  }
}
