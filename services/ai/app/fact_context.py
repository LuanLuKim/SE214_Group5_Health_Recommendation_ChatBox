"""Vietnamese mention scope for the shared UC-07 vocabulary."""

import re
import unicodedata
from functools import lru_cache


# Fold accents for grammar and variants only. Literal vocabulary still distinguishes
# e.g. "họ" (they) from "ho" (cough). Input is already lowercase NFC.
def _fold(text: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", text.replace("đ", "d"))
                   if not unicodedata.combining(c))


_BREAK = re.compile(
    r"[.,;:!?…\n]+|\b(?:nhưng|nhung|tuy nhiên|tuy nhien|mà|ma)\b"
    r"|\b(?:và|va) (?=(?:tôi|toi|đang|dang|hiện|hien|bây giờ|bay gio|vẫn|van|muốn hỏi|muon hoi)\b)"
)
_HISTORY = re.compile(r"\b(?:nam ngoai|truoc day|tien su|da tung|tung|hoi nho|nhieu nam truoc)\b")
_PRESENT = re.compile(r"\b(?:hien nay|hien tai|bay gio|luc nay|hom nay|hien dang|van con)\b")
_NEGATION = re.compile(r"\b(?:khong(?! (?:chi|biet|ro|chac)\b)|chua|chang|phu nhan|da het)\b")
_COORDINATOR = re.compile(r"\b(?:va|hay|hoac) (?:cung )?(?=khong |chang |chua |da het |phu nhan |lai )")
_CORRECTION = re.compile(r"\b(?:da het|phu nhan|(?:khong|chang)(?: he)?(?: con)?(?: bi| co| thay| phai)?) $")
_HYPOTHETICAL = re.compile(
    r"\b(?:nếu|neu|giả sử|gia su)\b[^.,;:!?…\n]*?"
    r"(?=$|[.,;:!?…\n]|\b(?:nhưng|nhung|tuy nhiên|tuy nhien|mà|ma)\b)"
)
_PAST = re.compile(r"\bhom qua\b")
_EDUCATION = re.compile(
    r"\b(?:(?:nghia )?la gi|la nhu the nao|la the nao|dinh nghia cua|tim hieu ve)\b"
)
_INTERNAL = re.compile(r" (?:o )?(?:trong (?:bung|o bung|noi tang|nao|long nguc)|noi tang)\b")

# Only bind a time to a vague symptom or to its direct follow-up answer.
_START_TIME = re.compile(
    r"(?:bat dau )?tu (?:hom qua|hom nay|sang nay|toi qua|trua nay|chieu nay|[0-9]{1,2} gio)"
    r"(?: den (?:gio|nay))?"
)
_ADULT = r"(?:nguoi lon|toi (?:1[89]|[2-9][0-9]|1[01][0-9]) tuoi)"
_FEVER_DURATION = (
    r" (?:bi )?sot (?:keo dai |lien tuc )?(?:da )?(?:(?:hon|tren) (?:3|ba)|[4-9]|[1-9][0-9]) ngay"
)
_AGE_COMMA = re.compile(r"\b((?:tôi|toi) [0-9]{2,3} (?:tuổi|tuoi)), *(?=(?:bị |bi )?(?:sốt|sot)\b)")
_SURGERY = re.compile(r"\b(?:phau thuat|sau mo|vet mo)\b")
_ONSET = r"(?:dot ngot|dot nhien|bong nhien) (?:(?:toi|anh ay|chi ay) )?(?:thay )?"
_SIDE = r"(?:trai|phai)"
_VARIANTS = {
    "unresponsive": r"khong dap ung",
    "collapsed": r"do guc",
    "adult_fever_over_three_days": _ADULT + _FEVER_DURATION,
    "not_breathing_normally": r"tho ngap ca",
    "severe_breathlessness": r"kho tho rat (?:nang|du doi)",
    "sudden_facial_droop": _ONSET + r"meo (?:mot ben )?mat",
    "sudden_arm_weakness": _ONSET + rf"(?:tay {_SIDE} yeu|yeu (?:mot tay|tay {_SIDE}))",
    "sudden_one_sided_weakness": _ONSET + rf"(?:nua nguoi (?:ben {_SIDE} )?yeu|yeu nua nguoi)",
    "sudden_speech_difficulty": _ONSET + r"noi kho",
    "seizure_over_five_minutes": r"co giat lien tuc (?:da )?(?:[6-9]|[1-9][0-9]{1,2}) phut",
    "repeated_seizures": r"co giat nhieu con",
    "no_recovery_between_seizures": r"chua tinh giua cac con",
    "heavy_bleeding": r"chay (?:rat )?nhieu mau|chay mau rat nhieu",
    "unspecified_pain": r"(?<=khong con )bi dau|(?<=khong )bi dau|(?<=da het )dau",
    "imminent_suicidal_intent": r"sap tu sat ngay",
}
_ALLERGY = re.compile(r"\bdi ung (\w+(?: \w+){0,2}),? vua an \1(?= (?:xong|thi|va|nen)\b|,|$)")


