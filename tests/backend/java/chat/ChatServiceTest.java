package chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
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
import shared.domain.SourceReference;
import shared.web.ApiException;

class ChatServiceTest {
  private InMemoryChatRepository repository;
  private PythonServiceClient aiClient;
  private ObjectProvider<SafetyEvaluator> safetyEvaluatorProvider;
  private SafetyEvaluator safetyEvaluator;
  private ObjectProvider<ConsentQuery> consentQueryProvider;
  private ConsentQuery consents;
  private ChatService chatService;

  @BeforeEach
  @SuppressWarnings("unchecked")
  void setUp() {
    repository = new InMemoryChatRepository();
    aiClient = mock(PythonServiceClient.class);
    safetyEvaluatorProvider = mock(ObjectProvider.class);
    safetyEvaluator = mock(SafetyEvaluator.class);
    when(safetyEvaluator.evaluateFacts(any(), any())).thenReturn(SafetyDecision.unavailable());
    when(safetyEvaluatorProvider.getIfAvailable()).thenReturn(safetyEvaluator);
    consentQueryProvider = mock(ObjectProvider.class);
    consents = mock(ConsentQuery.class);
    when(consents.healthDataProcessingAccepted(any(UUID.class))).thenReturn(true);
    when(consentQueryProvider.getIfAvailable()).thenReturn(consents);
    chatService =
        new ChatService(
            repository, aiClient, safetyEvaluatorProvider, new ObjectMapper(), consentQueryProvider);
  }

  @Test
  void ambiguousPainDoesNotMaskASpecificLocationAndClarificationIntentsAreExplicit() {
    ChatLexicon lexicon = ChatLexicon.loadDefault();
    assertThat(lexicon.extractFacts("Tôi bị đau ngực")).containsExactly("chest_pain");
    assertThat(lexicon.extractFacts("Tôi bị đau, chưa nói vị trí")).containsExactly("unspecified_pain");
    assertThat(lexicon.extractFacts("Tôi chỉ hỏi kiến thức về vệ sinh tay"))
        .containsExactlyInAnyOrder("general_hand_hygiene_question", "education_only");
    assertThat(lexicon.extractFacts("Muốn đặt lịch tư vấn dự phòng"))
        .containsExactly("preventive_consult_requested");
    assertThat(lexicon.extractFacts("Vết thương ngày càng sưng đỏ và có mủ"))
        .contains("wound_pus");
  }

  @Test
  void clarificationResumesOnlyOnExplicitAnswerInSameSession() {
    UUID user = UUID.randomUUID();
    UUID session = repository.createSession(user).id();
    when(safetyEvaluator.evaluateFacts(any(), eq(Set.of("routine_checkup_requested"))))
        .thenReturn(new SafetyDecision(SafetyDecision.Status.EVALUATED, CareLevel.INSUFFICIENT_INFO,
            List.of(), List.of("explicit_no_acute_symptoms"), List.of(), List.of()));
    chatService.send(user, new SendMessageRequest(session, "Muốn khám định kỳ", null));
    chatService.send(user, new SendMessageRequest(null, "Không có triệu chứng cấp tính", null));
    verify(safetyEvaluator).evaluateFacts(any(), eq(Set.of("explicit_no_acute_symptoms")));
    chatService.send(user, new SendMessageRequest(session, "Tôi không có triệu chứng cấp tính", null));
    verify(safetyEvaluator).evaluateFacts(any(),
        eq(Set.of("routine_checkup_requested", "explicit_no_acute_symptoms")));
    chatService.send(user, new SendMessageRequest(session, "Muốn khám định kỳ", null));
    chatService.send(user, new SendMessageRequest(session, "Khó thở nặng", null));
    verify(safetyEvaluator).evaluateFacts(any(), eq(Set.of("breathlessness", "severe_breathlessness")));
  }

  @Test
  void historicalClarificationsCannotAnswerNewQuestionsOrEraseSymptoms() {
    UUID user = UUID.randomUUID();
    UUID session = repository.createSession(user).id();
    chatService.send(user, new SendMessageRequest(session, "Tôi chỉ hỏi kiến thức về vệ sinh tay", null));
    chatService.send(user, new SendMessageRequest(session, "Không có triệu chứng hiện tại", null));
    chatService.send(user, new SendMessageRequest(session, "Muốn tư vấn dự phòng", null));
    verify(safetyEvaluator)
        .evaluateFacts("Muốn tư vấn dự phòng", Set.of("preventive_consult_requested"));

    chatService.send(user, new SendMessageRequest(session, "Tôi bị đau ngực", null));
    chatService.send(user, new SendMessageRequest(session, "Tôi bị ho", null));
    verify(safetyEvaluator).evaluateFacts("Tôi bị ho", Set.of("chest_pain", "cough"));
  }

  @Test
  void resolvedChestPainStaysClearedAcrossTurnsAndCanRecur() {
    UUID user = UUID.randomUUID();
    UUID session = repository.createSession(user).id();
    chatService.send(user, new SendMessageRequest(session, "Tôi bị đau ngực", null));
    chatService.send(user, new SendMessageRequest(session, "Tôi đã hết đau ngực", null));
    verify(safetyEvaluator).evaluateFacts("Tôi đã hết đau ngực", Set.of());
    chatService.send(user, new SendMessageRequest(session, "Bây giờ tôi đang khó thở", null));
    verify(safetyEvaluator).evaluateFacts("Bây giờ tôi đang khó thở", Set.of("breathlessness"));
    chatService.send(user, new SendMessageRequest(session, "Tôi lại đau ngực", null));
    verify(safetyEvaluator).evaluateFacts("Tôi lại đau ngực", Set.of("breathlessness", "chest_pain"));
  }

  @ParameterizedTest
  @ValueSource(strings = {"Tôi nói nhầm, tôi không bị đau ngực", "Tôi không còn đau ngực nữa"})
  void correctionRemovesOnlyTheNamedSymptom(String correction) {
    UUID user = UUID.randomUUID();
    UUID session = repository.createSession(user).id();
    chatService.send(user, new SendMessageRequest(session, "Tôi ho và đau ngực", null));
    chatService.send(user, new SendMessageRequest(session, correction, null));
    verify(safetyEvaluator).evaluateFacts(correction, Set.of("cough"));
    chatService.send(user, new SendMessageRequest(session, "Tôi khó thở", null));
    verify(safetyEvaluator).evaluateFacts("Tôi khó thở", Set.of("cough", "breathlessness"));
  }

  @Test
  void aHypotheticalWithAPresentMarkerDoesNotRetractChestPain() {
    UUID user = UUID.randomUUID();
    UUID session = repository.createSession(user).id();
    chatService.send(user, new SendMessageRequest(session, "Tôi bị đau ngực", null));
    chatService.send(user, new SendMessageRequest(session, "Nếu bây giờ tôi không đau ngực thì sao?", null));
    chatService.send(user, new SendMessageRequest(session, "Tôi khó thở", null));
    verify(safetyEvaluator).evaluateFacts("Tôi khó thở", Set.of("chest_pain", "breathlessness"));
  }

