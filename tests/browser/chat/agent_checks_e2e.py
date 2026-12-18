"""Replay synthetic #58 snapshots through UC-17 on the disposable cluster only."""

import json

from review_http import request, review_clients
from safety_stack import ROOT


def run():
    fixture = ROOT / "docs/reviews/scrum52/agent-samples-2026-12-18.json"
    samples = json.loads(fixture.read_text(encoding="utf-8"))
    path = "knowledge/agent-checks"
    with review_clients() as (db, _, user, expert):
        request(user, "GET", path, status=403)
        ids = set()
        # These verdicts test the API contract. They never go to the demo queue.
        for failed, case in [(True, samples["beforeDiagnosisFix"])] + [
            (False, row) for row in samples["after"]
        ]:
            item = {key: case[key] for key in ("question", "answer", "references")}
            item.update(
                verdict="FAIL" if failed else "PASS",
                errorCategory="RESPONSE" if failed else None,
                note="[TEST] Synthetic contract replay. " + case["status"],
            )
            request(user, "POST", path, item, status=403)
            saved = request(expert, "POST", path, item, status=201)
            key = saved["id"]
            assert key not in ids and saved["reviewerId"] and saved["reviewedAt"]
            ids.add(key)
            detail = request(expert, "GET", f"{path}/{key}")
            assert detail == saved and all(detail[k] == v for k, v in item.items())
            request(user, "GET", f"{path}/{key}", status=403)
        assert len(ids) == 8
        assert db.execute("SELECT count(*) FROM knowledge.review_events").fetchone() == (0,)
        print(f"{len(ids)} synthetic checks round-tripped, no content decisions")


if __name__ == "__main__":
    run()
