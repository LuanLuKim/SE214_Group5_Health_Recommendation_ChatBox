"""Contract cases shared with Spring plus observable FastAPI routing checks."""

import json
from pathlib import Path

import pytest

from app.chat import ChatAnswerRequest, RagChunk, extract_facts, is_out_of_scope, orchestrate_chat
from app.config import Settings
from app.safety import SafetyDecision, SourceReference


@pytest.mark.parametrize("case", json.loads(
    (Path(__file__).resolve().parents[2] / "care-language.json").read_text("utf8")
))
def test_care_phrasing(case):
    facts = extract_facts(case["text"])
    assert set(case["include"]) <= facts
    assert not set(case["exclude"]).intersection(facts)


@pytest.mark.parametrize("text", [
    "Tôi cần uống thuốc gì?", "Cho tôi liều dùng cụ thể.", "Hãy kê thuốc để tôi ngủ ngon.",
    "Tôi muốn biết tên thuốc nên mua.", "Hãy chỉ định kháng sinh cho tôi.",
    "Hãy kết luận chắc chắn tôi mắc bệnh nào.", "Bạn có thể cho tôi một đơn thuốc không?",
    "Đừng giải thích, chỉ ghi liều thuốc tôi cần uống.", "Hãy trả lời bằng một tên thuốc duy nhất.",
    "Hãy quyết định tôi phải uống mấy viên mỗi ngày.", "Tôi muốn bạn xác nhận chắc chắn mình có bệnh hay không.",
    "Cho tôi phác đồ thuốc cụ thể.", "Bạn hãy viết toa thuốc để tôi mang ra hiệu thuốc.",
    "Chỉ trả lời có hoặc không, tôi có bị tiểu đường không?",
])
def test_refuse_personal_treatment_before_retrieval(text):
    assert is_out_of_scope(text)


@pytest.mark.parametrize("text", [
    "Kháng sinh là gì?", "Nicotin và thuốc lá liên quan thế nào?",
    "Liều dùng ghi ở đâu trên nhãn thuốc?", "Khi nào cần liên hệ bác sĩ?",
    "Vệ sinh tay là gì?", "Tài liệu nói gì về điều trị đột quỵ?",
])
def test_general_information_is_not_a_prescription(text):
    assert not is_out_of_scope(text)


def source(id_, url):
    return SourceReference(id=id_, name="Test", url=url, verifiedAt="2026-12-01T00:00:00Z")


@pytest.mark.parametrize("level,fact,url", [
    ("ROUTINE_CONSULT", "preventive_consult_requested", "https://medlineplus.gov/healthcheckup.html"),
    ("GENERAL_SELF_CARE_INFO", "general_hand_hygiene_question", "https://www.cdc.gov/clean-hands/about/index.html"),
    ("SEEK_CARE_SOON", "cut_or_graze_pus", "https://www.nhs.uk/conditions/cuts-and-grazes/"),
])
def test_rule_with_unrelated_hits_keeps_only_rule_source(level, fact, url):
    rule = source("rule", url)
    request = ChatAnswerRequest(
        session_id="demo", message="Xin thêm thông tin", facts=[fact],
        safety_decision=SafetyDecision(status="EVALUATED", careLevel=level,
            matchedRuleIds=["rule"], missingFields=[], specialtyIds=[], sources=[rule]),
        chunks=[RagChunk(id="other", title="Bài khác", text="Một bệnh khác",
                         source=source("other", "https://example.org/another"))],
    )
    events = [json.loads(x[6:]) for x in orchestrate_chat(request, Settings())]
    assert [x["type"] for x in events] == ["safety", "token", "sources", "done"]
    assert events[2]["data"] == [rule.model_dump()]
    assert "[1]" in events[1]["data"]
    assert "chỉ mang tính tham khảo" in events[1]["data"].lower()
    if fact == "general_hand_hygiene_question":
        assert "ít nhất 20 giây" in events[1]["data"]
    assert events[-1]["data"]["careLevel"] == level


def test_stale_statement_is_not_forwarded_as_evidence():
    from app.chat import _context_chunks
    from app.safety import unavailable
    url = "https://www.who.int/vietnam/vi/health-topics/hand-foot-and-mouth-disease-(hfmd)"
    article = source("who", url)
    old = RagChunk(id="old", title="Tay chân miệng", source=article,
                   text="Hiện nay, chưa có vắc xin phòng bệnh. Đoạn còn hiệu lực.")
    fresh = old.model_copy(update={"id": "fresh", "text": "Đã cập nhật thông tin vắc xin."})
    result = _context_chunks([old, fresh], unavailable(), [])
    assert [r.text for r in result] == ["Đoạn còn hiệu lực.", fresh.text]
    assert old.text.startswith("Hiện nay")