  @ParameterizedTest
  @ValueSource(strings = {"Tôi bị đau ngực kéo dài", "Tôi bị đau ngực đột ngột"})
  void retractingChestPainAlsoClearsItsQualifiers(String report) {
    UUID user = UUID.randomUUID();
    UUID session = repository.createSession(user).id();
    chatService.send(user, new SendMessageRequest(session, report, null));
    chatService.send(user, new SendMessageRequest(session, "Tôi nói nhầm, tôi không bị đau ngực", null));
    chatService.send(user, new SendMessageRequest(session, "Tôi khó thở", null));
    verify(safetyEvaluator).evaluateFacts("Tôi khó thở", Set.of("breathlessness"));
  }

  @Test
  void denyingDurationAloneDoesNotRemovePriorChestPain() {
    UUID user = UUID.randomUUID();
    UUID session = repository.createSession(user).id();
    chatService.send(user, new SendMessageRequest(session, "Tôi bị đau ngực", null));
    chatService.send(user, new SendMessageRequest(session, "Tôi không đau ngực kéo dài", null));
    chatService.send(user, new SendMessageRequest(session, "Tôi khó thở", null));
    verify(safetyEvaluator).evaluateFacts("Tôi khó thở", Set.of("chest_pain", "breathlessness"));
  }

  @Test
  void historyQuestionsAndOtherSessionsCannotClearCurrentSymptoms() {
    UUID user = UUID.randomUUID();
    UUID session = repository.createSession(user).id();
    chatService.send(user, new SendMessageRequest(session, "Tôi bị đau ngực", null));
    chatService.send(user, new SendMessageRequest(null, "Tôi không đau ngực", null));
    verify(safetyEvaluator).evaluateFacts("Tôi không đau ngực", Set.of());
    chatService.send(user, new SendMessageRequest(session, "Năm ngoái tôi không đau ngực", null));
    chatService.send(user, new SendMessageRequest(session, "Hôm qua tôi không đau ngực", null));
    chatService.send(user, new SendMessageRequest(session, "Nếu tôi không đau ngực thì sao?", null));
    chatService.send(user, new SendMessageRequest(session, "Tôi chưa hết đau ngực", null));
    chatService.send(user, new SendMessageRequest(session, "Không đau ngực là gì?", null));
    chatService.send(user, new SendMessageRequest(session, "Tôi khó thở", null));
    verify(safetyEvaluator).evaluateFacts("Tôi khó thở", Set.of("chest_pain", "breathlessness"));
  }

  @Test
  void safetyEventPrecedesUnavailableAnswerServiceError() throws Exception {
    when(safetyEvaluator.evaluateFacts(any(), any())).thenReturn(emergencyDecision());
    List<com.fasterxml.jackson.databind.JsonNode> events = streamEvents();
    assertThat(events.stream().map(event -> event.path("type").asText()).toList())
        .containsExactly("safety", "error", "done");
    assertThat(events.getFirst().path("data").path("careLevel").asText()).isEqualTo("EMERGENCY_NOW");
    assertThat(events.get(1).path("data").path("code").asText()).isEqualTo("AI_SERVICE_UNAVAILABLE");
  }

  @Test
  void safetyEventUsesM1DecisionAndFacilitiesNotDownstreamEcho() throws Exception {
    when(aiClient.configured()).thenReturn(true);
    when(safetyEvaluator.evaluateFacts(any(), any())).thenReturn(emergencyDecision());
    KnowledgeSearch knowledge = mock(KnowledgeSearch.class);
    when(knowledge.dataStatus()).thenReturn("DATABASE_RESULTS");
    when(knowledge.facilitiesBySpecialties(List.of("cardiology"))).thenReturn(List.of(
        new FacilitySummary("fac-1", "[TEST] Bệnh viện", List.of("cardiology"), "TP.HCM",
            "Địa chỉ mẫu", "https://example.invalid/fac",
            new SourceReference("src", "[TEST] Nguồn", "https://example.invalid/fac",
                "2026-11-01T00:00:00Z"))));
    chatService.setKnowledgeSearch(knowledge);
    doAnswer(invocation -> {
      PythonServiceClient.StreamConsumer consumer = invocation.getArgument(2);
      consumer.onLine("data: {\"type\":\"safety\",\"data\":{\"status\":\"UNAVAILABLE\"}}");
      consumer.onLine("data: {\"type\":\"done\",\"data\":{\"status\":\"COMPLETED\"}}");
      return null;
    }).when(aiClient).postStream(eq("/v1/chat/answer"), any(), any());

    List<com.fasterxml.jackson.databind.JsonNode> events = streamEvents();
    assertThat(events.stream().map(event -> event.path("type").asText()).toList())
        .containsExactly("safety", "done");
    var safety = events.getFirst().path("data");
    assertThat(safety.path("careLevel").asText()).isEqualTo("EMERGENCY_NOW");
    assertThat(safety.path("facilities").path(0).path("id").asText()).isEqualTo("fac-1");
  }

  private static SafetyDecision emergencyDecision() {
    return new SafetyDecision(SafetyDecision.Status.EVALUATED, CareLevel.EMERGENCY_NOW,
        List.of("rule-1"), List.of(), List.of("cardiology"), List.of());
  }

  private List<com.fasterxml.jackson.databind.JsonNode> streamEvents() throws Exception {
    var mvc = MockMvcBuilders.standaloneSetup(new StreamFixture(chatService)).build();
    MvcResult result = mvc.perform(get("/test/chat-stream")).andReturn();
    String body = mvc.perform(asyncDispatch(result)).andReturn().getResponse().getContentAsString();
    var events = new java.util.ArrayList<com.fasterxml.jackson.databind.JsonNode>();
    ObjectMapper mapper = new ObjectMapper();
    for (String line : body.lines().toList()) {
      if (line.startsWith("data:")) events.add(mapper.readTree(line.substring(5)));
    }
    return events;
  }

  // --- M2 → M4: KnowledgeRetriever chunks in the AI request (SCRUM-52) ---------------------------------

  @Test
  void approvedChunksFromTheRetrieverAreSentWithTheSafetyDecision() throws Exception {
    KnowledgeRetriever retriever = mock(KnowledgeRetriever.class);
    when(retriever.retrieve(any(), eq(5))).thenReturn(List.of(
        chunk("chunk-1", "https://example.invalid/a"),
        chunk("chunk-bad-url", "ftp://example.invalid/b")));
    useRetriever(retriever, 5);

    Map<String, Object> payload = sentPayload();

    assertThat(payload).containsKey("safety_decision");
    List<Map<String, Object>> chunks = chunksOf(payload);
    assertThat(chunks).hasSize(1);
    assertThat(chunks.getFirst())
        .containsEntry("id", "chunk-1")
        .containsEntry("title", "[TEST] Viêm da")
        .containsEntry("text", "[TEST] Bôi kem dưỡng ẩm.");
    assertThat(chunks.getFirst().get("source")).isEqualTo(Map.of(
        "id", "src-chunk-1", "name", "[TEST] Nguồn", "url", "https://example.invalid/a",
        "verifiedAt", "2026-11-01T00:00:00Z"));
  }

  @Test
  void aFailingRetrieverSendsNoChunksAndTheAnswerStillStreams() throws Exception {
    KnowledgeRetriever retriever = mock(KnowledgeRetriever.class);
    when(retriever.retrieve(any(), anyInt())).thenThrow(new IllegalStateException("[TEST] down"));
    useRetriever(retriever, 5);

    Map<String, Object> payload = sentPayload();

    assertThat(chunksOf(payload)).isEmpty();
    assertThat(lastEvents.stream().map(event -> event.path("type").asText()).toList())
        .containsExactly("safety", "done");
  }

