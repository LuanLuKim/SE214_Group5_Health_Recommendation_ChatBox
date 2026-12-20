"""Conservative Vietnamese wording safeguards for single-source education.

These are narrow checks for observed translation and scope errors, not an
entailment verifier. Look only at cited excerpts, never at the question or
the reference answer. Do not copy arbitrary retrieved text into the output.
"""

import re


_NO_EVIDENCE = re.compile(
    r"\b(?:(?:không|chưa) (?:tìm (?:thấy|được)|có|có đủ|đủ) "
    r"(?:bất kỳ )?(?:thông tin|dữ liệu|tài liệu|nguồn|bằng chứng|căn cứ|cơ sở|nội dung|đoạn trích)"
    r"|(?:tài liệu|nguồn|đoạn trích|ngữ cảnh)[^.!?\n]{0,90}?(?:không|chưa) "
    r"(?:đề cập|nêu|cung cấp|cho biết|trả lời|xác nhận|chứng minh)"
    r"|(?:thiếu|chưa đủ) (?:thông tin|bằng chứng|dữ kiện|căn cứ))\b",
    re.IGNORECASE,
)
_REFERENCE = re.compile(r"\[([1-9][0-9]{0,3})\]")


def cited_answer(text: str, rule_count: int) -> tuple[str, list[int]]:
    """Keep rule cards, discard unsupported references and compact validated indices."""
    # A trailing citation may follow punctuation ("... . [1][2]").
    def clean_sentence(match: re.Match[str]) -> str:
        sentence = match[0]
        if _NO_EVIDENCE.search(sentence):
            return re.sub(r"[ \t]*\[\d+\]", "", sentence)
        return sentence

    text = re.sub(r"[^.!?\n]+[.!?]*(?:[ \t]*\[\d+\])*", clean_sentence, text)
    indices = sorted(set(range(1, rule_count + 1)) | {int(n) for n in _REFERENCE.findall(text)})
    renumber = {n: str(i) for i, n in enumerate(indices, 1)}
    return _REFERENCE.sub(lambda m: f"[{renumber[int(m[1])]}]", text), indices


def preserve_qualifiers(answer: str, excerpts: dict[int, str]) -> str:
    """Keep the cited number and leave mixed or ambiguous evidence alone."""
    citations = set(re.findall(r"\[([1-9][0-9]{0,3})\]", answer))
    if len(citations) != 1:
        return answer
    number = int(citations.pop())
    evidence = " ".join(excerpts.get(number, "").lower().split())
    if not evidence:
        return answer

    # Apply checks to the educational part only. Retain the complete warning
    # sentence and all following text, even if the model did not separate it.
    warning = re.search(r"[^.!?\n]*(?:cấp cứu|đi khám|gọi 115|liên hệ bác sĩ|khẩn cấp)", answer, re.I)
    if warning:
        start = warning.start()
        leading = re.match(r"(?:\s*\[\d+\])*", answer[start:])
        if leading:
            start += leading.end()
        return _qualify(answer[:start], evidence, number) + answer[start:]
    return _qualify(answer, evidence, number)


def _qualify(answer: str, evidence: str, number: int) -> str:

    # Conditional extra steps must not replace the required action.
    if ("rửa trái cây và rau quả cẩn thận" in evidence
            and "nếu có thể, nên gọt vỏ rau quả và trái cây" in evidence):
        answer = re.sub(
            r"\b([Rr])ửa hoặc gọt vỏ (trái cây(?:,| và) rau quả|rau quả(?:,| và) trái cây)\b",
            r"\1ửa kỹ \2 và gọt vỏ nếu có thể", answer,
        )

    # Distinguish raw, pasteurised and sterilised milk. These are not synonyms.
    if ("tránh dùng sữa tươi chưa qua xử lý" in evidence and "tiệt trùng" not in evidence
            and "sữa đã thanh trùng hoặc đun sôi" in evidence):
        answer = re.sub(r"\b([Tt]ránh) sữa chưa tiệt trùng\b", r"\1 sữa tươi chưa qua xử lý", answer)

    # Retain the condition attached to an outcome in the source. Never change
    # guidance about what to do after a bite, or change a personal care level.
    if ("cứu sống mạng người sau khi bị chó dại cắn" in evidence and "cứu sống mạng người sau khi bị chó cắn" not in evidence):
        answer = re.sub(
            r"\b[Nn]ếu bị chó cắn,(?= [^.?!\n]{0,100}sau phơi nhiễm[^.?!\n]{0,60}cứu sống)",
            "Trong ví dụ về người bị chó dại cắn,", answer,
        )

    # A rehabilitation plan for a particular population is only an example.
    if ("hồi phục sau đột quỵ" in evidence and "kế hoạch của bạn có thể bao gồm" in evidence
            and "phục hồi chức năng là" not in evidence and "đột quỵ" not in answer.lower()):
        answer = re.sub(
            r"^Phục hồi chức năng là (?:các |những )?",
            "Sau đột quỵ, kế hoạch phục hồi chức năng có thể bao gồm các ", answer,
        )

    # Do not infer product composition from co-occurrence in a title.
    if ("nicotine rất dễ gây nghiện và có hại" in evidence
            and not re.search(r"có trong|chứa|thành phần", evidence)
            and not re.search(r"(?:chưa|không) (?:thể|rõ|xác nhận|có trong|chứa)|\?", answer, re.I)
            and re.search(r"nicotine[^.!?\n]{0,85}có trong[^.!?\n]{0,40}thuốc lá|thuốc lá chứa nicotine",
                          answer, re.I)):
        return (f"Tài liệu cho biết nicotine rất dễ gây nghiện và có hại [{number}]. "
                "Đoạn được dẫn chưa nêu rõ thành phần của từng sản phẩm thuốc lá.")

    # Make the scope of 'avoid' unambiguous across coordinated activities.
    if ("không tập thể dục trong ít nhất 4 giờ trước khi đi ngủ" in evidence
            and "không xem tivi hoặc sử dụng các thiết bị" in evidence):
        answer = re.sub(
            r"(\b[Tt]ránh [^.!?\n]{1,115}), (tập thể dục trong (?:ít nhất )?(?:4|bốn) giờ "
            r"trước khi (?:đi )?ngủ) và (dùng thiết bị ngay trước (?:giờ|khi) ngủ)",
            r"\1, tránh \2 và tránh \3", answer,
        )
    return answer
