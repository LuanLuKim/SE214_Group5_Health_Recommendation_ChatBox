package knowledge.review;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.PriorityQueue;
import java.util.UUID;
import knowledge.review.ReviewContracts.*;
import knowledge.review.ReviewSubjectReader.Candidate;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import shared.web.ApiException;

/** One authorized queue and event transaction for all registered owning modules. */
@Service
@Profile("postgres")
public class ReviewService {
  private static final Comparator<Candidate> ORDER = Comparator.comparing(Candidate::sortAt).reversed()
      .thenComparing(candidate -> candidate.subjectType().name()).thenComparing(candidate -> candidate.id().toString());
  private final Map<ContentType, ReviewSubjectReader> readers = new EnumMap<>(ContentType.class);
  private final ReviewHandlers handlers;
  private final ReviewEventRepository events;

  public ReviewService(ObjectProvider<ReviewSubjectReader> sources, ReviewHandlers handlers, ReviewEventRepository events) {
    sources.orderedStream().forEach(source -> {
      if (source.subjectType() == null || readers.putIfAbsent(source.subjectType(), source) != null)
        throw new IllegalStateException("A review type must have exactly one reader");
    });
    this.handlers = handlers;
    this.events = events;
  }

  public record Page(List<QueueItem> items, long total) {}

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page page(ContentType type, int limit, long offset) {
    List<ReviewSubjectReader> sources = type == null ? List.copyOf(readers.values()) : List.of(reader(type));
    long total = sources.stream().mapToLong(ReviewSubjectReader::pendingCount).sum();
    if (offset >= total) return new Page(List.of(), total);
    PriorityQueue<Cursor> queue = new PriorityQueue<>(Comparator.comparing(Cursor::current, ORDER));
    for (ReviewSubjectReader source : sources) {
      // Refuse an incomplete provider instead of accepting a decision that cannot be applied.
      reader(source.subjectType());
      Cursor cursor = new Cursor(source);
      if (cursor.advance()) queue.add(cursor);
    }
    List<QueueItem> items = new ArrayList<>(limit);
    long skipped = 0;
    while (!queue.isEmpty() && items.size() < limit) {
      Cursor cursor = queue.remove();
      Candidate candidate = cursor.current();
      if (skipped++ >= offset) {
        ReviewSnapshot snapshot = cursor.source.find(candidate.id(), false).orElseThrow();
        items.add(snapshot.item());
      }
      if (cursor.advance()) queue.add(cursor);
    }
    return new Page(List.copyOf(items), total);
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Detail<?> detail(ContentType type, UUID id) {
    ReviewSnapshot snapshot = reader(type).find(id, false).filter(ReviewSnapshot::pending)
        .orElseThrow(ReviewService::notFound);
    return new Detail<>(type, snapshot.item(), snapshot.content());
  }

  @Transactional
  public DecisionResult decide(UUID id, JsonNode body, UUID actor) {
    if (actor == null) throw ApiException.sessionInvalid();
    DecisionInput input = input(body);
    ReviewSnapshot snapshot = reader(input.subjectType()).find(id, true).orElseThrow(ReviewService::notFound);
    if (!snapshot.pending()) throw conflict("REVIEW_ALREADY_DECIDED", "Nội dung không còn chờ duyệt.");
    if (!snapshot.version().equals(input.version()))
      throw conflict("REVIEW_SUBJECT_CHANGED", "Nội dung đã thay đổi. Vui lòng tải lại trước khi duyệt.");

    ReviewSubjectType type = ReviewSubjectType.valueOf(input.subjectType().name());
    // The event and the owner's handler use the same connection/transaction, including on failure.
    Event event = events.record(id, input, actor);
    handlers.apply(new ReviewDecision(type, id, actor, input.decision(), input.note()));
    return new DecisionResult(event, input.decision());
  }

  private ReviewSubjectReader reader(ContentType type) {
    ReviewSubjectReader source = readers.get(type);
    if (source == null || handlers.handlerFor(ReviewSubjectType.valueOf(type.name())).isEmpty())
      throw ApiException.invalid("REVIEW_SUBJECT_UNSUPPORTED", "Chưa hỗ trợ duyệt loại nội dung này.");
    return source;
  }

  private static DecisionInput input(JsonNode body) {
    if (body == null || !body.isObject()) throw invalid();
    var fields = body.fieldNames();
    while (fields.hasNext()) {
      if (!List.of("subjectType", "decision", "version", "note").contains(fields.next())) throw invalid();
    }
    for (String key : List.of("subjectType", "decision", "version"))
      if (!body.path(key).isTextual()) throw invalid();
    if (body.has("note") && !body.path("note").isTextual()) throw invalid();
    String version = body.path("version").asText();
    String note = trimNote(body.path("note").asText(""));
    if (!version.matches("[0-9a-f]{64}") || note.length() > 3000 || note.indexOf('\0') >= 0) throw invalid();
    try {
      ContentType type = ContentType.valueOf(body.path("subjectType").asText());
      ReviewDecision.Outcome outcome = ReviewDecision.Outcome.valueOf(body.path("decision").asText());
      if (outcome == ReviewDecision.Outcome.RETURNED && note.isBlank()) throw invalid();
      return new DecisionInput(type, outcome, version, note);
    } catch (IllegalArgumentException error) {
      throw invalid();
    }
  }

  private static ApiException invalid() {
    return ApiException.invalid("INVALID_REVIEW_DECISION", "Quyết định duyệt không hợp lệ.");
  }
  private static String trimNote(String value) {
    int first = 0;
    int last = value.length();
    while (first < last && space(value.charAt(first))) first++;
    while (last > first && space(value.charAt(last - 1))) last--;
    return value.substring(first, last);
  }
  private static boolean space(char value) {
    return Character.isWhitespace(value) || Character.isSpaceChar(value) || value == '\uFEFF';
  }
  private static ApiException notFound() { return ApiException.notFound("Không tìm thấy nội dung đang chờ duyệt."); }
  private static ApiException conflict(String code, String message) {
    return new ApiException(HttpStatus.CONFLICT, code, message);
  }

  /** Merge module-owned sorted batches using bounded memory, without reading another module's SQL. */
  private static final class Cursor {
    final ReviewSubjectReader source;
    private List<Candidate> batch = List.of();
    private int index = -1;
    private long nextOffset;
    Cursor(ReviewSubjectReader source) { this.source = source; }
    Candidate current() { return batch.get(index); }
    boolean advance() {
      if (++index < batch.size()) return true;
      if (index > 0 && batch.size() < 100) return false;
      batch = source.pending(100, nextOffset);
      nextOffset += batch.size();
      index = 0;
      return !batch.isEmpty();
    }
  }
}