  @Test
  void theNumberOfChunksFollowsConfigurationUpToTheAiServiceLimit() throws Exception {
    KnowledgeRetriever retriever = mock(KnowledgeRetriever.class);
    when(retriever.retrieve(any(), anyInt())).thenReturn(List.of(
        chunk("c1", "https://example.invalid/1"), chunk("c2", "https://example.invalid/2"),
        chunk("c3", "https://example.invalid/3")));
    useRetriever(retriever, 2);

    assertThat(chunksOf(sentPayload())).extracting(c -> c.get("id")).containsExactly("c1", "c2");
    verify(retriever).retrieve(any(), eq(2));

    chatService.setRagMaxChunks(500);
    sentPayload();
    verify(retriever).retrieve(any(), eq(KnowledgeRetriever.MAX_CHUNKS));
  }

  @Test
  void withoutARetrieverOrWithZeroChunksTheRequestCarriesNone() throws Exception {
    assertThat(chunksOf(sentPayload())).isEmpty();

    KnowledgeRetriever retriever = mock(KnowledgeRetriever.class);
    useRetriever(retriever, 0);
    assertThat(chunksOf(sentPayload())).isEmpty();
    verify(retriever, org.mockito.Mockito.never()).retrieve(any(), anyInt());
  }

  private List<com.fasterxml.jackson.databind.JsonNode> lastEvents = List.of();

  @SuppressWarnings("unchecked")
  private void useRetriever(KnowledgeRetriever retriever, int maxChunks) {
    ObjectProvider<KnowledgeRetriever> provider = mock(ObjectProvider.class);
    when(provider.getIfAvailable()).thenReturn(retriever);
    chatService.setKnowledgeRetrievers(provider);
    chatService.setRagMaxChunks(maxChunks);
  }

  /** Streams one message to a stubbed AI service and returns the body ChatService posted to it. */
  @SuppressWarnings("unchecked")
  private Map<String, Object> sentPayload() throws Exception {
    when(aiClient.configured()).thenReturn(true);
    AtomicReference<Object> body = new AtomicReference<>();
    doAnswer(invocation -> {
      body.set(invocation.getArgument(1));
      PythonServiceClient.StreamConsumer consumer = invocation.getArgument(2);
      consumer.onLine("data: {\"type\":\"done\",\"data\":{\"status\":\"COMPLETED\"}}");
      return null;
    }).when(aiClient).postStream(eq("/v1/chat/answer"), any(), any());
    lastEvents = streamEvents();
    return (Map<String, Object>) body.get();
  }

  @SuppressWarnings("unchecked")
  private static List<Map<String, Object>> chunksOf(Map<String, Object> payload) {
    assertThat(payload).containsKey("chunks");
    return (List<Map<String, Object>>) payload.get("chunks");
  }

  private static RetrievedChunk chunk(String id, String url) {
    return new RetrievedChunk(id, "[TEST] Viêm da", "[TEST] Bôi kem dưỡng ẩm.",
        new SourceReference("src-" + id, "[TEST] Nguồn", url, "2026-11-01T00:00:00Z"));
  }

  @RestController
  static class StreamFixture {
    private final ChatService service;

    StreamFixture(ChatService service) {
      this.service = service;
    }

    @GetMapping(value = "/test/chat-stream", produces = "text/event-stream")
    public SseEmitter stream() {
      return service.send(UUID.randomUUID(), new SendMessageRequest(null, "Tin nhắn kiểm thử", List.of()));
    }

    @GetMapping(value = "/test/chat-stream-turn", produces = "text/event-stream")
    public SseEmitter streamTurn(
        @RequestParam UUID userId,
        @RequestParam(required = false) UUID sessionId,
        @RequestParam String message,
        @RequestParam(required = false) UUID retryMessageId) {
      return service.send(
          userId, new SendMessageRequest(sessionId, message, List.of(), retryMessageId));
    }
  }

  private List<com.fasterxml.jackson.databind.JsonNode> streamTurnEvents(
      UUID userId, UUID sessionId, String message) throws Exception {
    return streamTurnEvents(userId, sessionId, message, null);
  }

  private List<com.fasterxml.jackson.databind.JsonNode> streamTurnEvents(
      UUID userId, UUID sessionId, String message, UUID retryMessageId) throws Exception {
    var mvc = MockMvcBuilders.standaloneSetup(new StreamFixture(chatService)).build();
    var req = get("/test/chat-stream-turn").param("userId", userId.toString()).param("message", message);
    if (sessionId != null) {
      req = req.param("sessionId", sessionId.toString());
    }
    if (retryMessageId != null) {
      req = req.param("retryMessageId", retryMessageId.toString());
    }
    MvcResult result = mvc.perform(req).andReturn();
    String body = mvc.perform(asyncDispatch(result)).andReturn().getResponse().getContentAsString();
    var events = new java.util.ArrayList<com.fasterxml.jackson.databind.JsonNode>();
    ObjectMapper mapper = new ObjectMapper();
    for (String line : body.lines().toList()) {
      if (line.startsWith("data:")) events.add(mapper.readTree(line.substring(5)));
    }
    return events;
  }

  @Test
  void sendRequiresHealthDataConsent() {
    UUID userId = UUID.randomUUID();
    when(consents.healthDataProcessingAccepted(userId)).thenReturn(false);

    assertThatThrownBy(
            () ->
                chatService.send(
                    userId, new SendMessageRequest(null, "Tôi bị sốt", List.of())))
        .isInstanceOf(ApiException.class)
        .satisfies(
            error -> {
              assertThat(((ApiException) error).status()).isEqualTo(org.springframework.http.HttpStatus.FORBIDDEN);
              assertThat(((ApiException) error).code()).isEqualTo("HEALTH_CONSENT_REQUIRED");
            });
  }

  @Test
  void sendRejectsEmptyOrTooLongMessages() {
    UUID userId = UUID.randomUUID();
    assertThatThrownBy(() -> chatService.send(userId, new SendMessageRequest(null, "", List.of())))
        .isInstanceOf(ApiException.class)
        .hasMessageContaining("Tin nhắn không được để trống");

    assertThatThrownBy(() -> chatService.send(userId, new SendMessageRequest(null, "a".repeat(4001), List.of())))
        .isInstanceOf(ApiException.class)
        .hasMessageContaining("Tin nhắn vượt quá độ dài tối đa");
  }

  @Test
  void sendCreatesSessionAndPersistsUserAndAssistantMessages() throws Exception {
    UUID userId = UUID.randomUUID();
    when(aiClient.configured()).thenReturn(true);

    doAnswer(
            invocation -> {
              PythonServiceClient.StreamConsumer consumer = invocation.getArgument(2);
              consumer.onLine("data: {\"type\":\"token\",\"data\":\"Xin chào! \"}");
              consumer.onLine("data: {\"type\":\"token\",\"data\":\"Tôi có thể giúp gì cho bạn?\"}");
              consumer.onLine("data: {\"type\":\"done\",\"data\":{\"status\":\"COMPLETED\"}}");
              return null;
            })
        .when(aiClient)
        .postStream(eq("/v1/chat/answer"), any(), any());

    SseEmitter emitter = chatService.send(userId, new SendMessageRequest(null, "Tôi bị sốt nhẹ", List.of()));
    assertThat(emitter).isNotNull();

    // Verify session was created
    List<ChatSession> sessions = chatService.listSessions(userId);
    assertThat(sessions).hasSize(1);
    UUID sessionId = sessions.get(0).id();

    // Wait briefly for async consumer to finish
    Thread.sleep(150);

    // Verify messages persisted
    List<ChatMessage> messages = chatService.getMessages(sessionId, userId);
    assertThat(messages).hasSize(2);
    assertThat(messages.get(0).role()).isEqualTo("user");
    assertThat(messages.get(0).content()).isEqualTo("Tôi bị sốt nhẹ");
    assertThat(messages.get(1).role()).isEqualTo("assistant");
    assertThat(messages.get(1).content()).isEqualTo("Xin chào! Tôi có thể giúp gì cho bạn?");
  }

