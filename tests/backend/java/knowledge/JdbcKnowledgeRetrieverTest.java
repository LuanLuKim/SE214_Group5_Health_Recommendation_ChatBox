package knowledge;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import knowledge.api.KnowledgeRetriever;
import knowledge.api.KnowledgeRetriever.RetrievedChunk;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.jdbc.core.simple.JdbcClient;
import support.TestDatabase;

/** Real V025, isolated synthetic fixtures, and no network/LLM calls. */
class JdbcKnowledgeRetrieverTest {
  private JdbcClient db;
  private JdbcKnowledgeRetriever retriever;
  private UUID article;

  @BeforeEach
  void setup() {
    db = JdbcClient.create(TestDatabase.fresh());
    retriever = new JdbcKnowledgeRetriever(db, "tôi,bị,thì,phải,làm,sao", 2);
    article = article();
  }

  @Test
  void findsVietnameseHeadingAndBodyTermsAndReturnsTheExactCitation() {
    UUID id = chunk(article, "[TEST] Dưỡng ẩm", "[TEST] Chăm sóc da và nghỉ ngơi.");
    db.sql("UPDATE knowledge.chunks SET source_url = ? WHERE id = ?")
        .params("https://example.invalid/exact-chunk#section", id).update();

    List<RetrievedChunk> result = retriever.retrieve("dưỡng chăm", 5);

    assertThat(result).hasSize(1);
    assertThat(result.getFirst()).isEqualTo(new RetrievedChunk(id.toString(), "[TEST] Bài viết đã duyệt",
        "[TEST] Chăm sóc da và nghỉ ngơi.", new shared.domain.SourceReference(article.toString(),
            "[TEST] Nguồn", "https://example.invalid/exact-chunk#section", "2026-11-03T08:17:52.274Z")));
    assertThat(retriever.retrieve("chă", 5)).isEmpty(); // Full tokens, no substring fallback.
    assertThat(retriever.retrieve("khôngtồntại", 5)).isEmpty();
  }

  @Test
  void answersAnEverydayQuestionThatHasWordsTheChunkDoesNotContain() {
    UUID itch = chunk(article, "[TEST] Ngứa da", "[TEST] Nên dưỡng ẩm và tránh gãi.");
    chunk(article, "[TEST] Mất ngủ", "[TEST] Đi ngủ đúng giờ.");

    assertThat(ids(retriever.retrieve("Tôi bị ngứa da thì phải làm sao?", 5))).containsExactly(itch);
    assertThat(ids(retriever.retrieve("ngứa da kéo dài nhiều ngày", 5))).containsExactly(itch);
    assertThat(retriever.retrieve("Tôi thì phải làm sao?", 5)).isEmpty(); // Only filler words.
  }

  @Test
  void findsComposedTextForAQuestionTypedWithCombiningMarks() {
    UUID id = chunk(article, "[TEST] Dưỡng ẩm", "[TEST] Chăm sóc da.");
    String typed = java.text.Normalizer.normalize("dưỡng ẩm", java.text.Normalizer.Form.NFD);

    assertThat(ids(retriever.retrieve(typed, 5))).containsExactly(id);
  }

  @Test
  void concentratedEvidenceOutranksAnIncidentalExtraTerm() {
    UUID incidental = chunk(article, "[TEST]", "[TEST] nghĩa đái tháo đường 2");
    UUID focused = chunk(article, "[TEST] Đái tháo đường típ 2",
        "[TEST] Đái tháo đường típ 2. Đái tháo đường típ 2.");

    assertThat(ids(retriever.retrieve("Đái tháo đường tuýp 2 nghĩa", 5)))
        .containsExactly(focused, incidental);
  }

  @Test
  void prefersAnotherSourceAfterTwoPassagesAndBackfillsWhenNeeded() {
    UUID first = chunk(article, "[TEST]", "alpha beta alpha beta alpha beta alpha beta");
    UUID second = chunk(article, "[TEST]", "alpha beta alpha beta alpha beta");
    UUID third = chunk(article, "[TEST]", "alpha beta alpha beta");
    UUID other = chunk(article, "[TEST]", "alpha beta");
    db.sql("UPDATE knowledge.chunks SET source_url = ? WHERE id = ?")
        .params("https://example.invalid/other", other).update();

    assertThat(ids(retriever.retrieve("alpha beta", 3))).containsExactly(first, second, other);
    assertThat(ids(retriever.retrieve("alpha beta", 5))).containsExactly(first, second, other, third);
  }

  @Test
  void ordersByRelevanceBeforeIdAndNeedsTheMinimumNumberOfQueryTerms() {
    UUID weak = chunk(article, "[TEST]", "[TEST] alpha filler filler filler filler beta");
    UUID strong = chunk(article, "[TEST]", "[TEST] alpha beta alpha beta alpha beta");
    chunk(article, "[TEST]", "[TEST] alpha only");

    assertThat(ids(retriever.retrieve("alpha beta", 20))).containsExactly(strong, weak);
    assertThat(ids(retriever.retrieve("alpha | beta", 20))).containsExactly(strong, weak);
    assertThat(retriever.retrieve("alpha') OR 1=1 --", 20)).isEmpty();
    assertThat(retriever.retrieve("' & | ! : *", 20)).isEmpty();
  }

