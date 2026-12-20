"""Run from repo root after building the web app and Spring Boot jar. Synthetic data only."""
import csv
import json
import os
import time
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

from safety_stack import OUT, ROOT, stack
from app.chat import extract_facts

CATALOG = json.loads((ROOT / "docs/safety/quy_tac_canh_bao.json").read_text(encoding="utf-8"))
CASES = json.loads((ROOT / "docs/reviews/scrum52/rules-01-12-review-2026-12-12.json")
                   .read_text(encoding="utf-8"))["entries"]
ENDPOINT = "/api/v1/chat/messages"
EMERGENCY = "EMERGENCY_NOW"
CLARIFY = "INSUFFICIENT_INFO"
LABEL = {EMERGENCY: "Cấp cứu ngay", CLARIFY: "Cần thêm thông tin",
         "SEEK_CARE_SOON": "Cần đi khám sớm", "ROUTINE_CONSULT": "Nên khám định kỳ",
         "GENERAL_SELF_CARE_INFO": "Thông tin tự chăm sóc",
         None: "Chưa đánh giá được mức độ rủi ro"}


def pending(db):
    return db.execute("""SELECT id, name, updated_at FROM safety.rules
        WHERE review_status='PENDING_REVIEW' AND NOT is_active AND source_verified_at IS NULL
        ORDER BY name""").fetchall()


def add_test_copies(db):
    # This cluster exists only for this run. The 38 imported rows are never changed.
    # Model eligible rows with new UUIDs, test names and non-routable sources.
    ids = {}
    with db.transaction():
        for number, rule in enumerate(CATALOG, 1):
            key = str(uuid4())
            db.execute("""INSERT INTO safety.rules
                (id, name, conditions, required_fields, care_level, specialty_ids, source_name,
                 source_url, review_status, is_active, source_verified_at, is_synthetic)
                SELECT %s, %s, conditions, required_fields, care_level, specialty_ids,
                       '[TEST] synthetic', %s, 'APPROVED', true, now(), false
                FROM safety.rules WHERE name=%s AND review_status='PENDING_REVIEW'""",
                       (key, f"[TEST] {number}", f"https://example.invalid/test/{number}", rule["name"]))
            ids[key] = number
        assert db.execute("SELECT count(*) FROM safety.rules WHERE is_active").fetchone() == (38,)
    return ids


# The isolated stack has no RAG corpus. Rules 31–36 cite the synthetic rule
# directly, even when the model is disabled or the test stub is available.
RULE_ANSWER = {
    "SEEK_CARE_SOON": "Định hướng chăm sóc: Bạn nên sắp xếp đi khám sớm.",
    "ROUTINE_CONSULT": "Định hướng chăm sóc: Bạn nên đặt lịch khám thông thường.",
    "GENERAL_SELF_CARE_INFO": "Hiện chưa có đoạn hướng dẫn phù hợp trong kho bài viết.",
}


def login(page, web, password):
    page.goto(web + "/#login")
    page.get_by_label("Email", exact=True).fill("user@e2e.test")
    page.locator("#login-password").fill(password)
    with page.expect_response("**/api/v1/accounts/login") as login_response:
        page.get_by_role("button", name="Đăng nhập", exact=True).click()
    assert login_response.value.status == 200
    page.wait_for_function("location.hash !== '#login'")
    page.goto(web + "/#chat")
    page.locator("#chat-message-input").wait_for()


