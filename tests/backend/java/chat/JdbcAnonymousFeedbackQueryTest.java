package chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import chat.api.AnonymousFeedbackQuery.AnonymousFeedback;
import chat.api.AnonymousFeedbackQuery.FeedbackFilter;
import chat.api.AnonymousFeedbackQuery.FeedbackPage;
import chat.api.AnonymousFeedbackQuery.Status;
import java.time.Instant;
import java.util.Arrays;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import shared.web.ApiException;
import support.TestDatabase;

class JdbcAnonymousFeedbackQueryTest {
  static final Instant DAY1 = Instant.parse("2026-11-20T08:00:00Z");
  static final Instant DAY2 = Instant.parse("2026-11-21T08:00:00Z");
  static final Instant DAY3 = Instant.parse("2026-11-22T08:00:00Z");

  JdbcClient jdbc;
  JdbcAnonymousFeedbackQuery query;
  UUID wrong;
  UUID unclear;
  UUID resolved;

  @BeforeEach
  void setUp() {
    jdbc = JdbcClient.create(TestDatabase.fresh());
    query = new JdbcAnonymousFeedbackQuery(jdbc);
    wrong = insert("INCORRECT", "[TEST] Sai liều, gọi tôi 0912 345 678 hoặc a.b@example.test",
        "[TEST] Tôi bị sốt", "[TEST] Uống nước", DAY1, null);
    unclear = insert("UNCLEAR", "", null, null, DAY2, null);
    resolved = insert("INCORRECT", "[TEST] Đã báo", null, null, DAY3, DAY3.plusSeconds(60));
  }

  @Test
  void newestFirstWithTheTotalOfAllMatches() {
    FeedbackPage page = query.page(FeedbackFilter.all(), 2, 0);

    assertThat(page.total()).isEqualTo(3);
    assertThat(page.items()).extracting(AnonymousFeedback::id).containsExactly(resolved, unclear);
    assertThat(query.page(FeedbackFilter.all(), 2, 2).items())
        .extracting(AnonymousFeedback::id).containsExactly(wrong);
  }

  @Test
  void filtersByReasonTimeAndStatusTogether() {
    assertThat(ids(new FeedbackFilter(" INCORRECT ", null, null, null))).containsExactly(resolved, wrong);
    assertThat(ids(new FeedbackFilter("", DAY2, DAY3, null))).containsExactly(unclear);
    assertThat(ids(new FeedbackFilter("INCORRECT", null, null, Status.OPEN))).containsExactly(wrong);

    AnonymousFeedback done = query.page(new FeedbackFilter("", null, null, Status.RESOLVED), 10, 0)
        .items().getFirst();
    assertThat(done.status()).isEqualTo(Status.RESOLVED);
    assertThat(done.resolvedAt()).isNotNull();
  }

  @Test
  void contactDetailsAreMaskedAndOnlySharedConversationIsReturned() {
    AnonymousFeedback shared = query.page(new FeedbackFilter("", null, DAY2, null), 10, 0).items().getFirst();
    assertThat(shared.note())
        .doesNotContain("0912 345 678", "a.b@example.test")
        .contains("[REDACTED_PHONE]", "[REDACTED_EMAIL]");
    assertThat(shared.sharedQuestion()).isEqualTo("[TEST] Tôi bị sốt");
    assertThat(shared.status()).isEqualTo(Status.OPEN);
    assertThat(shared.resolvedAt()).isNull();

    AnonymousFeedback notShared = query.page(new FeedbackFilter("UNCLEAR", null, null, null), 10, 0)
        .items().getFirst();
    assertThat(notShared.sharedQuestion()).isNull();
    assertThat(notShared.sharedAnswer()).isNull();
  }

  @Test
  void theRecordHasNoFieldThatCouldPointToAUser() {
    assertThat(Arrays.stream(AnonymousFeedback.class.getRecordComponents()).map(c -> c.getName()))
        .containsExactly("id", "reason", "note", "sharedQuestion", "sharedAnswer", "status", "createdAt",
            "resolvedAt");
  }

  @Test
  void pagingOutsideTheLimitsIsRefused() {
    assertThatThrownBy(() -> query.page(FeedbackFilter.all(), 0, 0)).isInstanceOf(ApiException.class);
    assertThatThrownBy(() -> query.page(FeedbackFilter.all(), 101, 0)).isInstanceOf(ApiException.class);
    assertThatThrownBy(() -> query.page(FeedbackFilter.all(), 10, -1)).isInstanceOf(ApiException.class);
  }

  private java.util.List<UUID> ids(FeedbackFilter filter) {
    return query.page(filter, 10, 0).items().stream().map(AnonymousFeedback::id).toList();
  }

  private UUID insert(String reason, String note, String question, String answer, Instant at, Instant resolvedAt) {
    UUID id = UUID.randomUUID();
    jdbc.sql("""
            INSERT INTO chat.feedback (id, reason, note, shared_question, shared_answer, created_at, status, resolved_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """)
        .params(id, reason, note, question, answer, java.sql.Timestamp.from(at),
            resolvedAt == null ? "OPEN" : "RESOLVED",
            resolvedAt == null ? null : java.sql.Timestamp.from(resolvedAt))
        .update();
    return id;
  }
}
