package safety;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import safety.api.CareLevel;
import shared.domain.Instants;
import shared.domain.ReviewStatus;
import shared.domain.SourceReference;

/** Parameterized SQL for safety.rules. Only this module reads or writes its schema. */
public class RuleRepository {
  private static final String FIELDS =
      """
      id, name, conditions, required_fields, care_level, specialty_ids,
      source_name, source_url, review_status, is_synthetic, created_at, updated_at""";

  private final JdbcClient jdbc;
  private final ObjectMapper json;

  public RuleRepository(JdbcClient jdbc, ObjectMapper json) {
    this.jdbc = jdbc;
    this.json = json;
  }

  /** Serialize importers and UC-17 writers (including SELECT FOR UPDATE), allowing ordinary reads. */
  void lockForInitialImport() {
    jdbc.sql("LOCK TABLE safety.rules IN EXCLUSIVE MODE").update();
  }

  record ImportCandidate(UUID id, String catalogName, boolean untouched, boolean pending,
                         RuleDraftInput current) {}

  // A revised submission can change both its title and its conditions. Include
  // the previous title in discovery only. UC-16/17 still own every reviewed row.
  private static String previousTitle(String name) {
    return switch (name) {
      case "Lú lẫn hoặc thân nhiệt rất cao sau tiếp xúc nóng kéo dài" ->
          "Lú lẫn và thân nhiệt cao sau tiếp xúc nóng kéo dài";
      case "Người lớn còn sốt sau ba ngày" ->
          "Sốt kéo dài nhiều ngày";
      case "Vết cắt hoặc trầy xước có mủ" ->
          "Vết thương có mủ";
      default -> name;
    };
  }

  List<ImportCandidate> importCandidates(RuleDraftInput input) {
    // Matching the conditions as well as the name avoids creating a second copy of a renamed rule.
    return jdbc.sql("""
        SELECT r.*, i.catalog_name,
               r = jsonb_populate_record(NULL::safety.rules, i.last_snapshot) AS untouched,
               r.review_status = 'PENDING_REVIEW' AND NOT r.is_active
                   AND r.source_verified_at IS NULL AS pending
          FROM safety.rules r LEFT JOIN safety.rule_imports i ON i.rule_id = r.id
         WHERE NOT r.is_synthetic
           AND (i.catalog_name IN (?, ?) OR r.name IN (?, ?) OR r.conditions = ?::jsonb)
        """)
        .params(input.name(), previousTitle(input.name()), input.name(), previousTitle(input.name()),
            toJson(input.conditions()))
        .query((rs, row) -> {
          SafetyRule rule = map(rs, row);
          return new ImportCandidate(UUID.fromString(rule.id()), rs.getString("catalog_name"),
              rs.getBoolean("untouched"), rs.getBoolean("pending"),
              new RuleDraftInput(rule.name(), rule.conditions(), rule.requiredFields(),
                  rule.careLevel(), rule.specialtyIds(), rule.sourceName(), rule.sourceUrl()));
        }).list();
  }

  void updatePendingImport(UUID id, RuleDraftInput input) {
    int changed = jdbc.sql("""
        UPDATE safety.rules SET conditions = ?::jsonb, required_fields = ?, care_level = ?,
               specialty_ids = ?, source_name = ?, source_url = ?, updated_at = clock_timestamp()
         WHERE id = ? AND name = ? AND review_status = 'PENDING_REVIEW'
           AND NOT is_active AND NOT is_synthetic AND source_verified_at IS NULL
        """)
        .params(toJson(input.conditions()), input.requiredFields().toArray(String[]::new),
            input.careLevel().name(), input.specialtyIds().toArray(String[]::new),
            input.sourceName(), input.sourceUrl(), id, input.name()).update();
    if (changed != 1) throw new IllegalStateException("Pending rule changed during import");
  }

  void rememberImport(UUID id) {
    jdbc.sql("""
        INSERT INTO safety.rule_imports (catalog_name, rule_id, last_snapshot)
        SELECT r.name, r.id, to_jsonb(r) FROM safety.rules r WHERE r.id = ?
        ON CONFLICT (rule_id) DO UPDATE SET last_snapshot = EXCLUDED.last_snapshot
        """).param(id).update();
  }

  public SafetyRule create(RuleDraftInput input) {
    return jdbc.sql(
            """
            INSERT INTO safety.rules
              (id, name, conditions, required_fields, care_level, specialty_ids, source_name, source_url)
            VALUES (?, ?, ?::jsonb, ?, ?, ?, ?, ?)
            RETURNING
            """
                + FIELDS)
        .params(
            UUID.randomUUID(),
            input.name(),
            toJson(input.conditions()),
            input.requiredFields().toArray(String[]::new),
            input.careLevel().name(),
            input.specialtyIds().toArray(String[]::new),
            input.sourceName(),
            input.sourceUrl())
        .query(this::map)
        .single();
  }

  public List<SafetyRule> list() {
    return jdbc.sql("SELECT " + FIELDS + " FROM safety.rules ORDER BY created_at DESC, id")
        .query(this::map)
        .list();
  }

