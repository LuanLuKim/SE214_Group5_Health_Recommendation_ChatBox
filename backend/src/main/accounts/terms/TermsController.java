package accounts.terms;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import shared.web.ApiResponse;

@RestController
@RequestMapping("/api/v1/accounts/terms")
public class TermsController {
  private final TermsDocumentService terms;

  public TermsController(TermsDocumentService terms) {
    this.terms = terms;
  }

  @GetMapping("/current")
  public ResponseEntity<ApiResponse.Success<TermsDocument>> current() {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(ApiResponse.of(terms.current()));
  }
}
