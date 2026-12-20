package chat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import accounts.api.ConsentQuery;
import integrations.PythonServiceClient;
import knowledge.api.FacilitySummary;
import knowledge.api.KnowledgeRetriever;
import knowledge.api.KnowledgeRetriever.RetrievedChunk;
import knowledge.api.KnowledgeSearch;
import safety.api.CareLevel;
import safety.api.SafetyDecision;
import safety.api.SafetyEvaluator;
import safety.api.SafetyFacts;
import shared.web.ApiException;

@Service
public class ChatService {
  // Same limits as the UC-17 queue filter (reason) and action note.
  private static final int MAX_FEEDBACK_REASON = 200;
  private static final int MAX_FEEDBACK_NOTE = 3000;
  private static final Logger log = LoggerFactory.getLogger(ChatService.class);
  private static final int MAX_MESSAGE_LENGTH = 4000;
  private static final long SSE_TIMEOUT_MS = 60_000L;
  private static final Pattern HTTP_URL = Pattern.compile("^https?://.*");

  private final ChatRepository repository;
  private final PythonServiceClient ai;
  private final ObjectProvider<SafetyEvaluator> safetyEvaluatorProvider;
  private final ObjectMapper json;
  private final ObjectProvider<ConsentQuery> consentQueries;
  private final Executor streamExecutor;
  private final ChatLexicon lexicon;
  private final PendingClarifications clarifications = new PendingClarifications();
  private KnowledgeSearch knowledge;
  private ObjectProvider<KnowledgeRetriever> retrievers;
  private int ragMaxChunks;

  @Autowired
  public void setKnowledgeSearch(KnowledgeSearch knowledge) {
    this.knowledge = knowledge;
  }

  /** M2 → M4 RAG source. Without a registered retriever (before V025) the chat sends no chunks. */
  @Autowired
  public void setKnowledgeRetrievers(ObjectProvider<KnowledgeRetriever> retrievers) {
    this.retrievers = retrievers;
  }

  /** app.chat.rag.max-chunks, clamped to 0–{@link KnowledgeRetriever#MAX_CHUNKS}; 0 sends none. */
  @Autowired
  public void setRagMaxChunks(@Value("${app.chat.rag.max-chunks}") int maxChunks) {
    this.ragMaxChunks = Math.max(0, Math.min(maxChunks, KnowledgeRetriever.MAX_CHUNKS));
  }

  @Autowired
  public ChatService(
      ChatRepository repository,
      @Qualifier("aiService") PythonServiceClient ai,
      ObjectProvider<SafetyEvaluator> safetyEvaluatorProvider,
      ObjectMapper json,
      ObjectProvider<ConsentQuery> consentQueries,
      @Qualifier("chatStreamExecutor") ObjectProvider<Executor> streamExecutorProvider) {
    this.repository = repository;
    this.ai = ai;
    this.safetyEvaluatorProvider = safetyEvaluatorProvider;
    this.json = json;
    this.consentQueries = consentQueries;
    Executor providedExecutor =
        streamExecutorProvider != null ? streamExecutorProvider.getIfAvailable() : null;
    this.streamExecutor =
        providedExecutor != null
            ? providedExecutor
            : Executors.newFixedThreadPool(
                2,
                r -> {
                  Thread t = new Thread(r, "chat-sse-fallback");
                  t.setDaemon(true);
                  return t;
                });
    this.lexicon = ChatLexicon.loadDefault();
  }

  public ChatService(
      ChatRepository repository,
      PythonServiceClient ai,
      ObjectProvider<SafetyEvaluator> safetyEvaluatorProvider,
      ObjectMapper json,
      ObjectProvider<ConsentQuery> consentQueries) {
    this(repository, ai, safetyEvaluatorProvider, json, consentQueries, null);
  }

