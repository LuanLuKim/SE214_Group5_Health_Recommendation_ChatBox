package knowledge.authoring;

import com.fasterxml.jackson.databind.ObjectMapper;
import shared.domain.ReviewStatus;

/** UC-15 article drafts (knowledge.articles). */
public class ArticleDrafts extends DraftService<ArticleDraftInput, ArticleDraft> {
  public ArticleDrafts(DraftStore<ArticleDraftInput, ArticleDraft> store, ObjectMapper json) {
    // Deleting an editable article only fails when it changed between the delete and the read.
    super(store, json, ArticleDraftInput.class, "Không tìm thấy bài viết.", DraftFields::changed);
  }

  @Override
  protected boolean canUpdate(ArticleDraft current) {
    return current.editable() || current.reviewStatus() == ReviewStatus.APPROVED;
  }
}
