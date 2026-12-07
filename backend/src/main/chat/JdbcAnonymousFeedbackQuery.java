package chat;

import chat.api.AnonymousFeedbackQuery;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import shared.domain.Instants;
import shared.web.ApiException;

/** chat.feedback for the M2 review queue. Selects no column that could point to a user. */
@Repository
@Profile("postgres")
public class JdbcAnonymousFeedbackQuery implements AnonymousFeedbackQuery {
  private final JdbcClient jdbc;

  public JdbcAnonymousFeedbackQuery(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  @Override
  public FeedbackPage page(FeedbackFilter filter, int limit, long offset) {
    if (limit < 1 || limit > MAX_PAGE_SIZE || offset < 0) {
      throw ApiException.invalidRequest("Phân trang phản hồi không hợp lệ.");
    }
    FeedbackFilter f = filter == null ? FeedbackFilter.all() : filter;
    StringBuilder where = new StringBuilder(" WHERE true");
    List<Object> params = new ArrayList<>();
    if (!f.reason().isEmpty()) {
      where.append(" AND reason = ?");
      params.add(f.reason());
    }
    if (f.from() != null) {
      where.append(" AND created_at >= ?");
      params.add(Timestamp.from(f.from()));
    }
    if (f.to() != null) {
      where.append(" AND created_at < ?");
      params.add(Timestamp.from(f.to()));
    }
    if (f.status() != null) {
      where.append(" AND status = ?");
      params.add(f.status().name());
    }

    long total = jdbc.sql("SELECT count(*) FROM chat.feedback" + where)
        .params(params)
        .query(Long.class)
        .single();
    List<Object> pageParams = new ArrayList<>(params);
    pageParams.add(limit);
    pageParams.add(offset);
    List<AnonymousFeedback> items = jdbc.sql("""
            SELECT id, reason, note, shared_question, shared_answer, status, created_at, resolved_at
            FROM chat.feedback""" + where + """
             ORDER BY created_at DESC, id
            LIMIT ? OFFSET ?
            """)
        .params(pageParams)
        .query(JdbcAnonymousFeedbackQuery::map)
        .list();
    return new FeedbackPage(items, total);
  }

  static AnonymousFeedback map(ResultSet rs, int rowNum) throws SQLException {
    OffsetDateTime resolvedAt = rs.getObject("resolved_at", OffsetDateTime.class);
    return new AnonymousFeedback(
        rs.getObject("id", UUID.class),
        PiiRedactor.redact(rs.getString("reason")),
        PiiRedactor.redact(rs.getString("note")),
        PiiRedactor.redact(rs.getString("shared_question")),
        PiiRedactor.redact(rs.getString("shared_answer")),
        Status.valueOf(rs.getString("status")),
        Instants.iso(rs.getObject("created_at", OffsetDateTime.class)),
        resolvedAt == null ? null : Instants.iso(resolvedAt));
  }
}
