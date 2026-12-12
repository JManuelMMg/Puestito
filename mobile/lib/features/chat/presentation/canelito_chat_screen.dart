import 'dart:async';
import 'dart:typed_data';

import 'package:audioplayers/audioplayers.dart';
import 'package:dio/dio.dart' show Options, ResponseType;
import 'package:flutter/material.dart';
import 'package:speech_to_text/speech_to_text.dart' as stt;
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/constants/asset_constants.dart';
import '../../../../core/api/store_api.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/theme/puestito_tokens.dart';
import '../../../../core/widgets/puestito_global_states.dart';
import '../../../../core/widgets/puestito_ui.dart';
import '../data/chat_repository.dart';

/// Pantalla del asistente Canelito — chatbot de la tienda.
///
/// Consume `POST /api/v1/chat` (contexto `storefront`, público) con el
/// mismo contrato que el ChatWidget web: reply + suggestions + actions.
class CanelitoChatScreen extends StatefulWidget {
  final String chatContext;
  final String? stallId;

  const CanelitoChatScreen({
    super.key,
    this.chatContext = 'storefront',
    this.stallId,
  });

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
    final w = ChatRepository.welcomeFor(widget.chatContext);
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
      final allow = await PuestitoGlobalStates.requestMicrophoneDialog(context);
      if (!allow || !mounted) return;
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
        context: widget.chatContext,
        stallId: widget.stallId,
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

