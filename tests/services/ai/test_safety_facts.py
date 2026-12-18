"""Validate the shared fact vocabulary without activating clinical rules."""

import json
import re
import unicodedata
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
CATEGORIES = {"emergency_sign", "symptom", "context", "explicit_negative"}


def load_json(path):
    return json.loads((REPO / path).read_text(encoding="utf-8"))


def fold(keyword):
    return "".join(
        char for char in unicodedata.normalize("NFD", keyword.casefold().replace("đ", "d"))
        if not unicodedata.combining(char)
    )


def test_catalog_has_unique_fact_ids_and_keyword_owners():
    entries = load_json("config/safety_facts.json")
    ids = set()
    owners = {}
    for fact in entries:
        assert set(fact) - {"qualifies"} == {"id", "label_vi", "category", "keywords", "sources"}
        fact_id = fact["id"]
        assert re.fullmatch(r"[a-z][a-z0-9_]*", fact_id)
        assert fact_id not in ids
        ids.add(fact_id)
        if "qualifies" in fact:
            base = next(entry for entry in entries if entry["id"] == fact["qualifies"])
            assert "qualifies" not in base
            assert all(any(term.startswith(prefix + " ") for prefix in base["keywords"])
                       for term in fact["keywords"])
        assert fact["category"] in CATEGORIES
        assert fact["label_vi"].strip()
        assert fact["sources"]
        keywords = fact["keywords"]
        assert len(keywords) == len(set(keywords))
        for keyword in keywords:
            assert keyword and keyword == " ".join(keyword.lower().split())
            normalized = fold(keyword)
            assert normalized in keywords, (fact_id, keyword)
            assert owners.setdefault(normalized, fact_id) == fact_id, keyword


def test_catalog_covers_uc07_fixture():
    catalog = {fact["id"]: fact for fact in load_json("config/safety_facts.json")}
    cases = load_json("services/ai/evaluation/uc07_cases.draft.json")["cases"]
    fixture_ids = {fact_id for case in cases for fact_id in case["facts"]}
    assert not fixture_ids - catalog.keys()
    assert all("uc07_cases" in catalog[fact_id]["sources"] for fact_id in fixture_ids)