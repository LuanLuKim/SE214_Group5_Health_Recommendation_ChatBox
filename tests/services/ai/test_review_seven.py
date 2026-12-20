"""Regression tests for the seven returned demo submissions. In-memory previews only."""
import json
from pathlib import Path

import pytest

from app.chat import extract_facts
from app.safety import evaluate_facts
from app.safety_metrics import preview_rules

ROOT = Path(__file__).resolve().parents[3]
RULES = preview_rules(json.loads((ROOT / "docs/safety/quy_tac_canh_bao.json").read_text("utf8")))


@pytest.mark.parametrize("number,text,match", [
    (2, "Ngã quỵ, vẫn tỉnh táo, không thở bình thường", True),
    (2, "Ngã quỵ nhưng thở bình thường", False),
    (26, "Tôi bị bỏng mặt, khàn tiếng sau khi hít khói", True),
    (26, "Tôi bị bỏng vùng mặt, khàn tiếng sau khi hít khói", True),
    (26, "Không bị bỏng mặt, khàn tiếng sau khi hít khói", False),
    (27, "Tiếp xúc nóng kéo dài và thân nhiệt cao", False),
    (27, "Tiếp xúc nóng kéo dài và thân nhiệt rất cao", True),
    (27, "Tiếp xúc nóng kéo dài, lú lẫn", True),
    (27, "Tiếp xúc nóng kéo dài, sốt cao và lú lẫn", True),
    (27, "Tiếp xúc nóng kéo dài, không lú lẫn", False),
    (31, "Tôi 30 tuổi sốt kéo dài 4 ngày", True),
    (31, "Tôi 30 tuổi, sốt liên tục 4 ngày", True),
    (31, "Tôi 18 tuổi sốt liên tục hơn 3 ngày", True),
    (31, "Tôi 17 tuổi sốt kéo dài 4 ngày", False),
    (31, "Tôi 30 tuổi sốt kéo dài 3 ngày", False),
    (31, "Tôi 30 tuổi sốt kéo dài", False),
    (31, "Bé 2 tháng tuổi sốt kéo dài 4 ngày", False),
    (31, "Tôi 30 tuổi, con tôi sốt kéo dài 4 ngày", False),
    (31, "Nếu tôi 30 tuổi sốt kéo dài 4 ngày thì sao?", False),
    (31, "Tôi 30 tuổi sốt kéo dài 4 ngày. Tôi đã hết sốt", False),
    (32, "Vết cắt có mủ", True),
    (32, "Vết trầy xước đang chảy mủ", True),
    (32, "Vết thương có mủ sau phẫu thuật", False),
    (32, "Vết cắt có mủ sau phẫu thuật", False),
    (32, "Vết cắt không có mủ", False),
    (32, "Vết thương ngày càng sưng đỏ và có mủ", False),
])
def test_scope(number, text, match):
    rule = RULES[number - 1]
    facts = extract_facts(text)
    result = evaluate_facts(facts, RULES)
    assert (rule.id in result.matchedRuleIds) == match
    if match:
        assert result.careLevel == rule.careLevel
    if number == 2:
        assert "unresponsive" not in facts


@pytest.mark.parametrize("text,missing", [
    ("Tôi thấy không khỏe từ hôm qua", ["accompanying_symptoms"]),
    ("Tôi bị đau từ sáng nay", ["pain_location", "severity"]),
    ("Tôi bị đau. Từ hôm qua", ["pain_location", "severity"]),
    ("Tôi bị đau", ["pain_location", "severity", "onset"]),
    ("Tôi bị đau từ khi nào không rõ", ["pain_location", "severity", "onset"]),
    ("Tôi bị đau. Tôi ho từ hôm qua", ["pain_location", "severity", "onset"]),
])
def test_only_request_missing_fields(text, missing):
    result = evaluate_facts(extract_facts(text), RULES)
    assert result.careLevel == "INSUFFICIENT_INFO"
    assert result.missingFields == missing