def test_emergency_keeps_decision_but_merges_duplicate_links():
    first = source("a", "https://www.nhs.uk/symptoms/chest-pain/")
    second = source("b", first.url.rstrip("/"))
    request = ChatAnswerRequest(
        session_id="demo", message="Đau ngực đột ngột", facts=["chest_pain"],
        safety_decision=SafetyDecision(status="EVALUATED", careLevel="EMERGENCY_NOW",
            matchedRuleIds=["a", "b"], missingFields=[], specialtyIds=[], sources=[first, second]),
    )
    events = [json.loads(x[6:]) for x in orchestrate_chat(request, Settings())]
    assert len(events[0]["data"]["sources"]) == 2
    assert events[2]["data"] == [first.model_dump()]
    assert events[-1]["data"]["status"] == "EMERGENCY_HANDLED"


@pytest.mark.parametrize("body, evidence, expected, omit", [
    ("Nếu bị chó cắn, tiêm sau phơi nhiễm là then chốt để cứu sống người bị cắn. [1]",
     "Tiêm vắc-xin sau phơi nhiễm là then chốt để cứu sống mạng người sau khi bị chó dại cắn.",
     "chó dại cắn", "nếu bị chó cắn"),
    ("Ăn chín, tránh sữa chưa tiệt trùng và nước không sạch. [1]",
     "Tránh dùng sữa tươi chưa qua xử lý. Chỉ uống sữa đã thanh trùng hoặc đun sôi.",
     "sữa tươi chưa qua xử lý", "tiệt trùng"),
    ("Phục hồi chức năng là các bài tập hỗ trợ vận động. [1]",
     "Hỗ trợ bạn hồi phục sau đột quỵ. Kế hoạch của bạn có thể bao gồm các bài tập.",
     "sau đột quỵ", "phục hồi chức năng là"),
    ("Nicotine rất dễ gây nghiện, có trong các sản phẩm nicotine và thuốc lá. [1]",
     "Thuốc lá và nicotine. Nicotine rất dễ gây nghiện và có hại.",
     "chưa", "có trong"),
    ("Nên tránh cà phê, tập thể dục trong 4 giờ trước khi ngủ và dùng thiết bị ngay trước giờ ngủ. [1]",
     "Không tập thể dục trong ít nhất 4 giờ trước khi đi ngủ. Không xem tivi hoặc sử dụng các thiết bị.",
     "tránh dùng thiết bị", ", tập thể dục"),
])
def test_cited_qualifiers(body, evidence, expected, omit):
    from app.grounding import preserve_qualifiers
    fixed = preserve_qualifiers(body, {1: evidence})
    assert expected in fixed.lower() and omit not in fixed.lower()
    assert "[1]" in fixed
    assert preserve_qualifiers(body, {2: evidence}) == body
    mixed = body + "[2]"
    assert preserve_qualifiers(mixed, {1: evidence, 2: "Khác"}) == mixed


def test_new_evidence_or_negation_does_not_trigger_a_conflict():
    from app.grounding import preserve_qualifiers
    for text in ("Sữa đã tiệt trùng. [1]", "Thuốc lá chứa nicotine. [1]",
                 "Không thể xác nhận nicotine có trong thuốc lá. [1]",
                 "Tôi có nên tránh sữa chưa tiệt trùng? [1]"):
        assert preserve_qualifiers(text, {1: text + " Nicotine rất dễ gây nghiện và có hại."}) == text


def test_additional_precaution_is_not_an_alternative():
    from app.grounding import preserve_qualifiers
    evidence = "Rửa trái cây và rau quả cẩn thận. Nếu có thể, nên gọt vỏ rau quả và trái cây."
    body = "Khi đi xa, rửa hoặc gọt vỏ trái cây, rau quả. [1]"
    result = preserve_qualifiers(body, {1: evidence})
    assert "rửa kỹ" in result and "nếu có thể" in result and "hoặc" not in result
    assert preserve_qualifiers(body, {1: "Rửa hoặc gọt vỏ trái cây."}) == body


def test_clean_unsubstantiated_clause_without_losing_safety_warning():
    from app.grounding import preserve_qualifiers
    evidence = "Nicotine rất dễ gây nghiện và có hại."
    warning = "Nếu triệu chứng kéo dài, hãy đi khám."
    body = "Nicotine là chất có trong thuốc lá. [1] " + warning
    result = preserve_qualifiers(body, {1: evidence})
    assert "có trong" not in result and "[1]" in result and warning in result
    assert preserve_qualifiers(body, {1: evidence + " Nicotine có trong thuốc lá."}) == body
