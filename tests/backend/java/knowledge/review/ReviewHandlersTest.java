package knowledge.review;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import shared.web.ApiException;

class ReviewHandlersTest {
  @Test
  void aDecisionGoesToTheHandlerOfItsSubjectType() {
    RecordingHandler rules = new RecordingHandler(ReviewSubjectType.RULE);
    RecordingHandler articles = new RecordingHandler(ReviewSubjectType.ARTICLE);
    ReviewHandlers handlers = handlers(rules, articles);

    ReviewDecision decision = decision(ReviewSubjectType.RULE);
    handlers.apply(decision);

    assertThat(rules.applied).containsExactly(decision);
    assertThat(articles.applied).isEmpty();
    assertThat(handlers.handlerFor(ReviewSubjectType.ARTICLE)).containsSame(articles);
  }

  @Test
  void aTypeNobodyHandlesIsRefusedSoTheQueueRollsBack() {
    ReviewHandlers handlers = handlers(new RecordingHandler(ReviewSubjectType.RULE));

    assertThat(handlers.handlerFor(ReviewSubjectType.FEEDBACK)).isEmpty();
    assertThatThrownBy(() -> handlers.apply(decision(ReviewSubjectType.FEEDBACK)))
        .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("REVIEW_SUBJECT_UNSUPPORTED"));
    assertThatThrownBy(() -> handlers.apply(null))
        .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("INVALID_REVIEW_DECISION"));
  }

  @Test
  void twoHandlersForOneTypeStopTheStart() {
    assertThatThrownBy(() -> handlers(
            new RecordingHandler(ReviewSubjectType.RULE), new RecordingHandler(ReviewSubjectType.RULE)))
        .isInstanceOf(IllegalStateException.class)
        .hasMessageContaining("RULE");
  }

  @Test
  void withNoHandlerAtAllItStillStarts() {
    assertThat(handlers().handlerFor(ReviewSubjectType.RULE)).isEmpty();
  }

  private static ReviewHandlers handlers(ReviewSubjectHandler... beans) {
    Map<String, Object> named = new LinkedHashMap<>();
    for (int i = 0; i < beans.length; i++) named.put("handler" + i, beans[i]);
    return new ReviewHandlers(new StaticListableBeanFactory(named).getBeanProvider(ReviewSubjectHandler.class));
  }

  private static ReviewDecision decision(ReviewSubjectType type) {
    return new ReviewDecision(type, UUID.randomUUID(), UUID.randomUUID(), ReviewDecision.Outcome.APPROVED, "");
  }

  static final class RecordingHandler implements ReviewSubjectHandler {
    final ReviewSubjectType type;
    final List<ReviewDecision> applied = new ArrayList<>();

    RecordingHandler(ReviewSubjectType type) {
      this.type = type;
    }

    @Override
    public ReviewSubjectType subjectType() {
      return type;
    }

    @Override
    public List<ReviewItem> pending() {
      return List.of();
    }

    @Override
    public void apply(ReviewDecision decision) {
      applied.add(decision);
    }
  }
}