  Future<void> _openHistory() async {
    final p = PuestitoPalette.of(context);
    List<Map<String, dynamic>> convs = [];
    try {
      convs = await _repo.conversations();
    } catch (_) {}
    if (!mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: p.bgSurface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Historial con Canelito', style: PuestitoText.title3(ctx)),
              const SizedBox(height: 12),
              if (convs.isEmpty)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  child: Text(
                    'Aún no tienes conversaciones guardadas.',
                    style: PuestitoText.subhead(ctx),
                  ),
                )
              else
                ConstrainedBox(
                  constraints: const BoxConstraints(maxHeight: 320),
                  child: ListView.separated(
                    shrinkWrap: true,
                    itemCount: convs.length,
                    separatorBuilder: (_, _) =>
                        Divider(height: 1, color: p.separator),
                    itemBuilder: (_, i) {
                      final c = convs[i];
                      return ListTile(
                        leading: CircleAvatar(
                          backgroundColor: p.fillTerracotaTint,
                          child: Icon(Icons.chat_bubble_outline_rounded,
                              size: 18, color: p.brandTerracota),
                        ),
                        title: Text(
                          c['title']?.toString() ?? 'Conversación',
                          style: PuestitoText.headline(ctx),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                        subtitle: Text(
                          c['updatedAt']?.toString().substring(0, 10) ?? '',
                          style: PuestitoText.footnote(ctx),
                        ),
                        onTap: () async {
                          final id = c['id']?.toString();
                          Navigator.pop(ctx);
                          if (id == null) return;
                          try {
                            final msgs = await _repo.conversationMessages(id);
                            if (!mounted || msgs.isEmpty) return;
                            setState(() {
                              _conversationId = id;
                              _history
                                ..clear()
                                ..addAll(msgs);
                              _messages
                                ..clear()
                                ..addAll(msgs.map((m) => _UiMessage(
                                      isUser: m.role == 'user',
                                      text: m.content,
                                    )));
                            });
                            _scrollToEnd();
                          } catch (_) {}
                        },
                      );
                    },
                  ),
                ),
            ],
          ),
        ),
      ),
    );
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
    final p = PuestitoPalette.of(context);
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      backgroundColor: p.bgCanvas,
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 10),
              child: Row(
                children: [
                  const PuestitoIconWell(icon: Icons.chevron_left_rounded),
                  const SizedBox(width: 10),
                  PuestitoIconWell(
                    icon: Icons.history_rounded,
                    tooltip: 'Historial',
                    onTap: _openHistory,
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Canelito', style: PuestitoText.headline(context)),
                        Text(
                          _listening
                              ? 'Escuchando…'
                              : 'Tu asistente del mercado',
                          style: PuestitoText.footnote(context),
                        ),
                      ],
                    ),
                  ),
                  GestureDetector(
                    onTap: () => setState(() => _voiceReplies = !_voiceReplies),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 12, vertical: 8),
                      decoration: BoxDecoration(
                        color: _voiceReplies
                            ? p.fillTerracotaTint
                            : p.fillCrema,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            _voiceReplies
                                ? Icons.mic_rounded
                                : Icons.volume_off_rounded,
                            size: 16,
                            color: _voiceReplies
                                ? p.brandTerracota
                                : p.labelSecondary,
                          ),
                          const SizedBox(width: 6),
                          Text(
                            _voiceReplies ? 'En vivo' : 'Silencio',
                            style: PuestitoText.subheadSemibold(
                              context,
                              color: _voiceReplies
                                  ? p.brandTerracota
                                  : p.labelSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Text('Hoy', style: PuestitoText.footnote(context)),
            const SizedBox(height: 6),
            Expanded(
              child: ListView.builder(
                controller: _scroll,
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 8),
                itemCount: _messages.length + (_busy ? 1 : 0),
                itemBuilder: (context, i) {
                  if (i == _messages.length) {
                    return _TypingBubble(isDark: isDark);
                  }
                  final m = _messages[i];
                  return _MessageBubble(
                    message: m,
                    isDark: isDark,
                    botColor: p.bgSurface,
                    textColor: p.labelPrimary,
                    onSuggestion: (s) => _send(s),
                  );
                },
              ),
            ),
            SizedBox(
              height: 40,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 20),
                children: [
                  for (final s in const [
                    'Resumen de hoy',
                    'Cobrar con CoDi',
                    'Agregar producto',
                  ]) ...[
                    PuestitoChip(
                      label: s,
                      onTap: () => _send(s),
                    ),
                    const SizedBox(width: 8),
                  ],
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 10, 20, 12),
              child: Row(
                children: [
                  Expanded(
                    child: Container(
                      height: 44,
                      decoration: BoxDecoration(
                        color: p.bgSurface,
                        borderRadius: BorderRadius.circular(22),
                        border: Border.all(color: p.separator),
                      ),
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      alignment: Alignment.center,
                      child: TextField(
                        controller: _controller,
                        maxLength: 500,
                        textInputAction: TextInputAction.send,
                        onSubmitted: _send,
                        style: PuestitoText.body(context),
                        decoration: InputDecoration(
                          counterText: '',
                          hintText: _listening
                              ? 'Escuchando… habla ahora'
                              : 'Escribe a Canelito…',
                          hintStyle: PuestitoText.body(
                            context,
                            color: p.labelSecondary,
                          ),
                          border: InputBorder.none,
                          isDense: true,
                          contentPadding: EdgeInsets.zero,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Material(
                    color: _listening
                        ? p.fillTerracotaTint
                        : p.fillTalaveraTint,
                    shape: const CircleBorder(),
                    child: InkWell(
                      onTap: _busy ? null : _toggleListening,
                      customBorder: const CircleBorder(),
                      child: SizedBox(
                        width: 44,
                        height: 44,
                        child: Icon(
                          _listening ? Icons.mic_rounded : Icons.mic_none_rounded,
                          size: 22,
                          color: _listening
                              ? p.brandTerracota
                              : p.labelPrimary,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Material(
                    color: p.brandTerracota,
                    shape: const CircleBorder(),
                    child: InkWell(
                      onTap: _busy ? null : () => _send(_controller.text),
                      customBorder: const CircleBorder(),
                      child: SizedBox(
                        width: 44,
                        height: 44,
                        child: Icon(
                          Icons.arrow_upward_rounded,
                          size: 22,
                          color: p.onBrand,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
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
