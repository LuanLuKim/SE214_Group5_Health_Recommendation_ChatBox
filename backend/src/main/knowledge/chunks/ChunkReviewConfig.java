package knowledge.chunks;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;

/** V025 is applied by Flyway before the postgres application serves review requests. */
@Configuration
@Profile("postgres")
class ChunkReviewConfig {
  @Bean
  ChunkReviewHandler chunkReviewHandler(JdbcClient jdbc) {
    return new ChunkReviewHandler(new ChunkReviewRepository(jdbc));
  }
}
