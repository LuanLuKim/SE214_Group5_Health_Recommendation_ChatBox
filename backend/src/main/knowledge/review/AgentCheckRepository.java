package knowledge.review;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import knowledge.review.ReviewContracts.AgentCheck;
import knowledge.review.ReviewContracts.AgentCheckInput;
import knowledge.review.ReviewContracts.AgentErrorCategory;
import knowledge.review.ReviewContracts.AgentReference;
import knowledge.review.ReviewContracts.AgentVerdict;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import shared.domain.Instants;

/** Append-only knowledge.agent_checks (V024_1). */
@Repository
@Profile("postgres")
public class AgentCheckRepository {
  private static final String COLUMNS =
      "id, question, answer, reference_sources, verdict, note, error_category, reviewer_id, reviewed_at";

  public record Page(List<AgentCheck> items, long total) {}

  private final JdbcClient jdbc;
  private final ObjectMapper json;

  public AgentCheckRepository(JdbcClient jdbc, ObjectMapper json) {
    this.jdbc = jdbc;
    this.json = json;
  }

  public AgentCheck insert(AgentCheckInput input, UUID actor) {
    return jdbc.sql("""
        INSERT INTO knowledge.agent_checks
          (id, question, answer, reference_sources, verdict, note, error_category, reviewer_id)
        VALUES (?, ?, ?, ?::jsonb, ?, ?, ?, ?) RETURNING %s
        """.formatted(COLUMNS))
        .params(UUID.randomUUID(), input.question(), input.answer(), write(input.references()),
            input.verdict().name(), input.note(), name(input.errorCategory()), actor)
        .query((rs, row) -> map(rs))
        .single();
  }

  public Optional<AgentCheck> find(UUID id) {
    return jdbc.sql("SELECT " + COLUMNS + " FROM knowledge.agent_checks WHERE id = ?")
        .param(id)
        .query((rs, row) -> map(rs))
        .optional();
  }

  public Page page(AgentVerdict verdict, AgentErrorCategory category, Instant from, Instant to, int limit, long offset) {
    StringBuilder where = new StringBuilder(" WHERE true");
    List<Object> params = new ArrayList<>();
    filter(where, params, "verdict = ?", name(verdict));
    filter(where, params, "error_category = ?", name(category));
    filter(where, params, "reviewed_at >= ?", from == null ? null : from.atOffset(ZoneOffset.UTC));
    filter(where, params, "reviewed_at < ?", to == null ? null : to.atOffset(ZoneOffset.UTC));
    long total = jdbc.sql("SELECT count(*) FROM knowledge.agent_checks" + where)
        .params(params).query(Long.class).single();
    List<Object> paged = new ArrayList<>(params);
    paged.add(limit);
    paged.add(offset);
    List<AgentCheck> items = jdbc.sql("SELECT " + COLUMNS + " FROM knowledge.agent_checks" + where
            + " ORDER BY reviewed_at DESC, id LIMIT ? OFFSET ?")
        .params(paged)
        .query((rs, row) -> map(rs))
        .list();
    return new Page(items, total);
  }

  private static void filter(StringBuilder where, List<Object> params, String condition, Object value) {
    if (value == null) return;
    where.append(" AND ").append(condition);
    params.add(value);
  }

  private static String name(Enum<?> value) {
    return value == null ? null : value.name();
  }

  private AgentCheck map(ResultSet rs) throws SQLException {
    String category = rs.getString("error_category");
    return new AgentCheck(rs.getObject("id", UUID.class), rs.getString("question"), rs.getString("answer"),
        read(rs.getString("reference_sources")), AgentVerdict.valueOf(rs.getString("verdict")), rs.getString("note"),
        category == null ? null : AgentErrorCategory.valueOf(category), rs.getObject("reviewer_id", UUID.class),
        Instants.iso(rs.getObject("reviewed_at", OffsetDateTime.class)));
  }

  private String write(List<AgentReference> references) {
    try { return json.writeValueAsString(references); }
    catch (JsonProcessingException error) { throw new IllegalStateException("agent check references", error); }
  }

  private List<AgentReference> read(String value) {
    try { return json.readValue(value, new TypeReference<List<AgentReference>>() {}); }
    catch (JsonProcessingException error) { throw new IllegalStateException("agent check references", error); }
  }
}
