package knowledge.api;

import java.util.List;
import shared.domain.SourceReference;

/**
 * M2 → M4: passages of approved knowledge that the chat sends to the AI service as RAG context.
 *
 * <p>An implementation returns only chunks that are safe to serve:
 *
 * <ul>
 *   <li>{@code knowledge.chunks.rag_eligible = true}, which UC-17 sets only for an approved chunk of an
 *       approved, verified, non-synthetic article whose translation passed (see
 *       {@code knowledge/ingest/README.md});
 *   <li>not {@code RETIRED};
 *   <li>none tagged {@code foreign_service} or {@code stale_source}, and never the {@code expert_reference}
 *       corpus (agreed with M2 on 19–20/11).
 * </ul>
 *
 * <p>{@code knowledge.JdbcKnowledgeRetriever} is the implementation under the {@code postgres} profile
 * (V025, #209). It rechecks article/translation eligibility and citation limits at read time. The
 * loader excludes {@code expert_reference} before persistence; V025 has no stored corpus column.
 * Mock mode has no retriever bean.
 */
public interface KnowledgeRetriever {
  /** The AI service accepts at most this many chunks per request. */
  int MAX_CHUNKS = 20;

  /**
   * At most {@code min(limit, MAX_CHUNKS)} chunks, ranked with stable ID ties and source diversity; never null.
   * Null/blank queries or nonpositive limits return an empty list. The query is a user's question: it is
   * composed (NFC), searched with PostgreSQL simple full-text search without the configured filler words,
   * and a chunk needs only the configured minimum number of the remaining words. Chunks with more of them
   * come first. No tsquery operators or substring fallback.
   */
  List<RetrievedChunk> retrieve(String query, int limit);

  /**
   * One passage. Field limits are those of the AI service request ({@code RagChunk}): {@code id} 1–128
   * characters, {@code title} 1–300, {@code text} 1–10000, and a source with an http(s) URL and a
   * verification date. The chat drops a chunk that does not fit rather than failing the answer.
   */
  record RetrievedChunk(String id, String title, String text, SourceReference source) {}
}
