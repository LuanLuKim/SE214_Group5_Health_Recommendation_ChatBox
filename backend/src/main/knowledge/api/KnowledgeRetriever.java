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
 * <p>No implementation is registered until the {@code knowledge.chunks} migration (V025, M2) is on main; the
 * chat then sends no chunks. M2 registers one bean (for example {@code @Profile("postgres")}) reading
 * {@code knowledge.chunks}.
 */
public interface KnowledgeRetriever {
  /** The AI service accepts at most this many chunks per request. */
  int MAX_CHUNKS = 20;

  /** At most {@code limit} chunks relevant to {@code query}, most relevant first; never null. */
  List<RetrievedChunk> retrieve(String query, int limit);

  /**
   * One passage. Field limits are those of the AI service request ({@code RagChunk}): {@code id} 1–128
   * characters, {@code title} 1–300, {@code text} 1–10000, and a source with an http(s) URL and a
   * verification date. The chat drops a chunk that does not fit rather than failing the answer.
   */
  record RetrievedChunk(String id, String title, String text, SourceReference source) {}
}