  public SseEmitter send(UUID userId, SendMessageRequest request) {
    requireConsent(userId);
    if (request == null || request.message() == null || request.message().trim().isEmpty()) {
      throw ApiException.invalidRequest("Tin nhắn không được để trống.");
    }
    String text = request.message().trim();
    if (text.length() > MAX_MESSAGE_LENGTH) {
      throw ApiException.invalidRequest("Tin nhắn vượt quá độ dài tối đa (4000 ký tự).");
    }
    if (request.retryMessageId() != null && request.sessionId() == null) {
      throw ApiException.invalidRequest("Cần mã phiên hội thoại khi thử lại tin nhắn.");
    }

    ChatSession session;
    if (request.sessionId() == null) {
      session = repository.createSession(userId);
    } else {
      session =
          repository
              .findSession(request.sessionId())
              .filter(s -> s.userId().equals(userId))
              .orElseThrow(() -> ApiException.notFound("Không tìm thấy phiên hội thoại."));
    }

    ChatMessage userMessage =
        resolveOrAddUserMessage(session, userId, text, request.retryMessageId());

    SseEmitter emitter = new SseEmitter(SSE_TIMEOUT_MS);

    String normalizedText = ChatLexicon.normalize(text);
    Set<String> observedFacts =
        extractSessionFacts(session.id(), userId, userMessage.id(), normalizedText);
    if (request.facts() != null) {
      SafetyFacts vocabulary = SafetyFacts.configured();
      for (String fact : request.facts()) {
        if (fact == null) continue;
        String id = fact.trim();
        if (vocabulary.contains(id)) observedFacts.add(id);
      }
    }

    clarifications.resume(session.id(), observedFacts);
    SafetyDecision safetyDecision = evaluateSafety(normalizedText, observedFacts);
    clarifications.remember(session.id(), observedFacts, safetyDecision);
    List<FacilitySummary> facilities = resolveFacilities(safetyDecision);
    try {
      ObjectNode data = json.valueToTree(safetyDecision);
      data.put("sessionId", session.id().toString());
      data.put("userMessageId", userMessage.id().toString());
      data.set("facilities", json.valueToTree(facilities));
      ObjectNode event = json.createObjectNode().put("type", "safety");
      event.set("data", data);
      emitter.send(SseEmitter.event().data(json.writeValueAsString(event)));
    } catch (IOException | IllegalStateException ex) {
      emitter.completeWithError(ex);
      return emitter;
    }

    if (!ai.configured()) {
      sendSseErrorAndComplete(
          emitter,
          "AI_SERVICE_UNAVAILABLE",
          "Dịch vụ AI chưa được cấu hình.");
      return emitter;
    }

    String redactedText = PiiRedactor.redact(text);
    Map<String, Object> payload = new HashMap<>();
    // Keep the AI request shape without sending a stable conversation identifier.
    payload.put("session_id", UUID.randomUUID().toString());
    payload.put("message", redactedText);
    payload.put("facts", List.copyOf(observedFacts));
    payload.put("safety_decision", safetyDecision);
    payload.put("chunks", retrieveChunks(redactedText));

    AtomicBoolean clientDisconnected = new AtomicBoolean(false);
    emitter.onTimeout(() -> clientDisconnected.set(true));
    emitter.onError(ignored -> clientDisconnected.set(true));
    emitter.onCompletion(() -> clientDisconnected.set(true));

    try {
      streamExecutor.execute(
          () -> streamFromAi(emitter, session.id(), payload, clientDisconnected));
    } catch (RejectedExecutionException ex) {
      log.warn("Chat stream executor queue full");
      sendSseErrorAndComplete(
          emitter,
          "AI_SERVICE_BUSY",
          "Hệ thống đang xử lý nhiều yêu cầu. Vui lòng thử lại sau giây lát.");
    }

    return emitter;
  }

  private Set<String> extractSessionFacts(
      UUID sessionId, UUID userId, UUID currentUserMessageId, String currentNormalizedText) {
    Set<String> facts = new LinkedHashSet<>();
    for (ChatMessage msg : repository.listMessages(sessionId, userId)) {
      if ("user".equals(msg.role()) && !msg.id().equals(currentUserMessageId)) {
        lexicon.applyTurn(facts, msg.content());
      }
    }
    PendingClarifications.removeFromHistory(facts);
    lexicon.applyTurn(facts, currentNormalizedText);
    return facts;
  }

