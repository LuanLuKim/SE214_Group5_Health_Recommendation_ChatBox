package knowledge;

import java.net.URI;
import java.net.URISyntaxException;
import java.text.Normalizer;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import knowledge.api.KnowledgeRetriever;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import shared.domain.Instants;
import shared.domain.SourceReference;

/** M2 → M4 RAG context from V025. Only the RAG corpus is admitted by the M7 loader. */
@Service
@Profile("postgres")
public class JdbcKnowledgeRetriever implements KnowledgeRetriever {
  private static final Pattern NONBLANK = Pattern.compile("(?U)\\S");
  private static final String SEARCH = """
      WITH terms AS (
        SELECT plainto_tsquery('simple', t.term) AS query
        FROM unnest(tsvector_to_array(to_tsvector('simple', ?))) AS t(term)
        WHERE t.term <> ALL (string_to_array(?, ','))
      ), wanted AS (
        SELECT string_agg('(' || query::text || ')', ' | ')::tsquery AS any_term, count(*) AS total
        FROM terms WHERE numnode(query) > 0
      )
      SELECT c.id, a.id AS article_id, a.title, c.text, a.source_name, c.source_url, a.verified_at
      FROM knowledge.chunks c
      JOIN knowledge.articles a ON a.id = c.article_id
      CROSS JOIN wanted w
      CROSS JOIN LATERAL (SELECT count(*) AS matched FROM terms t WHERE c.search @@ t.query) m
      WHERE c.search @@ w.any_term AND m.matched >= least(?, w.total)
        AND c.rag_eligible AND c.review_status = 'APPROVED'
        AND a.review_status = 'APPROVED' AND a.verified_at IS NOT NULL AND NOT a.is_synthetic
        AND (c.translation_status IS NULL OR c.translation_status IN ('auto_verified', 'reviewer_corrected'))
        AND NOT (c.scope_tags && ARRAY['foreign_service', 'stale_source']::text[])
        AND char_length(a.title) BETWEEN 1 AND 300 AND btrim(a.title) <> ''
        AND char_length(c.text) BETWEEN 1 AND 10000 AND btrim(c.text) <> ''
        AND btrim(a.source_name) <> ''
      -- Normalization 32 bounds rank to r/(1+r). Squared coverage rewards near-complete matches.
      ORDER BY (0.55 * ts_rank_cd(c.search, w.any_term, 32)
                + 0.45 * power(m.matched::double precision / NULLIF(w.total, 0), 2)) DESC,
               m.matched DESC, c.id
      LIMIT ? OFFSET ?
      """;

  private static final int DIVERSITY_WINDOW = 10;
  private static final int PREFERRED_PER_URL = 2;

  private final JdbcClient jdbc;

  private final String stopWords;
  private final int minMatchedTerms;

  /**
   * @param stopWords comma-separated filler words of a question that are not searched for
   * @param minMatchedTerms how many of the other words a chunk must contain (all of them if fewer)
   */
  public JdbcKnowledgeRetriever(JdbcClient jdbc,
      @Value("${app.knowledge.retrieval.stop-words:}") String stopWords,
      @Value("${app.knowledge.retrieval.min-matched-terms:2}") int minMatchedTerms) {
    this.jdbc = jdbc;
    this.stopWords = Arrays.stream(stopWords.split(","))
        .map(word -> composed(word.strip().toLowerCase(Locale.ROOT)))
        .filter(word -> !word.isEmpty())
        .collect(Collectors.joining(","));
    this.minMatchedTerms = Math.max(1, minMatchedTerms);
  }

  /** Stored text is composed (NFC); a typed question may use combining marks. */
  private static String composed(String value) {
    return Normalizer.normalize(value, Normalizer.Form.NFC);
  }

  @Override
  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public List<RetrievedChunk> retrieve(String query, int limit) {
    if (query == null || query.isBlank() || limit <= 0) return List.of();
    int maximum = Math.min(limit, MAX_CHUNKS);
    String question = composed(query);
    int window = Math.max(maximum, DIVERSITY_WINDOW);
    List<RetrievedChunk> result = new ArrayList<>(window);
    long offset = 0;
    while (true) {
      // Validate before counting towards the requested limit; malformed top hits cannot hide valid ones.
      // Bounded batches and a stable snapshot also avoid loading the entire matching corpus into memory.
      List<RetrievedChunk> batch = jdbc.sql(SEARCH).params(question, stopWords, minMatchedTerms, MAX_CHUNKS, offset)
          .query((rs, row) -> new RetrievedChunk(rs.getString("id"), rs.getString("title"), rs.getString("text"),
              new SourceReference(rs.getString("article_id"), rs.getString("source_name"), rs.getString("source_url"),
                  Instants.iso(rs.getObject("verified_at", OffsetDateTime.class)))))
          .list();
      for (RetrievedChunk chunk : batch) {
        if (!fits(chunk)) continue;
        result.add(chunk);
        if (result.size() == window) return diversify(result, maximum);
      }
      if (batch.size() < MAX_CHUNKS) return diversify(result, maximum);
      offset += batch.size();
    }
  }

  // Only promote alternatives from the first ten valid hits. Keep overflow in rank order
  // so a small corpus or a single useful source can still fill the requested limit.
  private static List<RetrievedChunk> diversify(List<RetrievedChunk> hits, int limit) {
    var counts = new HashMap<String, Integer>();
    var ordered = new ArrayList<RetrievedChunk>(hits.size());
    var deferred = new ArrayList<RetrievedChunk>();
    for (int i = 0; i < hits.size(); i++) {
      RetrievedChunk hit = hits.get(i);
      if (i >= DIVERSITY_WINDOW) {
        deferred.add(hit);
      } else if (counts.merge(hit.source().url(), 1, Integer::sum) <= PREFERRED_PER_URL) {
        ordered.add(hit);
      } else {
        deferred.add(hit);
      }
    }
    ordered.addAll(deferred);
    return List.copyOf(ordered.subList(0, Math.min(limit, ordered.size())));
  }

  private static boolean fits(RetrievedChunk chunk) {
    return within(chunk.id(), 128) && within(chunk.title(), 300) && within(chunk.text(), 10_000)
        && present(chunk.source().name()) && httpUrl(chunk.source().url());
  }

  private static boolean within(String value, int maximum) {
    // Keep the Java chat boundary's length limits too (UTF-16 for supplementary characters).
    return present(value) && value.length() <= maximum;
  }

  private static boolean present(String value) {
    return value != null && NONBLANK.matcher(value).find();
  }

  private static boolean httpUrl(String value) {
    try {
      URI url = new URI(value);
      return ("http".equals(url.getScheme()) || "https".equals(url.getScheme())) && url.getHost() != null;
    } catch (URISyntaxException error) { return false; }
  }
}
