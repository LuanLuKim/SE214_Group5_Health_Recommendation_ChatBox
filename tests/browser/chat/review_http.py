"""Synthetic HTTP checks shared by the disposable UC-16/17 and UC-08/09 suites."""
from contextlib import contextmanager

from playwright.sync_api import sync_playwright

from safety_stack import stack


def request(client, method, path, body=None, status=200):
    headers = {}
    if method != "GET":
        headers["X-XSRF-TOKEN"] = client.get("csrf").json()["data"]["token"]
    response = client.fetch(path, method=method, headers=headers, data=body)
    try:
        assert response.status == status, (method, path, response.status, status)
        if status < 300:
            return response.json().get("data")
    finally:
        response.dispose()


@contextmanager
def review_clients():
    if not __debug__:
        raise RuntimeError("Run without -O to enable test assertions.")
    # No external base URL or credentials. The stack creates its own empty cluster.
    with stack(stub=True) as (db, web, password, calls), sync_playwright() as pw:
        clients = []
        try:
            for role in ("user", "expert"):
                client = pw.request.new_context(base_url=web + "/api/v1/")
                clients.append(client)
                request(client, "POST", "accounts/login",
                        {"email": role + "@e2e.test", "password": password})
            yield db, calls, *clients
        finally:
            for client in clients:
                client.dispose()