@lru_cache(maxsize=4)
def _patterns(items: tuple[tuple[str, str], ...]):
    ids = {fact for _, fact in items}
    for_folded = [(pattern, fact, True) for fact, pattern in _VARIANTS.items() if fact in ids]
    literals = [(re.escape(keyword), fact, False) for keyword, fact in items]
    return [(re.compile(r"\b(?:" + pattern + r")\b"), fact, folded)
            for pattern, fact, folded in literals + for_folded]


def _assertion(prefix: str, mention: str = "") -> bool | None:
    """True affirms, False retracts, None leaves previous evidence unchanged."""
    current = _PRESENT.split(prefix)[-1]
    if _HISTORY.search(current):
        return None
    if current.endswith(" va ") and mention.startswith(("khong ", "chua ")):
        return True
    predicate = _COORDINATOR.split(current)[-1]
    negation = _NEGATION.search(predicate)
    if not negation:
        return True
    if _PAST.search(current):
        return None
    if _CORRECTION.fullmatch(predicate[negation.start():]):
        return False
    return None


def current_facts(text: str, keywords: dict[str, str], qualifiers: dict[str, set[str]]) -> set[str]:
    patterns = _patterns(tuple(keywords.items()))
    facts = set()
    # Preserve the scope of "nếu ... và tôi ..." across coordinated subjects.
    # Bind age only to an immediately following fever, never across a new subject.
    text = _HYPOTHETICAL.sub(";", _AGE_COMMA.sub(r"\1 ", text))
    for clause in _BREAK.split(text):
        if not clause.strip():
            continue
        folded = _fold(clause)
        if _EDUCATION.search(folded):
            continue
        mentions = []
        for pattern, fact, use_folded in patterns:
            for match in pattern.finditer(folded if use_folded else clause):
                start, end = match.span()
                if not use_folded:
                    # The original and folded offsets can differ after combining marks.
                    start = len(_fold(clause[:start]))
                    end = start + len(_fold(match.group()))
                mentions.append((start, end, fact))
        mentions.sort()
        # Negation inside a sign ("không đáp ứng") belongs to that sign.
        # Mask its span for later mentions while keeping any preceding cues.
        context = folded
        denied_end = None
        for start, end, fact in mentions:
            if fact == "unspecified_pain" and not re.fullmatch(
                r"(?: (?:tu|hom|da|duoc|luc|sang|toi qua)\b.*)?", folded[end:].rstrip()
            ):
                continue
            if fact == "heavy_bleeding" and _INTERNAL.match(folded[end:]):
                continue
            if fact == "cut_or_graze_pus" and _SURGERY.search(folded):
                continue
            assertion = _assertion(context[:start], folded[start:end])
            if assertion is None and denied_end is not None and context[denied_end:start] == " va ":
                assertion = False
            if assertion is None:
                continue
            if not assertion:
                denied_end = end
                if fact == "fever":
                    if any(pos == start and other == "high_body_temperature" for pos, _, other in mentions):
                        continue
                    facts.discard("high_body_temperature")
                    facts.discard("very_high_body_temperature")
                    facts.discard("adult_fever_over_three_days")
                if fact == "persistent_fever":
                    facts.discard("adult_fever_over_three_days")
                variants = qualifiers.get(fact, set())
                if variants and any(pos == start and other in variants for pos, _, other in mentions):
                    continue
                facts.difference_update(variants)
                facts.discard(fact)
                continue
            if fact in {"chest_pain", "abdominal_pain", "headache"}:
                facts.discard("unspecified_pain")
            if fact in {"unspecified_pain", "feeling_unwell"}:
                if fact not in facts:
                    facts.discard("onset")
                if _START_TIME.fullmatch(folded[end:].strip()):
                    facts.add("onset")
            facts.add(fact)
            context = context[:start] + " " * (end - start) + context[end:]
        if not facts.intersection({"unspecified_pain", "feeling_unwell"}):
            facts.discard("onset")
        elif _START_TIME.fullmatch(folded.strip()):
            facts.add("onset")
    # A known allergy alone or an unrelated meal is insufficient. Require the
    # same named food on both sides of the optional comma.
    if "recent_allergen_exposure" in keywords.values():
        for sentence in re.split(r"[.;!?\n]", _fold(text)):
            for match in _ALLERGY.finditer(sentence):
                if _assertion(sentence[:match.start()]) and not _EDUCATION.search(sentence):
                    facts.add("recent_allergen_exposure")
    return facts