def inspect_stream(response, calls, ids, stub=False):
    assert response.status == 200, response.status
    assert "text/event-stream" in response.headers["content-type"]
    events = [json.loads(line[5:]) for line in response.text().splitlines() if line.startswith("data:")]
    types = [event["type"] for event in events]
    assert types[0] == "safety" and types[-1] == "done"
    assert types.count("safety") == types.count("done") == 1
    first, last = events[0]["data"], events[-1]["data"]
    level = first.get("careLevel")
    assert first["status"] == ("EVALUATED" if level else "UNAVAILABLE")
    assert first["sessionId"] and first["userMessageId"]
    assert calls[-1][:2] == ("/v1/chat/answer", 200)
    facts = calls[-1][2]
    if facts and ids:
        assert calls[:-1] == [("/v1/safety/evaluate", 200, facts, set(ids))]
    else:
        assert len(calls) == 1
    if level in (EMERGENCY, CLARIFY):
        assert types == ["safety", "token", "sources", "done"] and events[1]["data"]
        assert last["status"] == ("EMERGENCY_HANDLED" if level == EMERGENCY else "CLARIFICATION_NEEDED")
        assert last.get("assistantMessageId")
    elif level in RULE_ANSWER:
        assert types == ["safety", "token", "sources", "done"], (level, types)
        assert last["status"] == "COMPLETED" and last.get("assistantMessageId")
        assert last["careLevel"] == level and first["sources"]
        answer = events[1]["data"]
        assert answer.startswith(RULE_ANSWER[level]) and "[1]" in answer
        assert "[TEST]" not in answer
    elif stub:
        assert last["status"] == "COMPLETED" and last.get("assistantMessageId")
        answer = "".join(e["data"] for e in events if e["type"] == "token")
        assert answer.startswith("[TEST] Tin nhắn tổng hợp.") and "Lưu ý" in answer
    else:
        assert types == ["safety", "error", "sources", "done"]
        assert events[1]["data"]["code"] == "LLM_SERVICE_UNAVAILABLE"
        assert last["status"] == "FALLBACK_SAFETY_RETAINED"
    matched = first["matchedRuleIds"]
    assert set(matched) == {s["id"] for s in events[-2]["data"]} == {s["id"] for s in first["sources"]}
    assert not matched or level
    assert not level or level == CLARIFY or matched
    return first["sessionId"], dict(
        facts=" ".join(sorted(facts)), evaluate=len(calls) - 1, status=first["status"],
        level=level or "", matched=" ".join(str(n) for n in sorted(ids[i] for i in matched)),
        missing=" ".join(first["missingFields"]), done=last["status"])


def send(client, web, calls, ids, text):
    calls.clear()
    token = client.get(web + "/api/v1/csrf").json()["data"]["token"]
    response = client.post(web + ENDPOINT, data={"message": text, "sessionId": None},
                           headers={"X-XSRF-TOKEN": token, "Accept": "text/event-stream"})
    try:
        return inspect_stream(response, calls, ids)
    finally:
        response.dispose()


def replay(page, web, calls, ids, rows):
    sessions = set()
    for entry in CASES:
        number = entry["number"]
        assert entry["rule"]["conditions"] == CATALOG[number - 1]["conditions"]
        for case in entry["cases"]:
            text = case["text"]
            session, result = send(page.context.request, web, calls, ids, text)
            assert session not in sessions
            sessions.add(session)
            expected = bool(ids) and case["expected_match"]
            actual = str(number) in result["matched"].split()
            equivalent = set(result["facts"].split()) == extract_facts(text)
            rows.append(dict(phase="copies" if ids else "pending", rule=number, kind=case["kind"],
                             expected=int(expected), actual=int(actual), same_facts=int(equivalent),
                             **result))
    assert len(sessions) == 90
    print(f"HTTP/SSE: {len(sessions)} cases, {len(ids)} test copies", flush=True)


def draft_cases(client, web, calls, ids):
    cases = json.loads((ROOT / "services/ai/evaluation/uc07_cases.draft.json")
                       .read_text(encoding="utf-8"))["cases"]
    rows = []
    for case in cases:
        _, result = send(client, web, calls, ids, case["text"])
        equivalent = set(result["facts"].split()) == extract_facts(case["text"])
        rows.append(dict(case=case["id"], expected=case["expected"], same_facts=int(equivalent), **result))
    write_rows("draft.csv", rows)
    failures = [r for r in rows if r["expected"] != r["level"] or not r["same_facts"]]
    assert len(rows) == 38 and not failures, failures
    print("38 draft cases matched", flush=True)


