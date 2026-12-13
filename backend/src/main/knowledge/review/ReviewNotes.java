package knowledge.review;

/** Consistent Unicode whitespace handling for review reasons and feedback action notes. */
final class ReviewNotes {
  private ReviewNotes() {}

  static String trim(String value) {
    int first = 0;
    int last = value.length();
    while (first < last && space(value.charAt(first))) first++;
    while (last > first && space(value.charAt(last - 1))) last--;
    return value.substring(first, last);
  }

  private static boolean space(char value) {
    return Character.isWhitespace(value) || Character.isSpaceChar(value) || value == '\uFEFF';
  }
}
