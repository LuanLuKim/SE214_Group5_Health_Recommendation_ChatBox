import json

import pytest

from app.chat import ChatAnswerRequest, orchestrate_chat
from app.config import Settings
from app.llm import LlmError
from app.safety import SafetyDecision


class StubModel:
    def __init__(self, response):
        self.response = response

    def stream(self, _messages):
        if isinstance(self.response, Exception):
            raise self.response
        yield self.response


@pytest.mark.parametrize(("care_level", "expected"), [
    ("SEEK_CARE_SOON", "Bạn nên sắp xếp đi khám sớm."),
    ("ROUTINE_CONSULT", "Bạn nên đặt lịch khám thông thường."),
])
@pytest.mark.parametrize("response", ["Đây là nội dung minh họa.", "", LlmError("test"), ValueError("test")])
def test_server_keeps_care_direction_on_answer_and_fallback(care_level, expected, response):
    request = ChatAnswerRequest(
        session_id="synthetic",
        message="Tôi cần thêm thông tin.",
        safety_decision=SafetyDecision(
            status="EVALUATED",
            careLevel=care_level,
            matchedRuleIds=["synthetic-rule"],
            missingFields=[],
            specialtyIds=[],
            sources=[],
        ),
    )
    events = [json.loads(line.removeprefix("data: ")) for line in
              orchestrate_chat(request, Settings(), llm_client=StubModel(response))]
    assert events[0]["data"]["careLevel"] == care_level
    body = "".join(e["data"] for e in events if e["type"] == "token")
    error = next((e["data"]["message"] for e in events if e["type"] == "error"), "")
    assert (body or error).startswith(f"Định hướng chăm sóc: {expected}")