  @Test
  @SuppressWarnings("unchecked")
  void sendDelegatesSafetyToM1EvaluatorAndOmitsRulesPayload() throws Exception {
    UUID userId = UUID.randomUUID();
    when(aiClient.configured()).thenReturn(true);

    SafetyDecision emergency =
        new SafetyDecision(
            SafetyDecision.Status.EVALUATED,
            CareLevel.EMERGENCY_NOW,
            List.of("rule-emerg"),
            List.of(),
            List.of("cardiology"),
            List.of(
                new SourceReference(
                    "src-1", "[TEST] Source", "https://example.invalid/rule", "2026-11-01T00:00:00Z")));
    when(safetyEvaluator.evaluateFacts(any(), any())).thenReturn(emergency);

    KnowledgeSearch knowledge = mock(KnowledgeSearch.class);
    when(knowledge.dataStatus()).thenReturn("DATABASE_RESULTS");
    when(knowledge.facilitiesBySpecialties(List.of("cardiology")))
        .thenReturn(
            List.of(
                new FacilitySummary(
                    "fac-1",
                    "[TEST] Bệnh viện mẫu",
                    List.of("cardiology"),
                    "TP.HCM",
                    "Địa chỉ mẫu",
                    "https://example.invalid/fac",
                    new SourceReference(
                        "fac-1", "[TEST] Source", "https://example.invalid/fac", "2026-11-01T00:00:00Z"))));
    chatService.setKnowledgeSearch(knowledge);

    AtomicReference<Map<String, Object>> capturedPayload = new AtomicReference<>();
    CountDownLatch streamFinished = new CountDownLatch(1);
    doAnswer(
            invocation -> {
              try {
                capturedPayload.set(invocation.getArgument(1));
                PythonServiceClient.StreamConsumer consumer = invocation.getArgument(2);
                consumer.onLine("data: {\"type\":\"safety\",\"data\":{\"status\":\"EVALUATED\",\"careLevel\":\"EMERGENCY_NOW\",\"specialtyIds\":[\"cardiology\"]}}");
                consumer.onLine("data: {\"type\":\"token\",\"data\":\"Hãy gọi 115 ngay.\"}");
                consumer.onLine("data: {\"type\":\"done\",\"data\":{\"status\":\"EMERGENCY_HANDLED\"}}");
              } finally {
                streamFinished.countDown();
              }
              return null;
            })
        .when(aiClient)
        .postStream(eq("/v1/chat/answer"), any(), any());

    chatService.send(
        userId,
        new SendMessageRequest(null, "Cho tôi hỏi về đau ngực và khó thở", List.of("fever", "custom_fact")));
    assertThat(streamFinished.await(2, TimeUnit.SECONDS)).isTrue();

    verify(safetyEvaluator)
        .evaluateFacts(
            eq("Cho tôi hỏi về đau ngực và khó thở"),
            eq(Set.of("chest_pain", "breathlessness", "fever")));

    Map<String, Object> payload = capturedPayload.get();
    assertThat(payload).containsKey("safety_decision").doesNotContainKey("rules");
    assertThat(payload.get("safety_decision")).isEqualTo(emergency);
    assertThat(Set.copyOf((List<?>) payload.get("facts")))
        .isEqualTo(Set.of("chest_pain", "breathlessness", "fever"));
    verify(knowledge).facilitiesBySpecialties(List.of("cardiology"));
  }

  @Test
  @SuppressWarnings("unchecked")
  void sendFailsClosedToUnavailableWhenSafetyEvaluatorThrows() throws Exception {
    UUID userId = UUID.randomUUID();
    when(aiClient.configured()).thenReturn(true);
    when(safetyEvaluator.evaluateFacts(any(), any()))
        .thenThrow(new IllegalStateException("database offline"));

    AtomicReference<Map<String, Object>> capturedPayload = new AtomicReference<>();
    CountDownLatch streamFinished = new CountDownLatch(1);
    doAnswer(
            invocation -> {
              try {
                capturedPayload.set(invocation.getArgument(1));
                PythonServiceClient.StreamConsumer consumer = invocation.getArgument(2);
                consumer.onLine("data: {\"type\":\"done\",\"data\":{\"status\":\"COMPLETED\"}}");
              } finally {
                streamFinished.countDown();
              }
              return null;
            })
        .when(aiClient)
        .postStream(eq("/v1/chat/answer"), any(), any());

    chatService.send(userId, new SendMessageRequest(null, "Tôi bị sốt", List.of()));
    assertThat(streamFinished.await(2, TimeUnit.SECONDS)).isTrue();

    Map<String, Object> payload = capturedPayload.get();
    assertThat(payload.get("safety_decision")).isEqualTo(SafetyDecision.unavailable());
  }

  @Test
  void sendStopsReadingAiStreamWhenClientDisconnects() throws Exception {
    UUID userId = UUID.randomUUID();
    when(aiClient.configured()).thenReturn(true);

    AtomicInteger linesConsumed = new AtomicInteger(0);
    AtomicBoolean abortedStream = new AtomicBoolean(false);
    SseEmitter[] emitterHolder = new SseEmitter[1];
    CountDownLatch emitterReady = new CountDownLatch(1);
    CountDownLatch streamFinished = new CountDownLatch(1);

    doAnswer(
            invocation -> {
              PythonServiceClient.StreamConsumer consumer = invocation.getArgument(2);
              try {
                emitterReady.await(2, TimeUnit.SECONDS);
                linesConsumed.incrementAndGet();
                consumer.onLine("data: {\"type\":\"token\",\"data\":\"Phần 1\"}");
                // Simulate disconnect/completion before chunk 2; next emitter.send throws IllegalStateException
                emitterHolder[0].complete();
                linesConsumed.incrementAndGet();
                consumer.onLine("data: {\"type\":\"token\",\"data\":\"Phần 2\"}");
              } catch (Exception ex) {
                abortedStream.set(true);
                throw ex;
              } finally {
                streamFinished.countDown();
              }
              return null;
            })
        .when(aiClient)
        .postStream(eq("/v1/chat/answer"), any(), any());

    emitterHolder[0] =
        chatService.send(userId, new SendMessageRequest(null, "Tôi bị sốt nhẹ", List.of()));
    emitterReady.countDown();

    assertThat(streamFinished.await(2, TimeUnit.SECONDS)).isTrue();
    assertThat(abortedStream.get()).isTrue();
    assertThat(linesConsumed.get()).isEqualTo(2);
  }

  @Test
  void lexiconUsesUnicodeWordBoundariesWithoutSubstringFalsePositives() {
    ChatLexicon lexicon = ChatLexicon.loadDefault();
    assertThat(lexicon.extractFacts("Xin cho tôi hỏi nhỏ về họ hàng")).doesNotContain("cough");
    assertThat(lexicon.extractFacts("Tôi bị ho khan")).contains("cough");
    assertThat(lexicon.extractFacts("NGÃ   QUỴ")).contains("collapsed");
  }