  private ChatMessage resolveOrAddUserMessage(
      ChatSession session, UUID userId, String text, UUID retryMessageId) {
    if (retryMessageId == null) {
      return repository.addMessage(session.id(), "user", text);
    }
    List<ChatMessage> history = repository.listMessages(session.id(), userId);
    if (history.isEmpty()) {
      throw new ApiException(
          HttpStatus.BAD_REQUEST,
          "RETRY_MESSAGE_EXPIRED",
          "Lượt thử lại này đã hết hiệu lực. Vui lòng tải lại lịch sử phiên hoặc bắt đầu cuộc trò chuyện mới.");
    }
    ChatMessage lastMessage = history.get(history.size() - 1);
    if (!lastMessage.id().equals(retryMessageId)
        || !"user".equals(lastMessage.role())
        || !text.equals(lastMessage.content())) {
      throw new ApiException(
          HttpStatus.BAD_REQUEST,
          "RETRY_MESSAGE_EXPIRED",
          "Lượt thử lại này đã hết hiệu lực. Vui lòng tải lại lịch sử phiên hoặc bắt đầu cuộc trò chuyện mới.");
    }
    return lastMessage;
  }

  private void streamFromAi(
      SseEmitter emitter,
      UUID sessionId,
      Map<String, Object> payload,
      AtomicBoolean clientDisconnected) {
    StringBuilder assistantResponse = new StringBuilder();
    AtomicReference<ChatMessage> savedAssistant = new AtomicReference<>();
    try {
      ai.postStream(
          "/v1/chat/answer",
          payload,
          line -> {
            if (clientDisconnected.get()) {
              throw new ClientDisconnectedException();
            }
            if (!line.startsWith("data: ")) {
              return;
            }
            String jsonStr = line.substring(6).trim();
            JsonNode eventNode = json.readTree(jsonStr);
            String eventType = eventNode.path("type").asText();
            // M1 in Java owns the decision; the downstream service only consumes it.
            if ("safety".equals(eventType)) {
              return;
            }
            if ("done".equals(eventType)
                && !clientDisconnected.get()
                && !assistantResponse.isEmpty()
                && savedAssistant.get() == null) {
              savedAssistant.set(
                  repository.addMessage(sessionId, "assistant", assistantResponse.toString()));
            }
            JsonNode outboundNode = eventNode;
            if ("done".equals(eventType) && savedAssistant.get() != null) {
              ObjectNode eventObject =
                  eventNode.isObject()
                      ? ((ObjectNode) eventNode).deepCopy()
                      : json.createObjectNode().put("type", "done");
              JsonNode existingData = eventObject.get("data");
              ObjectNode dataObject =
                  existingData != null && existingData.isObject()
                      ? ((ObjectNode) existingData).deepCopy()
                      : json.createObjectNode();
              dataObject.put("assistantMessageId", savedAssistant.get().id().toString());
              eventObject.set("data", dataObject);
              outboundNode = eventObject;
            }
            try {
              emitter.send(SseEmitter.event().data(json.writeValueAsString(outboundNode)));
            } catch (IOException | IllegalStateException ex) {
              clientDisconnected.set(true);
              throw new ClientDisconnectedException(ex);
            }
            if ("token".equals(eventType)) {
              assistantResponse.append(eventNode.path("data").asText());
            }
          });

      if (!clientDisconnected.get() && !assistantResponse.isEmpty() && savedAssistant.get() == null) {
        savedAssistant.set(
            repository.addMessage(sessionId, "assistant", assistantResponse.toString()));
      }
      if (!clientDisconnected.get()) {
        emitter.complete();
      }
    } catch (Exception error) {
      if (isClientDisconnect(error)) {
        log.debug("Client disconnected during SSE stream");
        return;
      }
      log.warn("AI streaming failed ({})", error.getClass().getSimpleName());
      sendSseErrorAndComplete(
          emitter,
          "AI_SERVICE_ERROR",
          "Không thể tạo câu trả lời lúc này. Vui lòng thử lại sau.");
    }
  }