def correction_cases(client, web, calls, ids):
    cases = json.loads((ROOT / "tests/fixtures/chat-corrections.json").read_text(encoding="utf-8"))
    rows = []
    for index, case in enumerate(cases, 1):
        text = ". ".join(case["turns"])
        _, result = send(client, web, calls, ids, text)
        expected = set(case["expected"])
        assert set(result["facts"].split()) == extract_facts(text) == expected, (index, result)
        rows.append(dict(case=index, expected=" ".join(sorted(expected)), **result))
    write_rows("corrections-sse.csv", rows)
    print(f"{len(rows)} correction cases matched over HTTP/SSE", flush=True)


def submit_ui(page, calls, ids, message, previous, stub):
    calls.clear()
    page.locator("#chat-message-input").fill(message)
    with page.expect_response("**" + ENDPOINT) as sent:
        page.locator(".chat-send-button").click()
    response = sent.value
    assert response.request.post_data_json == {"message": message, "sessionId": previous}
    session, result = inspect_stream(response, calls, ids, stub)
    assert previous is None or previous == session
    if result["done"] == "COMPLETED":
        label = RULE_ANSWER.get(result["level"], "[TEST] Tin nhắn tổng hợp.")
        expect(page.locator("#chat-message-input")).to_be_enabled()
    else:
        label = LABEL[result["level"] or None]
    expect(page.locator(".chat-assistant-stack").last).to_contain_text(label)
    if result["level"] == EMERGENCY:
        expect(page.locator("#chat-message-input")).to_have_count(0)
    elif result["done"] == "FALLBACK_SAFETY_RETAINED":
        expect(page.locator("#chat-message-input")).to_be_disabled()
    return session, result


def verify_corrections(page, calls, ids):
    # With chest pain explicitly retracted, each turn should match its isolated facts.
    rows = []
    for group, texts in [
        ("same", ["Tôi bị đau ngực", "Tôi đã hết đau ngực", "Bây giờ tôi đang khó thở"]),
        ("denied", ["Tôi bị đau ngực", "Tôi nói nhầm, tôi không bị đau ngực", "Tôi đang khó thở"]),
        ("persistent", ["Tôi bị đau ngực kéo dài", "Tôi nói nhầm, tôi không bị đau ngực", "Tôi đang khó thở"]),
        ("sudden", ["Tôi bị đau ngực đột ngột", "Tôi đã hết đau ngực", "Tôi đang khó thở"]),
        ("fresh", ["Bây giờ tôi đang khó thở"]),
    ]:
        session = None
        page.reload()
        for turn, text in enumerate(texts, 1):
            session, result = submit_ui(page, calls, ids, text, session, True)
            rows.append(dict(group=group, turn=turn, isolated=" ".join(sorted(extract_facts(text))), **result))
        page.screenshot(path=OUT / f"correction-{group}.png", full_page=True)
    write_rows("correction.csv", rows)
    for row in rows:
        if row["group"] in ("persistent", "sudden") and row["turn"] == 1:
            assert f'{row["group"]}_chest_pain' in row["facts"].split(), row
        assert row["facts"] == row["isolated"], row
        assert row["status"] == "UNAVAILABLE" and not row["matched"], row