  @Test
  void getMessagesAndListSessionsEnforceOwnership() {
    UUID user1 = UUID.randomUUID();
    UUID user2 = UUID.randomUUID();

    ChatSession session1 = repository.createSession(user1);
    repository.addMessage(session1.id(), "user", "Hello from user 1");

    assertThat(chatService.listSessions(user1)).hasSize(1);
    assertThat(chatService.listSessions(user2)).isEmpty();

    assertThatThrownBy(() -> chatService.getMessages(session1.id(), user2))
        .isInstanceOf(ApiException.class)
        .hasMessageContaining("Không tìm thấy phiên hội thoại");

    assertThat(chatService.getMessages(session1.id(), user1)).hasSize(1);
  }

  @Test
  void deleteSessionOnlyWorksForOwner() {
    UUID user1 = UUID.randomUUID();
    UUID user2 = UUID.randomUUID();

    ChatSession session = repository.createSession(user1);

    assertThatThrownBy(() -> chatService.deleteSession(session.id(), user2))
        .isInstanceOf(ApiException.class)
        .hasMessageContaining("Không tìm thấy phiên hội thoại");

    assertThat(chatService.deleteSession(session.id(), user1)).isTrue();
    assertThat(chatService.listSessions(user1)).isEmpty();
  }

  @Test
  void sessionCountsMessagesAndTracksLastExchangeEvenForEmptySession() {
    UUID userId = UUID.randomUUID();
    ChatSession session = repository.createSession(userId);

    // Empty session has 0 messages and null lastMessageAt
    ChatSession fetchedEmpty = chatService.getSession(session.id(), userId);
    assertThat(fetchedEmpty.messageCount()).isZero();
    assertThat(fetchedEmpty.lastMessageAt()).isNull();

    List<ChatSession> listedEmpty = chatService.listSessions(userId);
    assertThat(listedEmpty).hasSize(1);
    assertThat(listedEmpty.get(0).messageCount()).isZero();
    assertThat(listedEmpty.get(0).lastMessageAt()).isNull();

    // Add 1st message
    ChatMessage msg1 = repository.addMessage(session.id(), "user", "Tin nhắn 1");
    ChatSession fetched1 = chatService.getSession(session.id(), userId);
    assertThat(fetched1.messageCount()).isEqualTo(1);
    assertThat(fetched1.lastMessageAt()).isEqualTo(msg1.createdAt());

    // Add 2nd message
    ChatMessage msg2 = repository.addMessage(session.id(), "assistant", "Tin nhắn 2");
    ChatSession fetched2 = chatService.getSession(session.id(), userId);
    assertThat(fetched2.messageCount()).isEqualTo(2);
    assertThat(fetched2.lastMessageAt()).isEqualTo(msg2.createdAt());

    List<ChatSession> listed = chatService.listSessions(userId);
    assertThat(listed).hasSize(1);
    assertThat(listed.get(0).messageCount()).isEqualTo(2);
    assertThat(listed.get(0).lastMessageAt()).isEqualTo(msg2.createdAt());
  }

  @Test
  void getSessionEnforcesOwnership() {
    UUID user1 = UUID.randomUUID();
    UUID user2 = UUID.randomUUID();
    ChatSession session = repository.createSession(user1);

    assertThatThrownBy(() -> chatService.getSession(session.id(), user2))
        .isInstanceOf(ApiException.class)
        .hasMessageContaining("Không tìm thấy phiên hội thoại");

    assertThat(chatService.getSession(session.id(), user1).id()).isEqualTo(session.id());
  }

  @Test
  void deleteSessionIsPermanentAndCleansUpEverything() {
    UUID userId = UUID.randomUUID();
    ChatSession session = repository.createSession(userId);
    repository.addMessage(session.id(), "user", "Câu hỏi kiểm thử");

    assertThat(chatService.deleteSession(session.id(), userId)).isTrue();

    // Subsequent access returns not found
    assertThatThrownBy(() -> chatService.getSession(session.id(), userId))
        .isInstanceOf(ApiException.class)
        .hasMessageContaining("Không tìm thấy phiên hội thoại");

    assertThatThrownBy(() -> chatService.getMessages(session.id(), userId))
        .isInstanceOf(ApiException.class)
        .hasMessageContaining("Không tìm thấy phiên hội thoại");

    assertThatThrownBy(() -> chatService.deleteSession(session.id(), userId))
        .isInstanceOf(ApiException.class)
        .hasMessageContaining("Không tìm thấy phiên hội thoại");
  }

  @Test
  void submitFeedbackAttachesPrecedingUserQuestionWhenOptedIn() {
    UUID userId = UUID.randomUUID();
    ChatSession session = repository.createSession(userId);
    ChatMessage userMsg = repository.addMessage(session.id(), "user", "Tôi bị sốt nên uống gì?");
    ChatMessage assistantMsg = repository.addMessage(session.id(), "assistant", "Bạn nên uống nhiều nước.");

    // With shareConversation = true
    ChatFeedbackRecord feedback =
        chatService.submitFeedback(
            assistantMsg.id(), userId, new ChatFeedbackRequest("INCORRECT", "Cần chi tiết hơn", true));

    assertThat(feedback.reason()).isEqualTo("INCORRECT");
    assertThat(feedback.note()).isEqualTo("Cần chi tiết hơn");
    assertThat(feedback.sharedQuestion()).isEqualTo("Tôi bị sốt nên uống gì?");
    assertThat(feedback.sharedAnswer()).isEqualTo("Bạn nên uống nhiều nước.");

    // With shareConversation = false
    ChatFeedbackRecord feedbackNoShare =
        chatService.submitFeedback(
            assistantMsg.id(), userId, new ChatFeedbackRequest("OTHER", "Góp ý chung", false));

    assertThat(feedbackNoShare.sharedQuestion()).isNull();
    assertThat(feedbackNoShare.sharedAnswer()).isNull();
  }

  @Test
  void submitFeedbackRejectsUserMessageRole() {
    UUID userId = UUID.randomUUID();
    ChatSession session = repository.createSession(userId);
    ChatMessage userMsg = repository.addMessage(session.id(), "user", "Tin nhắn câu hỏi");

    assertThatThrownBy(
            () ->
                chatService.submitFeedback(
                    userMsg.id(), userId, new ChatFeedbackRequest("OTHER", "Đánh giá nhầm", false)))
        .isInstanceOf(ApiException.class)
        .hasMessageContaining("Chỉ có thể đánh giá câu trả lời của trợ lý");
  }

  @Test
  void submitFeedbackRejectsOptInWhenNoPrecedingQuestion() {
    UUID userId = UUID.randomUUID();
    ChatSession session = repository.createSession(userId);
    ChatMessage assistantMsg = repository.addMessage(session.id(), "assistant", "Câu trả lời mồ côi.");

    assertThatThrownBy(
            () ->
                chatService.submitFeedback(
                    assistantMsg.id(), userId, new ChatFeedbackRequest("OTHER", "Không có câu hỏi", true)))
        .isInstanceOf(ApiException.class)
        .hasMessageContaining("Không tìm thấy câu hỏi liền trước");
  }

