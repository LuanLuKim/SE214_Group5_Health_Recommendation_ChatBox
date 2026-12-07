package knowledge.chunks;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;

/** V025 is applied by Flyway before the postgres application serves review requests. */
@Configuration
@Profile("postgres")
class ChunkReviewConfig {
  @Bean
  ChunkReviewReader chunkReviewReader(JdbcClient jdbc, ObjectMapper json) {
    return new ChunkReviewReader(jdbc, json);
  }

  @Bean
  ChunkReviewHandler chunkReviewHandler(JdbcClient jdbc) {
    return new ChunkReviewHandler(new ChunkReviewRepository(jdbc));
  }
}
