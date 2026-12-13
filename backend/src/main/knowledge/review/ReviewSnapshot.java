package knowledge.review;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.OffsetDateTime;
import java.util.HexFormat;
import java.util.TreeSet;
import java.util.UUID;
import knowledge.review.ReviewContracts.ContentType;
import knowledge.review.ReviewContracts.QueueItem;
import shared.domain.Instants;

/** Full stored row for hashing, separate from the module's display DTO (whose dates use milliseconds). */
public record ReviewSnapshot(ContentType subjectType, JsonNode stored, String storageVersion, Object content) {
  private static final ObjectMapper JSON = new ObjectMapper();

  public UUID id() { return UUID.fromString(stored.path("id").asText()); }
  /** Loaded passages are never submitted by an author, so their DRAFT already waits for review. */
  public boolean pending() {
    String status = stored.path("review_status").asText();
    return "PENDING_REVIEW".equals(status) || (subjectType == ContentType.CHUNK && "DRAFT".equals(status));
  }

  public QueueItem item() {
    String submittedBy = text("submitted_by");
    return new QueueItem(id(), subjectType, text(subjectType == ContentType.RULE ? "name" : "title"),
        "PENDING_REVIEW", text("source_name"), text("source_url"), time("submitted_at"),
        submittedBy == null ? null : UUID.fromString(submittedBy), time("updated_at"), version(),
        stored.path("is_synthetic").asBoolean());
  }

  public String version() {
    try {
      // xmin also distinguishes a new committed submission even if a legacy writer reuses timestamps.
      String value = subjectType.name() + "\n" + storageVersion + "\n" + canonical(stored, true);
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
          .digest(value.getBytes(StandardCharsets.UTF_8)));
    } catch (NoSuchAlgorithmException impossible) {
      throw new IllegalStateException("SHA-256 is unavailable", impossible);
    }
  }

  private static JsonNode canonical(JsonNode value, boolean storedRow) {
    if (value.isObject()) {
      ObjectNode result = JSON.createObjectNode();
      TreeSet<String> names = new TreeSet<>();
      value.fieldNames().forEachRemaining(names::add);
      for (String name : names) {
        JsonNode field = value.get(name);
        // Preserve full DB precision while avoiding dependence on the connection's timezone.
        if (storedRow && name.endsWith("_at") && field.isTextual()) {
          result.put(name, OffsetDateTime.parse(field.asText()).toInstant().toString());
        } else result.set(name, canonical(field, false));
      }
      return result;
    }
    if (value.isArray()) {
      ArrayNode result = JSON.createArrayNode();
      value.forEach(element -> result.add(canonical(element, false)));
      return result;
    }
    return value;
  }

  private String text(String key) {
    JsonNode value = stored.get(key);
    return value == null || value.isNull() ? null : value.asText();
  }

  private String time(String key) {
    String value = text(key);
    return value == null ? null : Instants.iso(OffsetDateTime.parse(value));
  }
}
