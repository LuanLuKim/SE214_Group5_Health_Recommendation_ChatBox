package knowledge.review;

import com.fasterxml.jackson.databind.JsonNode;
import java.net.URI;
import java.net.URISyntaxException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import knowledge.review.AgentCheckRepository.Page;
import knowledge.review.ReviewContracts.AgentCheck;
import knowledge.review.ReviewContracts.AgentCheckInput;
import knowledge.review.ReviewContracts.AgentErrorCategory;
import knowledge.review.ReviewContracts.AgentReference;
import knowledge.review.ReviewContracts.AgentVerdict;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import shared.web.ApiException;

/** Strict validation of the manual check record; the reviewer and time always come from the server. */
@Service
@Profile("postgres")
public class AgentCheckService {
  private final AgentCheckRepository checks;

  public AgentCheckService(AgentCheckRepository checks) { this.checks = checks; }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page page(AgentVerdict verdict, AgentErrorCategory category, Instant from, Instant to, int limit, long offset) {
    return checks.page(verdict, category, from, to, limit, offset);
  }

  @Transactional(readOnly = true)
  public AgentCheck find(UUID id) {
    return checks.find(id).orElseThrow(() -> ApiException.notFound("Không tìm thấy lượt kiểm tra."));
  }

  @Transactional
  public AgentCheck record(JsonNode body, UUID actor) {
    if (actor == null) throw ApiException.sessionInvalid();
    return checks.insert(parse(body), actor);
  }

  private static AgentCheckInput parse(JsonNode body) {
    only(body, "question", "answer", "references", "verdict", "note", "errorCategory");
    String question = text(body.get("question"), 1, 4000);
    String answer = text(body.get("answer"), 1, 12000);
    String note = body.has("note") ? text(body.get("note"), 0, 3000) : "";
    return new AgentCheckInput(question, answer, references(body.get("references")),
        option(AgentVerdict.class, body.get("verdict")), note,
        body.hasNonNull("errorCategory") ? option(AgentErrorCategory.class, body.get("errorCategory")) : null);
  }

  private static List<AgentReference> references(JsonNode value) {
    if (value == null) return List.of();
    if (!value.isArray() || value.size() > 20) throw invalid();
    List<AgentReference> references = new ArrayList<>();
    for (JsonNode item : value) {
      only(item, "name", "url");
      references.add(new AgentReference(text(item.get("name"), 1, 200), url(item.get("url"))));
    }
    return references;
  }

  private static String url(JsonNode value) {
    String url = text(value, 1, 2000);
    try {
      URI uri = new URI(url);
      String scheme = uri.getScheme();
      if (scheme != null && (scheme.equalsIgnoreCase("http") || scheme.equalsIgnoreCase("https"))
          && uri.getHost() != null && uri.getRawUserInfo() == null) return url;
    } catch (URISyntaxException ignored) { }
    throw invalid();
  }

  private static void only(JsonNode value, String... names) {
    if (value == null || !value.isObject()) throw invalid();
    var fields = value.fieldNames();
    while (fields.hasNext()) {
      if (!List.of(names).contains(fields.next())) throw invalid();
    }
  }

  private static String text(JsonNode value, int min, int max) {
    if (value == null || !value.isTextual()) throw invalid();
    String text = ReviewNotes.trim(value.asText());
    if (text.length() < min || text.length() > max || text.indexOf('\0') >= 0) throw invalid();
    return text;
  }

  private static <E extends Enum<E>> E option(Class<E> type, JsonNode value) {
    if (value == null || !value.isTextual()) throw invalid();
    try { return Enum.valueOf(type, value.asText()); }
    catch (IllegalArgumentException error) { throw invalid(); }
  }

  private static ApiException invalid() {
    return ApiException.invalid("INVALID_AGENT_CHECK", "Nội dung lượt kiểm tra không hợp lệ.");
  }
}
