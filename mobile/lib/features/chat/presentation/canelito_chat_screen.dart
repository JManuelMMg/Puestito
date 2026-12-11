import 'dart:async';
import 'dart:typed_data';

import 'package:audioplayers/audioplayers.dart';
import 'package:dio/dio.dart' show Options, ResponseType;
import 'package:flutter/material.dart';
import 'package:speech_to_text/speech_to_text.dart' as stt;
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/api/store_api.dart';
import '../../../../core/theme/app_theme.dart';
import '../data/chat_repository.dart';

/// Pantalla del asistente Canelito — chatbot de la tienda.
///
/// Consume `POST /api/v1/chat` (contexto `storefront`, público) con el
/// mismo contrato que el ChatWidget web: reply + suggestions + actions.
class CanelitoChatScreen extends StatefulWidget {
  const CanelitoChatScreen({super.key});

  @override
  State<CanelitoChatScreen> createState() => _CanelitoChatScreenState();
}

class _UiMessage {
  final bool isUser;
  final String text;
  final List<String> suggestions;
  final List<ChatAction> actions;

  const _UiMessage({
    required this.isUser,
    required this.text,
    this.suggestions = const [],
    this.actions = const [],
  });
}

class _CanelitoChatScreenState extends State<CanelitoChatScreen> {
  final _repo = const ChatRepository();
  final _controller = TextEditingController();
  final _scroll = ScrollController();
  final List<_UiMessage> _messages = [];
  final List<ChatHistoryEntry> _history = [];
  bool _busy = false;

  // Modo voz: dictado continuo (es-MX) + respuestas habladas vía
  // POST /api/v1/tts (NVIDIA Magpie, server-only) reproducidas con
  // audioplayers.
  final _speech = stt.SpeechToText();
  final _player = AudioPlayer();
  bool _speechReady = false;
  bool _listening = false;
  bool _voiceReplies = true;
  String? _conversationId;

  @override
  void initState() {
    super.initState();
    final w = ChatRepository.welcome;
    _messages.add(_UiMessage(
      isUser: false,
      text: w.reply,
      suggestions: w.suggestions,
    ));
    _initVoice();
  }

  Future<void> _initVoice() async {
    try {
      _speechReady = await _speech.initialize(
        onError: (_) => _setListening(false),
        onStatus: (status) {
          if (status == 'done' || status == 'notListening') {
            _setListening(false);
          }
        },
      );
    } catch (_) {
      _speechReady = false;
    }
  }

  void _setListening(bool v) {
    if (!mounted || _listening == v) return;
    setState(() => _listening = v);
  }

