"""UC-08/09. Exercise history and feedback with synthetic messages in a temporary DB."""
import json

from review_http import request, review_clients
from safety_e2e import inspect_stream
from safety_stack import OUT


def run():
    with review_clients() as (_, calls, user, expert):
        sessions = "chat/sessions"
        feedback = "knowledge/feedback"
        assert request(user, "GET", sessions) == []
        request(user, "GET", feedback, status=403)
        contact = "test@example.invalid 0901234567"
        history = []
        for share in (False, True):
            calls.clear()
            text = f"[TEST] {len(history)} {contact}"
            token = request(user, "GET", "csrf")["token"]
            response = user.post("chat/messages", data={"message": text, "sessionId": None},
                                 headers={"X-XSRF-TOKEN": token, "Accept": "text/event-stream"})
            try:
                session, result = inspect_stream(response, calls, {}, stub=True)
                assert result["done"] == "COMPLETED"
            finally:
                response.dispose()
            history.insert(0, session)
            path = f"{sessions}/{session}"
            messages = request(user, "GET", path + "/messages")
            assert [m["role"] for m in messages] == ["user", "assistant"]
            assert messages[0]["content"] == text
            assert [s["id"] for s in request(user, "GET", sessions)] == history
            # Staff are rejected before any ownership or existence lookup.
            request(expert, "GET", path + "/messages", status=403)
            message = messages[1]["id"]
            data = {"reason": "OTHER", "note": "[TEST] " + contact, "shareConversation": share}
            url = f"chat/messages/{message}/feedback"
            request(expert, "POST", url, data, status=403)
            saved = request(user, "POST", url, data)
            rows = request(expert, "GET", feedback)
            item, = [r for r in rows if r["id"] == saved["id"]]
            assert not {"userId", "sessionId", "messageId"} & item.keys()
            for value in [*contact.split(), session, message]:
                assert value not in json.dumps(item)
            assert "[TEST]" in item["note"]
            if share:
                assert "[TEST] 1" in item["sharedQuestion"]
                assert "[TEST]" in item["sharedAnswer"]
            else:
                assert not item.get("sharedQuestion") and not item.get("sharedAnswer")
        assert len(set(history)) == 2
        newest = f"{sessions}/{history[0]}"
        request(user, "DELETE", newest)
        request(user, "GET", newest + "/messages", status=404)
        assert [s["id"] for s in request(user, "GET", sessions)] == history[1:]
    log = (OUT / "spring.log").read_text(encoding="utf-8", errors="replace")
    assert log and all(value not in log for value in contact.split())
    print("UC-08/09 passed: share on/off, redaction, owner isolation, history order and delete.")


if __name__ == "__main__":
    run()
