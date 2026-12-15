package chat;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import support.TestDatabase;

class JdbcChatRepositoryTest {
  JdbcClient jdbc;
  JdbcChatRepository repository;

  @BeforeEach
  void setUp() {
    jdbc = JdbcClient.create(TestDatabase.fresh());
    repository = new JdbcChatRepository(jdbc);
  }

  private UUID insertUser() {
    UUID userId = UUID.randomUUID();
    jdbc.sql("INSERT INTO accounts.users (id, email, display_name, is_synthetic) VALUES (?, ?, '[TEST]', true)")
        .params(userId, userId + "@example.invalid")
        .update();
    return userId;
  }

  @Test
  void createSessionReturnsZeroCountAndNullLastMessageAt() {
    UUID userId = insertUser();

    ChatSession created = repository.createSession(userId);

    assertThat(created.id()).isNotNull();
    assertThat(created.userId()).isEqualTo(userId);
    assertThat(created.createdAt()).isNotBlank();
    assertThat(created.messageCount()).isZero();
    assertThat(created.lastMessageAt()).isNull();
  }

  @Test
  void findListAndDeleteSessionsTrackCountsOrderingAndOwnership() {
    UUID owner = insertUser();
    UUID otherUser = insertUser();

    ChatSession older = repository.createSession(owner);
    ChatSession newer = repository.createSession(owner);

    repository.addMessage(older.id(), "user", "Câu hỏi cũ");
    repository.addMessage(older.id(), "assistant", "Trả lời cũ");
    repository.addMessage(newer.id(), "user", "Câu hỏi mới");

    ChatSession loadedOlder = repository.findSession(older.id()).orElseThrow();
    assertThat(loadedOlder.messageCount()).isEqualTo(2);
    assertThat(loadedOlder.lastMessageAt()).isNotBlank();

    List<ChatSession> listed = repository.listSessions(owner);
    assertThat(listed).extracting(ChatSession::id).containsExactly(newer.id(), older.id());
    assertThat(listed.get(0).messageCount()).isEqualTo(1);
    assertThat(listed.get(0).lastMessageAt()).isNotBlank();
    assertThat(listed.get(1).messageCount()).isEqualTo(2);

    assertThat(repository.listSessions(otherUser)).isEmpty();
    assertThat(repository.deleteSession(older.id(), otherUser)).isFalse();
    assertThat(repository.findSession(older.id())).isPresent();

    assertThat(repository.deleteSession(older.id(), owner)).isTrue();
    assertThat(repository.findSession(older.id())).isEmpty();
    assertThat(repository.listMessages(older.id(), owner)).isEmpty();
  }
}
