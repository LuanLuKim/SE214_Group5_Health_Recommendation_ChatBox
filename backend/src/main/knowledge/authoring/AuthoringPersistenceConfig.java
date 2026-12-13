package knowledge.authoring;

import com.fasterxml.jackson.databind.ObjectMapper;
import knowledge.review.ReviewContracts.ContentType;
import knowledge.review.ReviewSubjectHandler;
import knowledge.chunks.ChunkReviewHandler;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;

/** UC-15 needs the database: with DATA_MODE=mock these beans do not exist and the routes answer 503. */
@Configuration
@Profile("postgres")
class AuthoringPersistenceConfig {
  @Bean
  ArticleDrafts articleDrafts(JdbcClient jdbc, ObjectMapper json) {
    return new ArticleDrafts(new ArticleDraftRepository(jdbc), json);
  }

  @Bean
  TemplateDrafts templateDrafts(JdbcClient jdbc, ObjectMapper json) {
    return new TemplateDrafts(new TemplateDraftRepository(jdbc, json), json);
  }

  @Bean
  ContentReviewRepository articleReviewReader(JdbcClient jdbc, ObjectMapper json) {
    return new ContentReviewRepository(jdbc, json, ContentType.ARTICLE);
  }

  @Bean
  ContentReviewRepository templateReviewReader(JdbcClient jdbc, ObjectMapper json) {
    return new ContentReviewRepository(jdbc, json, ContentType.TEMPLATE);
  }

  @Bean
  ReviewSubjectHandler articleReviewHandler(@Qualifier("articleReviewReader") ContentReviewRepository repository,
      ObjectProvider<ChunkReviewHandler> chunks) {
    return new ContentReviewHandler(repository, chunks);
  }

  @Bean
  ReviewSubjectHandler templateReviewHandler(@Qualifier("templateReviewReader") ContentReviewRepository repository,
      ObjectProvider<ChunkReviewHandler> chunks) {
    return new ContentReviewHandler(repository, chunks);
  }
}