  Future<void> _toggleListening() async {
    if (_listening) {
      await _speech.stop();
      _setListening(false);
      return;
    }
    if (!_speechReady) {
      _speechReady = await _speech.initialize();
      if (!_speechReady) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text(
                'No se pudo activar el micrófono. Revisa los permisos.',
              ),
            ),
          );
        }
        return;
      }
    }
    // Interrumpir la voz de Canelito si estaba hablando (barge-in).
    await _player.stop();
    await _speech.listen(
      onResult: (result) {
        final text = result.recognizedWords.trim();
        if (result.finalResult && text.isNotEmpty) {
          _setListening(false);
          unawaited(_send(text));
        } else if (text.isNotEmpty) {
          _controller.text = text;
          _controller.selection = TextSelection.collapsed(
            offset: text.length,
          );
        }
      },
      listenOptions: stt.SpeechListenOptions(
        localeId: 'es_MX',
        partialResults: true,
        cancelOnError: true,
      ),
    );
    _setListening(true);
  }

  Future<void> _speak(String text) async {
    if (!_voiceReplies || text.isEmpty) return;
    // Quita markdown-ish para que suene natural y respeta MAX_CHARS del TTS.
    final clean = text
        .replaceAll(RegExp(r'[*_`#>\[\]()]+'), ' ')
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim();
    if (clean.isEmpty) return;
    final short = clean.length > 590 ? clean.substring(0, 590) : clean;
    try {
      final res = await StoreApi.dio.post<List<int>>(
        '/api/v1/tts',
        data: {'text': short},
        options: Options(responseType: ResponseType.bytes),
      );
      final bytes = res.data;
      if (bytes == null || bytes.isEmpty) return;
      await _player.play(BytesSource(Uint8List.fromList(bytes)));
    } catch (_) {
      // TTS no configurado o sin red: la respuesta sigue en texto.
    }
  }

  @override
  void dispose() {
    _speech.cancel();
    _player.dispose();
    _controller.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _send(String raw) async {
    final text = raw.trim();
    if (text.isEmpty || _busy) return;
    _controller.clear();
    setState(() {
      _busy = true;
      _messages.add(_UiMessage(isUser: true, text: text));
    });
    _history.add(ChatHistoryEntry('user', text));
    if (_history.length > 12) {
      _history.removeRange(0, _history.length - 12);
    }
    _scrollToEnd();

    try {
      final reply = await _repo.send(
        text,
        history: _history,
        conversationId: _conversationId,
      );
      _conversationId = reply.conversationId ?? _conversationId;
      _history.add(ChatHistoryEntry('assistant', reply.reply));
      if (!mounted) return;
      setState(() {
        _messages.add(_UiMessage(
          isUser: false,
          text: reply.reply,
          suggestions: reply.suggestions,
          actions: reply.actions,
        ));
      });
      unawaited(_speak(reply.reply));
    } on StoreApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _messages.add(_UiMessage(
          isUser: false,
          text: 'No pude responder: ${e.message}',
        ));
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _messages.add(const _UiMessage(
          isUser: false,
          text: 'Error de conexión. Revisa tu internet e intenta de nuevo.',
        ));
      });
    } finally {
      if (mounted) setState(() => _busy = false);
      _scrollToEnd();
    }
  }

  void _scrollToEnd() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients) {
        _scroll.animateTo(
          _scroll.position.maxScrollExtent,
          duration: const Duration(milliseconds: 250),
          curve: Curves.easeOut,
        );
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final bg = isDark ? AppColors.neutral900 : AppColors.cream50;
    final bubbleBot = isDark ? AppColors.neutral800 : AppColors.white;
    final textColor = isDark ? AppColors.neutral100 : AppColors.neutral900;

    return Scaffold(
      backgroundColor: bg,
      appBar: AppBar(
        backgroundColor: AppColors.carbon900,
        foregroundColor: AppColors.white,
        title: Row(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(18),
              child: Image.asset(
                'assets/images/canelito-avatar.png',
                width: 34,
                height: 34,
                fit: BoxFit.cover,
              ),
            ),
            const SizedBox(width: 10),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Canelito · Asistente Puestito',
                  style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                ),
                Text(
                  _listening
                      ? 'Escuchando…'
                      : _voiceReplies
                          ? 'En línea · responde con voz'
                          : 'En línea · responde al instante',
                  style:
                      const TextStyle(fontSize: 11, color: Colors.white70),
                ),
              ],
            ),
          ],
        ),
      ),
      body: Column(
        children: [
          Expanded(
            child: ListView.builder(
              controller: _scroll,
              padding: const EdgeInsets.fromLTRB(12, 16, 12, 8),
              itemCount: _messages.length + (_busy ? 1 : 0),
              itemBuilder: (context, i) {
                if (i == _messages.length) {
                  return _TypingBubble(isDark: isDark);
                }
                final m = _messages[i];
                return _MessageBubble(
                  message: m,
                  isDark: isDark,
                  botColor: bubbleBot,
                  textColor: textColor,
                  onSuggestion: (s) => _send(s),
                );
              },
            ),
          ),
          SafeArea(
            top: false,
            child: Container(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
              decoration: BoxDecoration(
                color: isDark ? AppColors.neutral800 : AppColors.white,
                border: Border(
                  top: BorderSide(
                    color: isDark ? AppColors.neutral700 : AppColors.neutral200,
                  ),
                ),
              ),
              child: Row(
                children: [
                  IconButton(
                    onPressed: _busy ? null : _toggleListening,
                    tooltip: _listening ? 'Detener escucha' : 'Hablar',
                    icon: Icon(
                      _listening ? Icons.mic : Icons.mic_none,
                      color: _listening
                          ? AppColors.primary500
                          : (isDark
                              ? AppColors.neutral400
                              : AppColors.neutral600),
                    ),
                  ),
                  Expanded(
                    child: TextField(
                      controller: _controller,
                      maxLength: 500,
                      textInputAction: TextInputAction.send,
                      onSubmitted: _send,
                      decoration: InputDecoration(
                        counterText: '',
                        hintText: _listening
                            ? 'Escuchando… habla ahora'
                            : 'Escribe tu pregunta…',
                        filled: true,
                        fillColor:
                            isDark ? AppColors.neutral900 : AppColors.cream50,
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 16,
                          vertical: 10,
                        ),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(24),
                          borderSide: BorderSide.none,
                        ),
                      ),
                    ),
                  ),
                  IconButton(
                    onPressed: () => setState(() => _voiceReplies = !_voiceReplies),
                    tooltip: _voiceReplies ? 'Silenciar voz' : 'Activar voz',
                    icon: Icon(
                      _voiceReplies ? Icons.volume_up : Icons.volume_off,
                      size: 20,
                      color: isDark
                          ? AppColors.neutral400
                          : AppColors.neutral600,
                    ),
                  ),
                  const SizedBox(width: 4),
                  GestureDetector(
                    onTap: _busy
                        ? null
                        : () => _send(_controller.text),
                    child: Container(
                      width: 44,
                      height: 44,
                      decoration: const BoxDecoration(
                        color: AppColors.primary500,
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.send_rounded,
                        color: AppColors.white,
                        size: 20,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _MessageBubble extends StatelessWidget {
  final _UiMessage message;
  final bool isDark;
  final Color botColor;
  final Color textColor;
  final void Function(String) onSuggestion;

  const _MessageBubble({
    required this.message,
    required this.isDark,
    required this.botColor,
    required this.textColor,
    required this.onSuggestion,
  });

  @override
  Widget build(BuildContext context) {
    final isUser = message.isUser;
    return Align(
      alignment: isUser ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        constraints: BoxConstraints(
          maxWidth: MediaQuery.of(context).size.width * 0.82,
        ),
        decoration: BoxDecoration(
          color: isUser
              ? AppColors.primary500
              : botColor,
          borderRadius: BorderRadius.only(
            topLeft: const Radius.circular(16),
            topRight: const Radius.circular(16),
            bottomLeft: Radius.circular(isUser ? 16 : 4),
            bottomRight: Radius.circular(isUser ? 4 : 16),
          ),
          border: isUser
              ? null
              : Border.all(
                  color: isDark ? AppColors.neutral700 : AppColors.neutral200,
                ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              message.text,
              style: TextStyle(
                fontFamily: 'Roboto',
                fontSize: 14,
                height: 1.4,
                color: isUser ? AppColors.white : textColor,
              ),
            ),
            if (!isUser &&
                (message.suggestions.isNotEmpty ||
                    message.actions.isNotEmpty)) ...[
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  ...message.suggestions.map(
                    (s) => ActionChip(
                      label: Text(s),
                      onPressed: () => onSuggestion(s),
                      backgroundColor: isDark
                          ? AppColors.neutral900
                          : AppColors.cream50,
                      labelStyle: TextStyle(
                        fontSize: 11,
                        color: isDark ? AppColors.neutral100 : AppColors.neutral800,
                      ),
                      side: BorderSide(
                        color: AppColors.primary500.withValues(alpha: 0.3),
                      ),
                      visualDensity: VisualDensity.compact,
                    ),
                  ),
                  ...message.actions.map(
                    (a) => ActionChip(
                      label: Text(a.label),
                      onPressed: () {
                        // Las acciones de Canelito son rutas web; se abren
                        // en el navegador del dispositivo.
                        final base = StoreApi.dio.options.baseUrl;
                        final uri = Uri.tryParse('$base${a.href}');
                        if (uri != null) {
                          launchUrl(uri,
                              mode: LaunchMode.externalApplication);
                        }
                      },
                      backgroundColor: AppColors.primary500,
                      labelStyle: const TextStyle(
                        fontSize: 11,
                        color: AppColors.white,
                        fontWeight: FontWeight.w600,
                      ),
                      visualDensity: VisualDensity.compact,
                    ),
                  ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _TypingBubble extends StatelessWidget {
  final bool isDark;
  const _TypingBubble({required this.isDark});

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        decoration: BoxDecoration(
          color: isDark ? AppColors.neutral800 : AppColors.white,
          borderRadius: const BorderRadius.only(
            topLeft: Radius.circular(16),
            topRight: Radius.circular(16),
            bottomRight: Radius.circular(16),
          ),
          border: Border.all(
            color: isDark ? AppColors.neutral700 : AppColors.neutral200,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: List.generate(
            3,
            (i) => Container(
              margin: const EdgeInsets.symmetric(horizontal: 2),
              width: 7,
              height: 7,
              decoration: const BoxDecoration(
                color: AppColors.primary500,
                shape: BoxShape.circle,
              ),
            ),
          ),
        ),
      ),
    );
  }
}