  private SafetyDecision evaluateSafety(String normalizedText, Set<String> observedFacts) {
    SafetyEvaluator evaluator =
        safetyEvaluatorProvider != null ? safetyEvaluatorProvider.getIfAvailable() : null;
    if (evaluator == null) {
      log.warn("No SafetyEvaluator available; failing closed to UNAVAILABLE");
      return SafetyDecision.unavailable();
    }
    try {
      SafetyDecision decision = evaluator.evaluateFacts(normalizedText, observedFacts);
      return decision != null ? decision : SafetyDecision.unavailable();
    } catch (Exception ex) {
      log.warn("SafetyEvaluator failed closed to UNAVAILABLE ({})", ex.getClass().getSimpleName());
      return SafetyDecision.unavailable();
    }
  }

  private List<FacilitySummary> resolveFacilities(SafetyDecision decision) {
    if (knowledge == null
        || decision.status() != SafetyDecision.Status.EVALUATED
        || decision.careLevel() == null
        || decision.careLevel() == CareLevel.INSUFFICIENT_INFO
        || decision.specialtyIds() == null
        || decision.specialtyIds().isEmpty()) {
      return List.of();
    }
    try {
      if (!"DATABASE_RESULTS".equals(knowledge.dataStatus())) return List.of();
      return knowledge.facilitiesBySpecialties(decision.specialtyIds());
    } catch (Exception ex) {
      log.warn("Failed to look up verified facilities ({})", ex.getClass().getSimpleName());
      return List.of();
    }
  }

  /**
   * Approved passages for the AI service, in its request shape. A failing retriever or a chunk outside the
   * service's field limits never fails the answer: the chat goes on with fewer (or no) chunks.
   */
  private List<Map<String, Object>> retrieveChunks(String query) {
    KnowledgeRetriever retriever = retrievers != null ? retrievers.getIfAvailable() : null;
    if (retriever == null || ragMaxChunks == 0) {
      return List.of();
    }
    List<RetrievedChunk> found;
    try {
      found = retriever.retrieve(query, ragMaxChunks);
    } catch (Exception ex) {
      log.warn("Knowledge retriever failed; continuing without RAG chunks ({})", ex.getClass().getSimpleName());
      return List.of();
    }
    if (found == null) {
      return List.of();
    }
    List<Map<String, Object>> chunks = new ArrayList<>();
    for (RetrievedChunk chunk : found) {
      if (chunks.size() == ragMaxChunks) {
        break;
      }
      if (!fitsAiRequest(chunk)) {
        log.warn("Dropping RAG chunk {} outside the AI service limits", chunk == null ? null : chunk.id());
        continue;
      }
      chunks.add(Map.of(
          "id", chunk.id(),
          "title", chunk.title(),
          "text", chunk.text(),
          "source", Map.of(
              "id", chunk.source().id(),
              "name", chunk.source().name(),
              "url", chunk.source().url(),
              "verifiedAt", chunk.source().verifiedAt())));
    }
    return chunks;
  }

  /** Same limits as RagChunk and SourceReference of the AI service. */
  private static boolean fitsAiRequest(RetrievedChunk chunk) {
    return chunk != null
        && within(chunk.id(), 128)
        && within(chunk.title(), 300)
        && within(chunk.text(), 10_000)
        && chunk.source() != null
        && present(chunk.source().id())
        && present(chunk.source().name())
        && present(chunk.source().verifiedAt())
        && present(chunk.source().url())
        && HTTP_URL.matcher(chunk.source().url()).matches();
  }

  private static boolean within(String value, int maxLength) {
    return present(value) && value.length() <= maxLength;
  }

  private static boolean present(String value) {
    return value != null && !value.isBlank();
  }

  private static void sendSseErrorAndComplete(SseEmitter emitter, String code, String message) {
    try {
      String safeCode = code.replace("\"", "");
      String safeMessage = message.replace("\"", "");
      emitter.send(
          SseEmitter.event()
              .data(
                  "{\"type\":\"error\",\"data\":{\"code\":\""
                      + safeCode
                      + "\",\"message\":\""
                      + safeMessage
                      + "\",\"canRetry\":true}}"));
      emitter.send(SseEmitter.event().data("{\"type\":\"done\",\"data\":{\"status\":\"FAILED\"}}"));
      emitter.complete();
    } catch (Exception e) {
      emitter.completeWithError(e);
    }
  }