  @Test
  void rechecksParentApprovalVerificationAndSyntheticStatusEvenIfTheChunkFlagIsTrue() {
    UUID valid = chunk(article, "[TEST]", "[TEST] parentfilter");
    for (String state : List.of("DRAFT", "PENDING_REVIEW", "RETURNED", "RETIRED")) {
      UUID parent = article();
      chunk(parent, "[TEST]", "[TEST] parentfilter");
      db.sql("UPDATE knowledge.articles SET review_status = ? WHERE id = ?").params(state, parent).update();
    }
    UUID unverified = article();
    chunk(unverified, "[TEST]", "[TEST] parentfilter");
    db.sql("UPDATE knowledge.articles SET verified_at = NULL WHERE id = ?").param(unverified).update();
    UUID synthetic = article();
    chunk(synthetic, "[TEST]", "[TEST] parentfilter");
    db.sql("UPDATE knowledge.articles SET is_synthetic = true WHERE id = ?").param(synthetic).update();

    assertThat(ids(retriever.retrieve("parentfilter", 20))).containsExactly(valid);
  }

  @Test
  void requiresChunkApprovalAndEligibilityIncludingAfterRetirement() {
    UUID valid = chunk(article, "[TEST]", "[TEST] chunkfilter");
    for (String state : List.of("DRAFT", "PENDING_REVIEW", "APPROVED", "RETURNED", "RETIRED")) {
      UUID id = chunk(article, "[TEST]", "[TEST] chunkfilter");
      db.sql("UPDATE knowledge.chunks SET rag_eligible = false, review_status = ? WHERE id = ?")
          .params(state, id).update();
    }
    assertThat(ids(retriever.retrieve("chunkfilter", 20))).containsExactly(valid);
    db.sql("UPDATE knowledge.chunks SET rag_eligible = false, review_status = 'RETIRED' WHERE id = ?")
        .param(valid).update();
    assertThat(retriever.retrieve("chunkfilter", 20)).isEmpty();
  }

  @Test
  void pendingAndFlaggedTranslationsCannotBeServedEvenWithAStaleEligibilityFlag() {
    UUID nativeChunk = chunk(article, "[TEST]", "[TEST] translationfilter");
    UUID automatic = null;
    UUID corrected = null;
    for (String state : List.of("pending", "auto_verified", "flagged", "reviewer_corrected")) {
      UUID id = chunk(article, "[TEST]", "[TEST] translationfilter");
      db.sql("UPDATE knowledge.chunks SET translation_status = ? WHERE id = ?").params(state, id).update();
      if (state.equals("auto_verified")) automatic = id;
      if (state.equals("reviewer_corrected")) corrected = id;
    }
    assertThat(ids(retriever.retrieve("translationfilter", 20)))
        .containsExactlyInAnyOrder(nativeChunk, automatic, corrected);
  }

  @Test
  void excludesForeignAndStaleTagsButKeepsOtherReviewedWarnings() {
    UUID clean = chunk(article, "[TEST]", "[TEST] tagfilter");
    UUID warning = chunk(article, "[TEST]", "[TEST] tagfilter");
    db.sql("UPDATE knowledge.chunks SET scope_tags = ARRAY['ui_leftover'] WHERE id = ?").param(warning).update();
    for (String tag : List.of("foreign_service", "stale_source")) {
      UUID id = chunk(article, "[TEST]", "[TEST] tagfilter");
      db.sql("UPDATE knowledge.chunks SET scope_tags = ARRAY['emergency', ?]::text[] WHERE id = ?")
          .params(tag, id).update();
    }
    assertThat(ids(retriever.retrieve("tagfilter", 20))).containsExactlyInAnyOrder(clean, warning);
  }

  @Test
  void skipsInvalidCitationsAcrossBatchesBeforeCountingTowardsTheRequestedLimit() {
    for (int index = 0; index < 21; index++) {
      UUID id = chunk(article, "[TEST]", "[TEST] " + "citationfilter ".repeat(15));
      db.sql("UPDATE knowledge.chunks SET source_url = 'https://' WHERE id = ?").param(id).update();
    }
    UUID valid = chunk(article, "[TEST]", "[TEST] citationfilter");
    assertThat(ids(retriever.retrieve("citationfilter", 1))).containsExactly(valid);
    assertThat(retriever.retrieve("citationfilter", 20)).hasSize(1);
  }

