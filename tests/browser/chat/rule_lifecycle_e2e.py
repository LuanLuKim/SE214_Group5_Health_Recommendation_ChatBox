"""UC-16/17. Only the new synthetic rule can receive a decision in this temporary DB."""
from review_http import request, review_clients
from safety_e2e import CATALOG, EMERGENCY, pending


def run():
    with review_clients() as (db, _, user, expert):
        original = pending(db)
        assert len(original) == 38
        rules = "safety/rules"
        queue = "knowledge/reviews"
        request(user, "GET", rules, status=403)
        request(user, "GET", queue, status=403)
        items = request(expert, "GET", rules)
        assert len(items) == len(CATALOG)
        for rule in CATALOG:
            assert sum(all(item[k] == v for k, v in rule.items()) for item in items) == 1
        draft = dict(CATALOG[2], name="[TEST] UC-16", sourceName="Synthetic",
                     sourceUrl="https://example.invalid/test")
        for invalid in ({"sourceUrl": ""}, {"careLevel": "INVALID"},
                        {"conditions": {"all": [], "any": []}}):
            request(expert, "POST", rules, draft | invalid, status=400)
        created = request(expert, "POST", rules, draft, status=201)
        assert created["reviewStatus"] == "DRAFT"
        key = created["id"]
        assert key not in {str(row[0]) for row in original}
        path = f"{rules}/{key}"
        payload = {"facts": draft["conditions"]["all"]}

        def submit():
            assert request(expert, "POST", path + "/submit")["reviewStatus"] == "PENDING_REVIEW"
            assert request(expert, "POST", "safety/evaluate", payload)["status"] == "UNAVAILABLE"
            entry = request(expert, "GET", f"{queue}/{key}?subjectType=RULE")
            assert entry["item"]["id"] == key
            return entry["item"]["version"]

        first = submit()
        decision = f"{queue}/{key}/decision"
        body = dict(subjectType="RULE", decision="RETURNED", note="Synthetic revision", version=first)
        request(user, "POST", decision, body, status=403)
        request(expert, "POST", decision, body | {"note": ""}, status=400)
        returned = request(expert, "POST", decision, body)
        assert returned["reviewStatus"] == "RETURNED"
        assert returned["event"]["subjectVersion"] == first
        request(expert, "PATCH", path, draft | {"name": "[TEST] UC-16 v2"})
        current = submit()
        assert current != first
        approval = body | {"decision": "APPROVED", "note": "Synthetic control"}
        request(expert, "POST", decision, approval, status=409)
        approved = request(expert, "POST", decision, approval | {"version": current})
        assert approved["event"]["subjectVersion"] == current
        assert approved["reviewStatus"] == "APPROVED"
        result = request(expert, "POST", "safety/evaluate", payload)
        assert result["careLevel"] == EMERGENCY and result["matchedRuleIds"] == [key]
        assert pending(db) == original
        assert db.execute("SELECT count(*) FROM knowledge.review_events WHERE subject_type='RULE' "
                          "AND subject_id=%s", (key,)).fetchone() == (2,)
        print("UC-16/17 passed: draft, validation, access, return, resubmit, stale version, approval.")
        print("Only the new test ID matched. All 38 catalog entries remain pending.")


if __name__ == "__main__":
    run()