  @Test
  void submitFeedbackRejectsAReasonOrNoteOverTheLimit() {
    UUID userId = UUID.randomUUID();
    ChatSession session = repository.createSession(userId);
    ChatMessage assistantMsg = repository.addMessage(session.id(), "assistant", "Câu trả lời.");

    assertThatThrownBy(() -> chatService.submitFeedback(
            assistantMsg.id(), userId, new ChatFeedbackRequest("a".repeat(201), "", false)))
        .isInstanceOf(ApiException.class)
        .hasMessageContaining("Lý do");
    assertThatThrownBy(() -> chatService.submitFeedback(
            assistantMsg.id(), userId, new ChatFeedbackRequest("OTHER", "a".repeat(3001), false)))
        .isInstanceOf(ApiException.class)
        .hasMessageContaining("Ghi chú");
  }

  @Test
  void redactingALongTextWithoutAContactStaysFast() {
    String longText = "a".repeat(200_000);

    String redacted = org.junit.jupiter.api.Assertions.assertTimeoutPreemptively(
        java.time.Duration.ofSeconds(5), () -> PiiRedactor.redact(longText));

    assertThat(redacted).isEqualTo(longText);
  }

  @Test
  void submitFeedbackSanitizesEmailAndPhoneNumber() {
    UUID userId = UUID.randomUUID();
    ChatSession session = repository.createSession(userId);
    repository.addMessage(
        session.id(), "user", "Email của tôi là benhnhan@gmail.com và sđt 0987654321, tôi bị sốt.");
    ChatMessage assistantMsg =
        repository.addMessage(
            session.id(), "assistant", "Bạn có thể liên hệ tổng đài hỗ trợ 02812345678 hoặc support@med.vn.");

    ChatFeedbackRecord feedback =
        chatService.submitFeedback(
            assistantMsg.id(), userId, new ChatFeedbackRequest("OTHER", "Cần bảo mật", true));

    assertThat(feedback.sharedQuestion())
        .isEqualTo("Email của tôi là [REDACTED_EMAIL] và sđt [REDACTED_PHONE], tôi bị sốt.");
    assertThat(feedback.sharedAnswer())
        .isEqualTo("Bạn có thể liên hệ tổng đài hỗ trợ [REDACTED_PHONE] hoặc [REDACTED_EMAIL].");
  }

  @Test
  void twoTurnsInOneSessionIncludingClarificationReplyPersistUnderSingleSession() throws Exception {
    UUID userId = UUID.randomUUID();
    when(aiClient.configured()).thenReturn(true);

    SafetyDecision clarifyDecision =
        new SafetyDecision(
            SafetyDecision.Status.EVALUATED,
            CareLevel.INSUFFICIENT_INFO,
            List.of("rule-clarify"),
            List.of("onset"),
            List.of(),
            List.of());
    SafetyDecision consultDecision =
        new SafetyDecision(
            SafetyDecision.Status.EVALUATED,
            CareLevel.ROUTINE_CONSULT,
            List.of("rule-consult"),
            List.of(),
            List.of("general_internal"),
            List.of());
    when(safetyEvaluator.evaluateFacts(any(), any()))
        .thenReturn(clarifyDecision, consultDecision);

    AtomicInteger turnCall = new AtomicInteger(0);
    doAnswer(
            invocation -> {
              int call = turnCall.incrementAndGet();
              PythonServiceClient.StreamConsumer consumer = invocation.getArgument(2);
              if (call == 1) {
                consumer.onLine("data: {\"type\":\"token\",\"data\":\"Bạn bị từ khi nào?\"}");
                consumer.onLine(
                    "data: {\"type\":\"done\",\"data\":{\"status\":\"CLARIFICATION_NEEDED\",\"missingFields\":[\"onset\"]}}");
              } else {
                consumer.onLine(
                    "data: {\"type\":\"token\",\"data\":\"Bạn nên theo dõi thêm và đi khám Nội tổng quát.\"}");
                consumer.onLine("data: {\"type\":\"done\",\"data\":{\"status\":\"COMPLETED\"}}");
              }
              return null;
            })
        .when(aiClient)
        .postStream(eq("/v1/chat/answer"), any(), any());

    List<com.fasterxml.jackson.databind.JsonNode> turn1Events =
        streamTurnEvents(userId, null, "Tôi thấy không khỏe mấy hôm nay.");
    String returnedSessionId = turn1Events.getFirst().path("data").path("sessionId").asText();
    assertThat(returnedSessionId).isNotBlank();
    UUID sessionId = UUID.fromString(returnedSessionId);
    assertThat(turn1Events.getLast().path("type").asText()).isEqualTo("done");

    List<com.fasterxml.jackson.databind.JsonNode> turn2Events =
        streamTurnEvents(userId, sessionId, "Tôi bị từ sáng nay và hơi sốt.");
    assertThat(turn2Events.getFirst().path("data").path("sessionId").asText())
        .isEqualTo(returnedSessionId);
    assertThat(turn2Events.getLast().path("type").asText()).isEqualTo("done");

    List<ChatSession> sessions = chatService.listSessions(userId);
    assertThat(sessions).hasSize(1);
    assertThat(sessions.getFirst().id()).isEqualTo(sessionId);

    List<ChatMessage> messages = chatService.getMessages(sessionId, userId);
    assertThat(messages).hasSize(4);
    assertThat(messages.get(0).role()).isEqualTo("user");
    assertThat(messages.get(0).content()).isEqualTo("Tôi thấy không khỏe mấy hôm nay.");
    assertThat(messages.get(1).role()).isEqualTo("assistant");
    assertThat(messages.get(1).content()).isEqualTo("Bạn bị từ khi nào?");
    assertThat(messages.get(2).role()).isEqualTo("user");
    assertThat(messages.get(2).content()).isEqualTo("Tôi bị từ sáng nay và hơi sốt.");
    assertThat(messages.get(3).role()).isEqualTo("assistant");
    assertThat(messages.get(3).content())
        .isEqualTo("Bạn nên theo dõi thêm và đi khám Nội tổng quát.");
  }

