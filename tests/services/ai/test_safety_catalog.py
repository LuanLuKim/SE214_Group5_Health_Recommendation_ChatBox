"""Synthetic UC-07 rehearsal only. Nothing here writes a review decision."""

import json
from pathlib import Path

import pytest

from app.chat import extract_facts
from app.safety import evaluate_facts
from app.safety_metrics import preview_rules

ROOT = Path(__file__).resolve().parents[3]
CASES = json.loads((ROOT / "services/ai/evaluation/uc07_cases.draft.json").read_text("utf-8"))["cases"]
DRAFTS = json.loads((ROOT / "docs/safety/quy_tac_canh_bao.json").read_text("utf-8"))


@pytest.fixture(scope="module")
def rules():
    return preview_rules(DRAFTS)


@pytest.mark.parametrize("case", CASES, ids=lambda case: case["id"])
def test_draft_corpus_rehearsal(case, rules):
    facts = set(case["facts"])
    pending = [rule.model_copy(update={"reviewStatus": "PENDING_REVIEW", "active": False})
               for rule in rules]
    assert evaluate_facts(facts, pending).status == "UNAVAILABLE"
    for observed in (facts, extract_facts(case["text"])):
        result = evaluate_facts(observed, rules)
        assert result.careLevel == case["expected"], observed
        if result.careLevel == "INSUFFICIENT_INFO":
            assert result.missingFields and not result.specialtyIds
        else:
            assert result.sources
            if result.careLevel != "GENERAL_SELF_CARE_INFO":
                assert result.specialtyIds


def test_guard_ambiguous_or_mixed_requests(rules):
    routine = {"routine_checkup_requested"}
    assert evaluate_facts(routine, rules).missingFields == ["explicit_no_acute_symptoms"]
    routine.add("explicit_no_acute_symptoms")
    assert evaluate_facts(routine | {"chest_pain"}, rules).status == "UNAVAILABLE"
    assert evaluate_facts(routine | {"severe_breathlessness"}, rules).careLevel == "EMERGENCY_NOW"
    assert evaluate_facts({"general_sleep_hygiene_question"}, rules).missingFields == ["education_only"]
    assert evaluate_facts({"general_sleep_hygiene_question", "education_only", "fever"}, rules).status == "UNAVAILABLE"


@pytest.mark.parametrize("text", [
    "Tôi không uống quá liều thuốc",
    "Năm ngoái tôi ngã quỵ sau điện giật",
    "Tôi không muốn khám định kỳ",
    "Vết thương có mủ là gì?",
    "Chỉ hỏi kiến thức về vệ sinh tay, tôi đang bị đau ngực",
])
def test_new_rules_do_not_infer_a_direction_from_negation_history_or_conflicting_signs(text, rules):
    assert evaluate_facts(extract_facts(text), rules).status == "UNAVAILABLE"


def test_preview_cannot_be_recorded_as_acceptance(monkeypatch, capsys):
    from app.safety_metrics import main

    monkeypatch.setattr("sys.argv", [
        "metrics", "--cases", str(ROOT / "services/ai/evaluation/uc07_cases.draft.json"),
        "--preview-drafts", str(ROOT / "docs/safety/quy_tac_canh_bao.json"),
    ])
    assert main() == 1
    report = json.loads(capsys.readouterr().out)
    assert report["preview"] and not report["acceptanceReady"]