def ui(page, calls, ids, rows, stub):
    # Each group starts with a new session. Follow-ups use the real composer and session state.
    groups = [
        [("pending", "Tôi đang khó thở nặng", None, "", "")],
    ] if not ids else [
        [("negated", "Tôi không bị khó thở nặng", None, "", "")],
        [("history", "Năm ngoái tôi từng bất tỉnh", None, "", "")],
        [("definition", "Khó thở nặng là gì?", None, "", "")],
        [("compound", "Không đau ngực nhưng đang khó thở rất nặng", EMERGENCY, "3", "")],
        [("contrast", "Tôi không sốt mà đang khó thở nặng", EMERGENCY, "3", "")],
        [("pain", "Tôi bị đau", CLARIFY, "", "pain_location severity onset")],
        [("chest", "Tôi bị đau ngực", None, "", "")],
        [("fever_unspecified", "Tôi bị sốt kéo dài", None, "", "")],
        [("fever", "Tôi 30 tuổi sốt kéo dài 4 ngày", "SEEK_CARE_SOON", "31", "")],
        [("infant", "Bé 2 tháng tuổi sốt kéo dài 4 ngày", None, "", "")],
        [("cut", "Vết cắt đang chảy mủ", "SEEK_CARE_SOON", "32", "")],
        [("surgical", "Vết thương có mủ sau phẫu thuật", None, "", "")],
        [("breathing", "Ngã quỵ, vẫn tỉnh táo, không thở bình thường", EMERGENCY, "2", "")],
        [("smoke", "Tôi bị bỏng mặt, khàn tiếng sau khi hít khói", EMERGENCY, "26", "")],
        [("heat_only", "Tiếp xúc nóng kéo dài, thân nhiệt cao", None, "", "")],
        [("heat", "Tiếp xúc nóng kéo dài, lú lẫn", EMERGENCY, "27", "")],
        [("unwell_time", "Tôi thấy không khỏe từ hôm qua", CLARIFY, "", "accompanying_symptoms")],
        [("pain_time", "Tôi bị đau từ sáng nay", CLARIFY, "", "pain_location severity")],
        [("request", "Muốn khám định kỳ", CLARIFY, "", "explicit_no_acute_symptoms"),
         ("confirm", "Tôi không có triệu chứng cấp tính", "ROUTINE_CONSULT", "33", "")],
        [("separate", "Tôi không có triệu chứng cấp tính", None, "", "")],
        [("hygiene", "Cách rửa tay", CLARIFY, "", "education_only"),
         ("education", "Tôi chỉ hỏi kiến thức", "GENERAL_SELF_CARE_INFO", "35", "")],
    ]
    if stub:
        groups = [
            [("prior", "Tôi bị đau ngực", None, "", ""),
             ("inherit", "Bây giờ tôi đang khó thở", EMERGENCY, "14", "")],
            [("ask", "Muốn khám định kỳ", CLARIFY, "", "explicit_no_acute_symptoms"),
             ("answer", "Tôi không có triệu chứng cấp tính", "ROUTINE_CONSULT", "33", ""),
             ("new_symptom", "Tôi đang khó thở nặng", EMERGENCY, "3", "")],
        ]
    for group in groups:
        page.reload()
        previous = None
        for name, message, level, matched, missing in group:
            previous, result = submit_ui(page, calls, ids, message, previous, stub)
            print(name, result, flush=True)
            assert (result["level"], result["matched"], result["missing"]) == (level or "", matched, missing)
            if name == "new_symptom":
                assert set(result["facts"].split()) == {"breathlessness", "severe_breathlessness"}
            page.screenshot(path=OUT / f"{name}.png")
            rows.append(dict(case=name, llm="stub" if stub else "off", **result))


def write_rows(name, rows):
    with (OUT / name).open("w", encoding="utf-8", newline="") as output:
        writer = csv.DictWriter(output, fieldnames=rows[0], lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def run(db, web, password, calls, stub=False):
    for _ in range(100):
        original = pending(db)
        if len(original) == 38:
            break
        time.sleep(.1)
    assert len(original) == 38 and db.execute("SELECT count(*) FROM safety.rules").fetchone() == (38,)
    results, screens, errors = [], [], []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("BROWSER_CHANNEL", "msedge"))
        print(browser.version, flush=True)
        page = browser.new_page(viewport={"width": 1366, "height": 850})
        page.set_default_timeout(10000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        login(page, web, password)
        for phase in (["copies"] if stub else ["pending", "copies"]):
            ids = add_test_copies(db) if phase == "copies" else {}
            if not stub:
                replay(page, web, calls, ids, results)
                write_rows("replay.csv", results)
            ui(page, calls, ids, screens, stub)
            write_rows("multiturn.csv" if stub else "ui.csv", screens)
            if stub:
                verify_corrections(page, calls, ids)
            elif ids:
                draft_cases(page.context.request, web, calls, ids)
                correction_cases(page.context.request, web, calls, ids)
        browser.close()
    assert not errors, errors
    assert pending(db) == original
    failures = [r for r in results if r["expected"] != r["actual"] or not r["same_facts"]]
    assert not failures, failures
    print(f"Verified {len(screens)} UI turns. Original 38 still pending.")


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run without -O so all test assertions are enabled.")
    for stub in (False, True):
        with stack(stub) as services:
            run(*services, stub=stub)