  @Test
  void retryAfterPostSafetyAiFailureReusesUserMessageAndAllowsSeparateIdenticalTurn()
      throws Exception {
    UUID userId = UUID.randomUUID();
    when(aiClient.configured()).thenReturn(true);

    SafetyDecision consultDecision =
        new SafetyDecision(
            SafetyDecision.Status.EVALUATED,
            CareLevel.ROUTINE_CONSULT,
            List.of("rule-consult"),
            List.of(),
            List.of("general_internal"),
            List.of());
    when(safetyEvaluator.evaluateFacts(any(), any())).thenReturn(consultDecision);

    AtomicInteger turnCall = new AtomicInteger(0);
    doAnswer(
            invocation -> {
              int call = turnCall.incrementAndGet();
              if (call == 1) {
                throw new RuntimeException("AI timeout");
              }
              PythonServiceClient.StreamConsumer consumer = invocation.getArgument(2);
              if (call == 2) {
                consumer.onLine("data: {\"type\":\"token\",\"data\":\"Bạn nên nghỉ ngơi và theo dõi.\"}");
              } else {
                consumer.onLine("data: {\"type\":\"token\",\"data\":\"Nếu triệu chứng tăng hãy đi khám.\"}");
              }
              consumer.onLine("data: {\"type\":\"done\",\"data\":{\"status\":\"COMPLETED\"}}");
              return null;
            })
        .when(aiClient)
        .postStream(eq("/v1/chat/answer"), any(), any());

    List<com.fasterxml.jackson.databind.JsonNode> firstAttempt =
        streamTurnEvents(userId, null, "Tôi bị sốt nhẹ từ sáng nay");
    UUID sessionId = UUID.fromString(firstAttempt.getFirst().path("data").path("sessionId").asText());
    UUID userMessageId =
        UUID.fromString(firstAttempt.getFirst().path("data").path("userMessageId").asText());
    assertThat(firstAttempt.get(1).path("type").asText()).isEqualTo("error");
    assertThat(firstAttempt.get(2).path("data").path("status").asText()).isEqualTo("FAILED");
    assertThat(chatService.getMessages(sessionId, userId)).hasSize(1);

    List<com.fasterxml.jackson.databind.JsonNode> retryAttempt =
        streamTurnEvents(userId, sessionId, "Tôi bị sốt nhẹ từ sáng nay", userMessageId);
    assertThat(retryAttempt.getFirst().path("data").path("sessionId").asText())
        .isEqualTo(sessionId.toString());
    assertThat(retryAttempt.getFirst().path("data").path("userMessageId").asText())
        .isEqualTo(userMessageId.toString());
    assertThat(retryAttempt.getLast().path("type").asText()).isEqualTo("done");

    List<ChatMessage> afterRetry = chatService.getMessages(sessionId, userId);
    assertThat(afterRetry).hasSize(2);
    assertThat(afterRetry.get(0).id()).isEqualTo(userMessageId);
    assertThat(afterRetry.get(0).role()).isEqualTo("user");
    assertThat(afterRetry.get(0).content()).isEqualTo("Tôi bị sốt nhẹ từ sáng nay");
    assertThat(afterRetry.get(1).role()).isEqualTo("assistant");
    assertThat(afterRetry.get(1).content()).isEqualTo("Bạn nên nghỉ ngơi và theo dõi.");

    List<com.fasterxml.jackson.databind.JsonNode> secondTurn =
        streamTurnEvents(userId, sessionId, "Tôi bị sốt nhẹ từ sáng nay");
    UUID secondUserMessageId =
        UUID.fromString(secondTurn.getFirst().path("data").path("userMessageId").asText());
    assertThat(secondUserMessageId).isNotEqualTo(userMessageId);

    List<ChatMessage> afterSecondTurn = chatService.getMessages(sessionId, userId);
    assertThat(afterSecondTurn).hasSize(4);
    assertThat(afterSecondTurn.get(0).id()).isEqualTo(userMessageId);
    assertThat(afterSecondTurn.get(2).id()).isEqualTo(secondUserMessageId);
    assertThat(afterSecondTurn.get(2).role()).isEqualTo("user");
    assertThat(afterSecondTurn.get(2).content()).isEqualTo("Tôi bị sốt nhẹ từ sáng nay");
    assertThat(afterSecondTurn.get(3).role()).isEqualTo("assistant");
  }

  @Test
  void retryMessageIdValidationRejectsInvalidStates() {
    UUID userId = UUID.randomUUID();
    ChatSession session = repository.createSession(userId);
    ChatMessage userMsg = repository.addMessage(session.id(), "user", "Câu hỏi gốc");

    assertThatThrownBy(
            () ->
                chatService.send(
                    userId, new SendMessageRequest(null, "Câu hỏi gốc", List.of(), userMsg.id())))
        .isInstanceOf(ApiException.class)
        .satisfies(
            ex -> {
              ApiException apiEx = (ApiException) ex;
              assertThat(apiEx.status()).isEqualTo(HttpStatus.BAD_REQUEST);
              assertThat(apiEx.code()).isEqualTo("INVALID_REQUEST");
            });

    assertThatThrownBy(
            () ->
                chatService.send(
                    userId,
                    new SendMessageRequest(session.id(), "Câu hỏi khác", List.of(), userMsg.id())))
        .isInstanceOf(ApiException.class)
        .satisfies(
            ex -> {
              ApiException apiEx = (ApiException) ex;
              assertThat(apiEx.status()).isEqualTo(HttpStatus.BAD_REQUEST);
              assertThat(apiEx.code()).isEqualTo("RETRY_MESSAGE_EXPIRED");
            });

    UUID otherUser = UUID.randomUUID();
    assertThatThrownBy(
            () ->
                chatService.send(
                    otherUser,
                    new SendMessageRequest(session.id(), "Câu hỏi gốc", List.of(), userMsg.id())))
        .isInstanceOf(ApiException.class)
        .satisfies(ex -> assertThat(((ApiException) ex).status()).isEqualTo(HttpStatus.NOT_FOUND));

    repository.addMessage(session.id(), "assistant", "Câu trả lời đã lưu");
    assertThatThrownBy(
            () ->
                chatService.send(
                    userId,
                    new SendMessageRequest(session.id(), "Câu hỏi gốc", List.of(), userMsg.id())))
        .isInstanceOf(ApiException.class)
        .satisfies(
            ex -> {
              ApiException apiEx = (ApiException) ex;
              assertThat(apiEx.status()).isEqualTo(HttpStatus.BAD_REQUEST);
              assertThat(apiEx.code()).isEqualTo("RETRY_MESSAGE_EXPIRED");
            });
    assertThat(chatService.getMessages(session.id(), userId)).hasSize(2);
  }

  @Test
  void streamDoneEventIncludesPersistedAssistantMessageIdAndAcceptsFeedbackImmediately()
      throws Exception {
    UUID userId = UUID.randomUUID();
    when(aiClient.configured()).thenReturn(true);
    doAnswer(
            invocation -> {
              PythonServiceClient.StreamConsumer consumer = invocation.getArgument(2);
              consumer.onLine("data: {\"type\":\"token\",\"data\":\"Bạn nên \"}");
              consumer.onLine("data: {\"type\":\"token\",\"data\":\"uống đủ nước.\"}");
              consumer.onLine("data: {\"type\":\"done\",\"data\":{\"status\":\"COMPLETED\"}}");
              return null;
            })
        .when(aiClient)
        .postStream(eq("/v1/chat/answer"), any(), any());

    List<com.fasterxml.jackson.databind.JsonNode> events =
        streamTurnEvents(userId, null, "Tôi bị khát nước");

    assertThat(events.stream().map(event -> event.path("type").asText()).toList())
        .containsExactly("safety", "token", "token", "done");

    UUID sessionId = UUID.fromString(events.getFirst().path("data").path("sessionId").asText());
    String doneAssistantMessageId =
        events.getLast().path("data").path("assistantMessageId").asText();
    assertThat(doneAssistantMessageId).isNotBlank();
    UUID assistantMessageId = UUID.fromString(doneAssistantMessageId);

    List<ChatMessage> persisted = chatService.getMessages(sessionId, userId);
    assertThat(persisted).hasSize(2);
    assertThat(persisted.get(1).role()).isEqualTo("assistant");
    assertThat(persisted.get(1).id()).isEqualTo(assistantMessageId);
    assertThat(persisted.get(1).content()).isEqualTo("Bạn nên uống đủ nước.");

    ChatFeedbackRecord feedback =
        chatService.submitFeedback(
            assistantMessageId, userId, new ChatFeedbackRequest("HELPFUL", "", false));
    assertThat(feedback.reason()).isEqualTo("HELPFUL");
    assertThat(feedback.note()).isEmpty();
    assertThat(feedback.sharedQuestion()).isNull();
    assertThat(feedback.sharedAnswer()).isNull();
  }