  /**
   * The evaluator never sees draft, inactive, unverified or synthetic rules. Every rule goes to
   * services/ai in one request, so a rule its schema would reject (no "all" condition, a missing
   * list or more than 20 terms, legacy JSON shape) is skipped here instead of making the whole
   * Safety Gate UNAVAILABLE.
   */
  public List<ApprovedSafetyRule> listEvaluable() {
    return jdbc.sql(
            """
            SELECT id, conditions, required_fields, care_level, specialty_ids,
                   source_name, source_url, source_verified_at
              FROM safety.rules
             WHERE review_status = 'APPROVED' AND is_active = true
               AND is_synthetic = false AND source_verified_at IS NOT NULL
               AND btrim(source_name) <> ''
             ORDER BY id
            """)
        .query(
            (rs, row) -> {
              String id = rs.getString("id");
              String url = rs.getString("source_url");
              if (!RuleDraftInput.isHttpUrlWithoutCredentials(url)) return null;
              RuleDraftInput.Conditions conditions = fromJson(rs.getString("conditions"));
              if (!evaluable(conditions)) return null;
              return new ApprovedSafetyRule(
                  id,
                  conditions,
                  strings(rs.getArray("required_fields")),
                  CareLevel.valueOf(rs.getString("care_level")),
                  strings(rs.getArray("specialty_ids")),
                  new SourceReference(
                      id,
                      rs.getString("source_name"),
                      url,
                      Instants.iso(rs.getObject("source_verified_at", OffsetDateTime.class))),
                  "APPROVED",
                  true);
            })
        .list()
        .stream()
        .filter(java.util.Objects::nonNull)
        .toList();
  }

  public Optional<SafetyRule> get(UUID id) {
    return jdbc.sql("SELECT " + FIELDS + " FROM safety.rules WHERE id = ?")
        .param(id)
        .query(this::map)
        .optional();
  }

  /** Only DRAFT and RETURNED rules can be edited; an edited RETURNED rule goes back to DRAFT. */
  public Optional<SafetyRule> update(UUID id, RuleDraftInput input) {
    return jdbc.sql(
            """
            UPDATE safety.rules SET
              name = ?, conditions = ?::jsonb, required_fields = ?, care_level = ?,
              specialty_ids = ?, source_name = ?, source_url = ?,
              review_status = 'DRAFT', updated_at = now()
            WHERE id = ? AND review_status IN ('DRAFT', 'RETURNED')
            RETURNING
            """
                + FIELDS)
        .params(
            input.name(),
            toJson(input.conditions()),
            input.requiredFields().toArray(String[]::new),
            input.careLevel().name(),
            input.specialtyIds().toArray(String[]::new),
            input.sourceName(),
            input.sourceUrl(),
            id)
        .query(this::map)
        .optional();
  }

  /** Only an unchanged editable rule can enter review; submission never activates it. */
  public Optional<SafetyRule> submit(UUID id, String sourceName, String sourceUrl) {
    return jdbc.sql(
            """
            UPDATE safety.rules SET review_status = 'PENDING_REVIEW', updated_at = now()
            WHERE id = ? AND review_status IN ('DRAFT', 'RETURNED')
              AND source_name = ? AND source_url = ?
            RETURNING
            """
                + FIELDS)
        .params(id, sourceName, sourceUrl)
        .query(this::map)
        .optional();
  }

  /** Called inside the queue transaction so a competing decision cannot change the same rule. */
  Optional<SafetyRule> lockPendingReview(UUID id) {
    return jdbc.sql("SELECT " + FIELDS + """
         FROM safety.rules
         WHERE id = ? AND review_status = 'PENDING_REVIEW' AND NOT is_synthetic
         FOR UPDATE
        """)
        .param(id)
        .query(this::map)
        .optional();
  }

  void applyReview(UUID id, boolean approved) {
    int updated = jdbc.sql("""
        UPDATE safety.rules
           SET review_status = ?, is_active = ?,
               source_verified_at = CASE WHEN ? THEN now() ELSE NULL END,
               updated_at = now()
         WHERE id = ? AND review_status = 'PENDING_REVIEW' AND NOT is_synthetic
        """)
        .params(approved ? "APPROVED" : "RETURNED", approved, approved, id)
        .update();
    if (updated != 1) {
      throw new IllegalStateException("Expected exactly one pending safety rule to update");
    }
  }

  private SafetyRule map(ResultSet rs, int row) throws SQLException {
    return new SafetyRule(
        rs.getString("id"),
        rs.getString("name"),
        fromJson(rs.getString("conditions")),
        strings(rs.getArray("required_fields")),
        CareLevel.valueOf(rs.getString("care_level")),
        strings(rs.getArray("specialty_ids")),
        rs.getString("source_name"),
        rs.getString("source_url"),
        ReviewStatus.valueOf(rs.getString("review_status")),
        rs.getBoolean("is_synthetic"),
        Instants.iso(rs.getObject("created_at", OffsetDateTime.class)),
        Instants.iso(rs.getObject("updated_at", OffsetDateTime.class)));
  }

  /** Mirrors services/ai Conditions: 1..20 "all" terms and at most 20 "any" terms, no blanks. */
  static boolean evaluable(RuleDraftInput.Conditions conditions) {
    return conditions != null
        && terms(conditions.all(), 1)
        && terms(conditions.any(), 0);
  }

  private static boolean terms(List<String> values, int min) {
    return values != null
        && values.size() >= min
        && values.size() <= 20
        && values.stream().allMatch(v -> v != null && !v.isBlank());
  }

  private static List<String> strings(Array array) throws SQLException {
    return array == null ? List.of() : Arrays.asList((String[]) array.getArray());
  }

  private String toJson(RuleDraftInput.Conditions conditions) {
    try {
      return json.writeValueAsString(conditions);
    } catch (JsonProcessingException e) {
      throw new IllegalStateException("Cannot serialize rule conditions");
    }
  }

  private RuleDraftInput.Conditions fromJson(String value) {
    try {
      return json.readValue(value, RuleDraftInput.Conditions.class);
    } catch (JsonProcessingException e) {
      // Legacy synthetic fixtures may use another shape; they are never evaluated.
      return new RuleDraftInput.Conditions(List.of(), List.of());
    }
  }
}
