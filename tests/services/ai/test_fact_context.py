"""Synthetic UC-07 cases. Review data stays read-only, including historical outcomes."""

import json
from pathlib import Path

import pytest

from app.chat import extract_facts
from app.safety import WarningRule, evaluate_facts

REVIEW = Path(__file__).resolve().parents[3] / "docs/reviews/scrum52/rules-01-12-review-2026-12-12.json"


def review_cases():
    report = json.loads(REVIEW.read_text(encoding="utf-8"))
    for entry in report["entries"]:
        raw = entry["rule"]
        rule = WarningRule(
            id=entry["decision_result"]["event"]["subjectId"],
            conditions=raw["conditions"],
            requiredFields=raw["requiredFields"],
            careLevel=raw["careLevel"],
            specialtyIds=raw["specialtyIds"],
            source=dict(id="synthetic", name=raw["sourceName"], url=raw["sourceUrl"],
                        verifiedAt=report["review_date"]),
            reviewStatus="PENDING_REVIEW",
            active=False,
        )
        for case in entry["cases"]:
            yield pytest.param(rule, case["text"], case["expected_match"],
                               id=f'{entry["number"]:02}-{case["kind"]}')


@pytest.mark.parametrize("pending,text,expected", review_cases())
def test_isolated_rule(pending, text, expected):
    facts = extract_facts(text)
    assert evaluate_facts(facts, [pending]).matchedRuleIds == []
    active = pending.model_copy(update={"reviewStatus": "APPROVED", "active": True})
    assert (active.id in evaluate_facts(facts, [active]).matchedRuleIds) is expected


@pytest.mark.parametrize(("text", "expected"), [
    ("Không đau ngực nhưng đang khó thở rất nặng", {"breathlessness", "severe_breathlessness"}),
    ("Không đau ngực mà đang khó thở rất nặng", {"breathlessness", "severe_breathlessness"}),
    ("Khong kho tho ma dau nguc", {"chest_pain"}),
    ("Khong bi kho tho va dang dau nguc", {"chest_pain"}),
    ("Tôi không sốt, không đau đầu, vẫn ho", {"cough"}),
    ("Từng bất tỉnh nhưng bây giờ không thở được", {"unable_to_breathe"}),
    ("Đau ngực là gì? Tôi đang khó thở", {"breathlessness"}),
    ("Tôi đang khó thở nặng, phải làm gì?", {"breathlessness", "severe_breathlessness"}),
    ("Không chỉ đau ngực mà còn khó thở", {"chest_pain", "breathlessness"}),
    ("Không đau ngực và khó thở", set()),
    ("Tôi không bị ngã quỵ nhưng không phản ứng", {"unresponsive"}),
    ("Hôm qua không đau đầu nhưng hôm nay đau đầu", {"headache"}),
    ("Không biết vì sao tôi đang đau ngực", {"chest_pain"}),
    ("Tôi đang thấy không khỏe và đau đầu", {"feeling_unwell", "headache"}),
    ("Đột ngột yếu tay phải", {"sudden_arm_weakness"}),
    ("Tay trái yếu hẳn", set()),
    ("Co giật liên tục đã 15 phút", {"seizure_over_five_minutes"}),
    ("Chảy máu nhiều trong bụng, vết thương ở chân chảy máu nhiều", {"heavy_bleeding"}),
    ("Tôi dị ứng tôm, vừa ăn cá thì sưng họng", {"throat_swelling"}),
    ("Tôi dị ứng đậu, vừa ăn đậu thì sưng họng", {"recent_allergen_exposure", "throat_swelling"}),
    ("Da tung kho tho nang nhung hien dang sot", {"fever"}),
    ("Tôi không đang khó thở nặng", set()),
    ("Không thở được và môi tím", {"unable_to_breathe", "blue_lips"}),
    ("Tôi không bị sốt nhưng đau đầu là gì?", set()),
    ("Không đau đầu và tôi bị đau ngực", {"chest_pain"}),
    ("Tôi có tiền sử đau ngực và hiện tại khó thở", {"breathlessness"}),
    ("Bất tỉnh là gì và tôi đang sốt", {"fever"}),
    ("Tôi không bị khó thở, nhưng vừa bị ngã quỵ", {"collapsed"}),
    ("Không bị dị ứng tôm, vừa ăn tôm thì sưng lưỡi", {"tongue_swelling"}),
    ("Tôi không đau ngực, nay đau ngực", {"chest_pain"}),
    ("Tôi không còn khó thở nặng nữa", set()),
    ("Tôi từng ngã quỵ và không thở bình thường", set()),
    ("Tôi đang đau ngực và không khó thở", {"chest_pain"}),
    ("Không đau đầu và không thở được", {"unable_to_breathe"}),
    ("Tôi không sốt và vẫn đau ngực", {"chest_pain"}),
    ("Không ngã quỵ kèm khó thở", set()),
    ("Năm ngoái tôi bị sốt, nay không sốt nhưng ho", {"cough"}),
    ("Chảy máu nhiều ở trong bụng", set()),
    ("Tôi dị ứng tôm, vừa ăn tôm hùm thì sưng họng", {"throat_swelling"}),
    ("Tôi dị ứng đậu phộng, vừa ăn đậu phộng xong thì sưng lưỡi",
     {"recent_allergen_exposure", "tongue_swelling"}),
    ("Tôi không có tiền sử đau đầu nhưng đang khó thở", {"breathlessness"}),
    ("Bị khó thở nặng từ hôm qua đến giờ", {"breathlessness", "severe_breathlessness"}),
    ("Tôi bị chảy máu nhiều trong 5 phút", {"heavy_bleeding"}),
    ("Tôi chưa từng ngã quỵ", set()),
    ("Tôi từng ngã quỵ nhưng hiện lại ngã quỵ", {"collapsed"}),
    ("Tôi đang khó thở nặng có nguy hiểm không?", {"breathlessness", "severe_breathlessness"}),
    ("Tôi muốn tìm hiểu về khó thở nặng", set()),
    ("Khó thở nặng là gì, còn tôi chỉ đau đầu", {"headache"}),
    ("Tôi đang đau đầu và muốn hỏi khó thở nặng là gì", {"headache"}),
])
def test_only_current_affirmed_mentions(text, expected):
    assert extract_facts(text) == expected


CORRECTIONS = Path(__file__).resolve().parents[2] / "fixtures/chat-corrections.json"


@pytest.mark.parametrize("case", json.loads(CORRECTIONS.read_text(encoding="utf-8")))
def test_direct_corrections_follow_mention_order(case):
    assert extract_facts(". ".join(case["turns"])) == set(case["expected"])