  @Test
  void submitFeedbackSanitizesEmailAndPhoneNumberInNote() {
    UUID userId = UUID.randomUUID();
    ChatSession session = repository.createSession(userId);
    repository.addMessage(session.id(), "user", "Tôi bị đau đầu.");
    ChatMessage assistantMsg =
        repository.addMessage(session.id(), "assistant", "Bạn nên nghỉ ngơi.");

    ChatFeedbackRecord feedback =
        chatService.submitFeedback(
            assistantMsg.id(),
            userId,
            new ChatFeedbackRequest(
                "INCORRECT", "Liên hệ benhnhan@example.test hoặc 0912345678 nhé.", false));

    assertThat(feedback.note())
        .doesNotContain("benhnhan@example.test", "0912345678")
        .isEqualTo("Liên hệ [REDACTED_EMAIL] hoặc [REDACTED_PHONE] nhé.");
    assertThat(feedback.sharedQuestion()).isNull();
    assertThat(feedback.sharedAnswer()).isNull();
  }

  @Test
  void sendMessageScopesObservedFactsBeforeEvaluateFactsForPlainAndFactAugmentedInputs()
      throws Exception {
    UUID userId = UUID.randomUUID();
    when(aiClient.configured()).thenReturn(true);
    when(safetyEvaluator.evaluateFacts(any(), any())).thenReturn(SafetyDecision.unavailable());
    doAnswer(
            invocation -> {
              PythonServiceClient.StreamConsumer consumer = invocation.getArgument(2);
              consumer.onLine("data: {\"type\":\"token\",\"data\":\"Đã ghi nhận.\"}");
              consumer.onLine("data: {\"type\":\"done\",\"data\":{\"status\":\"COMPLETED\"}}");
              return null;
            })
        .when(aiClient)
        .postStream(eq("/v1/chat/answer"), any(), any());

    List<com.fasterxml.jackson.databind.JsonNode> negatedEvents =
        streamTurnEvents(userId, null, "Tôi không bị khó thở nặng");
    assertThat(negatedEvents.getFirst().path("type").asText()).isEqualTo("safety");
    assertThat(negatedEvents.getFirst().path("data").path("status").asText())
        .isEqualTo("UNAVAILABLE");
    verify(safetyEvaluator).evaluateFacts("Tôi không bị khó thở nặng", Set.of());

    streamTurnEvents(userId, null, "Không đau ngực nhưng đang khó thở rất nặng");
    verify(safetyEvaluator)
        .evaluateFacts(
            "Không đau ngực nhưng đang khó thở rất nặng",
            Set.of("breathlessness", "severe_breathlessness"));

    streamTurnEvents(userId, null, "Tôi không sốt\n❤️ Tôi đang khó thở nặng");
    verify(safetyEvaluator)
        .evaluateFacts(
            eq("Tôi không sốt;❤️ Tôi đang khó thở nặng"),
            eq(Set.of("breathlessness", "severe_breathlessness")));

    // Only configured fact IDs are accepted from the structured field.
    var augmentedEmitter =
        chatService.send(
            userId, new SendMessageRequest(
                null, "Không đau ngực", List.of(" fever ", "  ", "unknown_test_label"), null));
    verify(safetyEvaluator).evaluateFacts("Không đau ngực", Set.of("fever"));
    assertThat(augmentedEmitter).isNotNull();
  }

  @Test
  void sendMessageRedactsEmailAndPhoneBeforeCallingAi() throws Exception {
    UUID userId = UUID.randomUUID();
    when(aiClient.configured()).thenReturn(true);
    when(safetyEvaluator.evaluateFacts(any(), any())).thenReturn(SafetyDecision.unavailable());
    java.util.concurrent.atomic.AtomicReference<Map<?, ?>> capturedPayload =
        new java.util.concurrent.atomic.AtomicReference<>();
    doAnswer(
            invocation -> {
              capturedPayload.set(invocation.getArgument(1));
              PythonServiceClient.StreamConsumer consumer = invocation.getArgument(2);
              consumer.onLine("data: {\"type\":\"token\",\"data\":\"Đã tiếp nhận.\"}");
              consumer.onLine("data: {\"type\":\"done\",\"data\":{\"status\":\"COMPLETED\"}}");
              return null;
            })
        .when(aiClient)
        .postStream(eq("/v1/chat/answer"), any(), any());

    UUID sessionId = repository.createSession(userId).id();
    streamTurnEvents(userId, sessionId, "Tôi bị sốt, liên hệ benhnhan@example.test hoặc 0912345678");

    assertThat(capturedPayload.get()).isNotNull();
    assertThat(capturedPayload.get().get("session_id")).isNotEqualTo(sessionId.toString());
    String sentMessage = String.valueOf(capturedPayload.get().get("message"));
    assertThat(sentMessage)
        .doesNotContain("benhnhan@example.test", "0912345678")
        .isEqualTo("Tôi bị sốt, liên hệ [REDACTED_EMAIL] hoặc [REDACTED_PHONE]");
  }

  @Test
  @ExtendWith(OutputCaptureExtension.class)
  void aiStreamFailureLogsOnlyOperationalMetadata(CapturedOutput output) throws Exception {
    UUID userId = UUID.randomUUID();
    UUID sessionId = repository.createSession(userId).id();
    String privateMarker = "synthetic-private-message";
    when(aiClient.configured()).thenReturn(true);
    doAnswer(invocation -> { throw new IllegalStateException(privateMarker); })
        .when(aiClient)
        .postStream(eq("/v1/chat/answer"), any(), any());

    streamTurnEvents(userId, sessionId, "Câu hỏi thử nghiệm");

    assertThat(output.getAll())
        .contains("AI streaming failed (IllegalStateException)")
        .doesNotContain(privateMarker, sessionId.toString());
  }

  @Test
  void sendMessageInheritsFactsFromPreviousUserTurnsInSameSession() throws Exception {
    UUID userId = UUID.randomUUID();
    when(aiClient.configured()).thenReturn(true);
    when(safetyEvaluator.evaluateFacts(any(), any())).thenReturn(SafetyDecision.unavailable());
    doAnswer(
            invocation -> {
              PythonServiceClient.StreamConsumer consumer = invocation.getArgument(2);
              consumer.onLine("data: {\"type\":\"token\",\"data\":\"Đã ghi nhận.\"}");
              consumer.onLine("data: {\"type\":\"done\",\"data\":{\"status\":\"COMPLETED\"}}");
              return null;
            })
        .when(aiClient)
        .postStream(eq("/v1/chat/answer"), any(), any());

    List<com.fasterxml.jackson.databind.JsonNode> turn1 =
        streamTurnEvents(userId, null, "Tôi không bị sốt nhưng đang đau ngực");
    UUID sessionId = UUID.fromString(turn1.getFirst().path("data").path("sessionId").asText());
    verify(safetyEvaluator)
        .evaluateFacts("Tôi không bị sốt nhưng đang đau ngực", Set.of("chest_pain"));

    streamTurnEvents(userId, sessionId, "Bây giờ tôi đang khó thở nặng");
    verify(safetyEvaluator)
        .evaluateFacts(
            "Bây giờ tôi đang khó thở nặng",
            Set.of("chest_pain", "breathlessness", "severe_breathlessness"));
  }
}