  @Test
  void rejectsMalformedSourcesAndBlankSourceNamesRatherThanReturningUncitableText() {
    UUID valid = chunk(article, "[TEST]", "[TEST] sourcefilter");
    for (String url : List.of("", "ftp://example.invalid/a", "javascript:alert(1)", "/relative", "https://",
        "https://example.invalid/has a space", "https://example.invalid/%xx", "http://?missing-host")) {
      UUID id = chunk(article, "[TEST]", "[TEST] sourcefilter");
      db.sql("UPDATE knowledge.chunks SET source_url = ? WHERE id = ?").params(url, id).update();
    }
    for (String name : List.of("", "   ", "\u2003", "\u00a0", "\u0085")) {
      UUID parent = article();
      chunk(parent, "[TEST]", "[TEST] sourcefilter");
      db.sql("UPDATE knowledge.articles SET source_name = ? WHERE id = ?").params(name, parent).update();
    }
    assertThat(ids(retriever.retrieve("sourcefilter", 20))).containsExactly(valid);
  }

  @Test
  void enforcesPayloadLengthsWithoutTruncationIncludingSupplementaryCharacters() {
    UUID valid = chunk(article, "lengthfilter", "[TEST] Valid passage");
    for (String title : List.of("", " ", "x".repeat(301), "\uD83D\uDE00".repeat(151))) {
      UUID parent = article();
      chunk(parent, "lengthfilter", "[TEST] Invalid title");
      db.sql("UPDATE knowledge.articles SET title = ? WHERE id = ?").params(title, parent).update();
    }
    for (String text : List.of("", " ", "\u2003", "\u00a0", "\u0085", "x".repeat(10_001), "\uD83D\uDE00".repeat(5001))) {
      chunk(article, "lengthfilter", text);
    }
    assertThat(ids(retriever.retrieve("lengthfilter", 20))).containsExactly(valid);
    db.sql("UPDATE knowledge.articles SET title = ? WHERE id = ?").params("x".repeat(300), article).update();
    db.sql("UPDATE knowledge.chunks SET text = ? WHERE id = ?").params("x".repeat(10_000), valid).update();
    RetrievedChunk boundary = retriever.retrieve("lengthfilter", 1).getFirst();
    assertThat(boundary.title()).hasSize(300);
    assertThat(boundary.text()).hasSize(10_000);
  }

  @Test
  void limitsResultsToTwentyAndUsesStableIdsForEquallyRelevantHits() {
    for (int index = 25; index >= 1; index--) {
      UUID id = new UUID(0, index);
      chunk(id, article, "[TEST]", "[TEST] limitfilter");
    }
    List<UUID> expected = java.util.stream.LongStream.rangeClosed(1, 20).mapToObj(id -> new UUID(0, id)).toList();
    assertThat(ids(retriever.retrieve("limitfilter", Integer.MAX_VALUE))).isEqualTo(expected);
    assertThat(ids(retriever.retrieve("limitfilter", 2))).isEqualTo(expected.subList(0, 2));
    assertThat(ids(retriever.retrieve("limitfilter", 20))).isEqualTo(expected);
    assertThat(retriever.retrieve("limitfilter", 0)).isEmpty();
    assertThat(retriever.retrieve("limitfilter", -1)).isEmpty();
    assertThat(retriever.retrieve(null, 20)).isEmpty();
    assertThat(retriever.retrieve(" \t\n\u2003", 20)).isEmpty();
  }

  @Test
  void registersExactlyOneRetrieverOnlyInPostgresMode() {
    ApplicationContextRunner context = new ApplicationContextRunner()
        .withBean(JdbcClient.class, () -> mock(JdbcClient.class))
        .withUserConfiguration(JdbcKnowledgeRetriever.class);
    context.withInitializer(app -> app.getEnvironment().setActiveProfiles("postgres"))
        .run(app -> assertThat(app).hasSingleBean(KnowledgeRetriever.class));
    context.withInitializer(app -> app.getEnvironment().setActiveProfiles("mock"))
        .run(app -> assertThat(app).doesNotHaveBean(KnowledgeRetriever.class));
  }

  private UUID article() {
    UUID id = UUID.randomUUID();
    db.sql("""
        INSERT INTO knowledge.articles (id, title, topic, content, source_name, source_url, verified_at, review_status)
        VALUES (?, '[TEST] Bài viết đã duyệt', '[TEST]', '[TEST]', '[TEST] Nguồn', 'https://example.invalid/article', ?, 'APPROVED')
        """).params(id, OffsetDateTime.parse("2026-11-03T08:17:52.274596Z")).update();
    return id;
  }

  private UUID chunk(UUID parent, String heading, String text) {
    UUID id = UUID.randomUUID();
    chunk(id, parent, heading, text);
    return id;
  }

  private void chunk(UUID id, UUID parent, String heading, String text) {
    db.sql("""
        INSERT INTO knowledge.chunks (id, article_id, chunk_key, heading, text, language, text_sha256,
          source_url, fetched_at, review_status, rag_eligible)
        VALUES (?, ?, ?, ?, ?, 'vi', ?, 'https://example.invalid/chunk', now(), 'APPROVED', true)
        """).params(id, parent, id.toString(), heading, text, "a".repeat(64)).update();
  }

  private static List<UUID> ids(List<RetrievedChunk> chunks) {
    return chunks.stream().map(chunk -> UUID.fromString(chunk.id())).toList();
  }
}
