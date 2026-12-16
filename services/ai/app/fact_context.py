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
    r"[.,;:!?…\n]+|\b(?:nhưng|nhung|tuy nhiên|tuy nhien|mà còn|ma con)\b"
    r"|\b(?:và|va) (?=(?:tôi|toi|đang|dang|hiện|hien|bây giờ|bay gio|vẫn|van|muốn hỏi|muon hoi)\b)"
)
_HISTORY = re.compile(r"\b(?:nam ngoai|truoc day|tien su|da tung|tung|hoi nho|nhieu nam truoc)\b")
_PRESENT = re.compile(r"\b(?:hien nay|hien tai|bay gio|luc nay|hom nay|hien dang|van con)\b")
_NEGATION = re.compile(r"\b(?:khong(?! (?:chi|biet|ro|chac)\b)|chua|chang|phu nhan|da het)\b")
_EDUCATION = re.compile(
    r"\b(?:(?:nghia )?la gi|la nhu the nao|la the nao|dinh nghia cua|tim hieu ve)\b"
)
_INTERNAL = re.compile(r" (?:o )?(?:trong (?:bung|o bung|noi tang|nao|long nguc)|noi tang)\b")

_ONSET = r"(?:dot ngot|dot nhien|bong nhien) (?:(?:toi|anh ay|chi ay) )?(?:thay )?"
_SIDE = r"(?:trai|phai)"
_VARIANTS = {
    "unresponsive": r"khong dap ung",
    "collapsed": r"do guc",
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


def _affirmed(prefix: str, mention: str = "") -> bool:
    prefix = _PRESENT.split(prefix)[-1]
    if _HISTORY.search(prefix):
        return False
    # In a list, a new explicitly negative phrase can itself name a positive sign.
    if prefix.endswith(" va ") and mention.startswith(("khong ", "chua ")):
        return True
    return not _NEGATION.search(prefix)


def current_facts(text: str, keywords: dict[str, str]) -> set[str]:
    patterns = _patterns(tuple(keywords.items()))
    facts = set()
    for clause in _BREAK.split(text):
        if not clause.strip():
            continue
        folded = _fold(clause)
        if _EDUCATION.search(folded):
            continue
        mentions = sorted(
            (match.start(), match.end(), fact)
            for pattern, fact, use_folded in patterns
            for match in pattern.finditer(folded if use_folded else clause)
        )
        # Negation inside a sign ("không đáp ứng") belongs to that sign.
        # Mask its span for later mentions while keeping any preceding cues.
        context = folded
        for start, end, fact in mentions:
            if not _affirmed(context[:start], folded[start:end]):
                continue
            if fact == "unspecified_pain" and folded[end:].strip():
                continue
            if fact == "heavy_bleeding" and _INTERNAL.match(folded[end:]):
                continue
            facts.add(fact)
            context = context[:start] + " " * (end - start) + context[end:]
    # A known allergy alone or an unrelated meal is insufficient. Require the
    # same named food on both sides of the optional comma.
    if "recent_allergen_exposure" in keywords.values():
        for sentence in re.split(r"[.;!?\n]", _fold(text)):
            for match in _ALLERGY.finditer(sentence):
                if _affirmed(sentence[:match.start()]) and not _EDUCATION.search(sentence):
                    facts.add("recent_allergen_exposure")
    return facts