  private static boolean isClientDisconnect(Throwable error) {
    Throwable current = error;
    while (current != null) {
      if (current instanceof ClientDisconnectedException) {
        return true;
      }
      current = current.getCause();
    }
    return false;
  }

  private static final class ClientDisconnectedException extends RuntimeException {
    ClientDisconnectedException() {
      super("SSE client disconnected");
    }

    ClientDisconnectedException(Throwable cause) {
      super("SSE client disconnected", cause);
    }
  }

  public List<ChatSession> listSessions(UUID userId) {
    return repository.listSessions(userId);
  }

  public ChatSession getSession(UUID sessionId, UUID userId) {
    return repository
        .findSession(sessionId)
        .filter(s -> s.userId().equals(userId))
        .orElseThrow(() -> ApiException.notFound("Không tìm thấy phiên hội thoại."));
  }

  public List<ChatMessage> getMessages(UUID sessionId, UUID userId) {
    repository
        .findSession(sessionId)
        .filter(s -> s.userId().equals(userId))
        .orElseThrow(() -> ApiException.notFound("Không tìm thấy phiên hội thoại."));
    return repository.listMessages(sessionId, userId);
  }

  public boolean deleteSession(UUID sessionId, UUID userId) {
    boolean deleted = repository.deleteSession(sessionId, userId);
    if (!deleted) {
      throw ApiException.notFound("Không tìm thấy phiên hội thoại.");
    }
    return true;
  }

  public ChatFeedbackRecord submitFeedback(
      UUID messageId, UUID userId, ChatFeedbackRequest request) {
    if (request == null || request.reason() == null || request.reason().trim().isEmpty()) {
      throw ApiException.invalidRequest("Lý do đánh giá không được để trống.");
    }
    if (request.reason().trim().length() > MAX_FEEDBACK_REASON) {
      throw ApiException.invalidRequest("Lý do đánh giá quá dài.");
    }
    if (request.note() != null && request.note().trim().length() > MAX_FEEDBACK_NOTE) {
      throw ApiException.invalidRequest("Ghi chú đánh giá quá dài.");
    }

    ChatMessage message =
        repository
            .findMessage(messageId)
            .orElseThrow(() -> ApiException.notFound("Không tìm thấy tin nhắn."));

    ChatSession session =
        repository
            .findSession(message.sessionId())
            .filter(s -> s.userId().equals(userId))
            .orElseThrow(() -> ApiException.notFound("Không tìm thấy tin nhắn."));

    if (!"assistant".equals(message.role())) {
      throw ApiException.invalidRequest("Chỉ có thể đánh giá câu trả lời của trợ lý.");
    }

    String sharedQuestion = null;
    String sharedAnswer = null;

    if (request.shareConversation()) {
      List<ChatMessage> sessionMessages = repository.listMessages(session.id(), userId);
      String lastUserQuestion = null;
      for (ChatMessage m : sessionMessages) {
        if ("user".equals(m.role())) {
          lastUserQuestion = m.content();
        } else if (m.id().equals(messageId)) {
          sharedQuestion = lastUserQuestion;
          sharedAnswer = m.content();
          break;
        }
      }

      if (sharedQuestion == null || sharedQuestion.isBlank()) {
        throw ApiException.invalidRequest("Không tìm thấy câu hỏi liền trước để đính kèm hội thoại.");
      }
    }

    String normalizedNote = request.note() != null ? request.note().trim() : "";
    return repository.createFeedback(
        request.reason().trim(),
        PiiRedactor.redact(normalizedNote),
        PiiRedactor.redact(sharedQuestion),
        PiiRedactor.redact(sharedAnswer));
  }

  private void requireConsent(UUID userId) {
    ConsentQuery consents = consentQueries.getIfAvailable();
    if (consents == null) {
      throw ApiException.authNotConfigured();
    }
    if (!consents.healthDataProcessingAccepted(userId)) {
      throw ApiException.healthConsentRequired();
    }
  }
}
