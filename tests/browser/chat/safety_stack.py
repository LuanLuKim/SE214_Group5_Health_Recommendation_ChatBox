"""Disposable loopback stack for the synthetic UC-06/07 browser tests."""
import os
import secrets
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from contextlib import ExitStack, contextmanager
from pathlib import Path

import psycopg
import uvicorn

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "tests/results/chat-safety"
HOST = "127.0.0.1"
sys.path.insert(0, str(ROOT / "services/ai"))


def port():
    with socket.socket() as sock:
        sock.bind((HOST, 0))
        return sock.getsockname()[1]


def wait_for(url, process=None):
    for _ in range(160):
        if process and process.poll() is not None:
            break
        try:
            with urllib.request.urlopen(url, timeout=1) as response:
                if response.status == 200:
                    return
        except OSError:
            time.sleep(0.5)
    raise RuntimeError(f"Could not start {url}. Check logs in {OUT}")


@contextmanager
def database():
    # Never accept a connection string. Only this newly initialized cluster receives fixtures.
    pg = Path(os.environ["PG_BIN"])
    with tempfile.TemporaryDirectory(prefix="se214-chat-") as tmp:
        if os.name == "nt":
            # initdb drops the Windows Administrators group. Grant access to the user SID.
            import getpass
            subprocess.run(["icacls", tmp, "/grant", getpass.getuser() + ":(OI)(CI)F"],
                           check=True, stdout=subprocess.DEVNULL)
        data = Path(tmp) / "pg"
        password = secrets.token_hex(24)
        pwfile = Path(tmp) / "pw"
        pwfile.write_text(password, encoding="ascii")
        db_port = port()
        subprocess.run([pg / "initdb", "-D", data, "-U", "postgres", "-A", "scram-sha-256",
                        f"--pwfile={pwfile}", "--locale=C", "-E", "UTF8"], check=True,
                       stdout=subprocess.DEVNULL)
        pwfile.unlink()
        ctl = [pg / "pg_ctl", "-D", data, "-w"]
        subprocess.run([*ctl, "-l", Path(tmp) / "pg.log", "-o", f"-h {HOST} -p {db_port}", "start"],
                       check=True)
        try:
            with psycopg.connect(host=HOST, port=db_port, dbname="postgres", user="postgres",
                                 password=password, autocommit=True) as db:
                yield db, dict(DATABASE_URL=f"jdbc:postgresql://{HOST}:{db_port}/postgres",
                               DATABASE_USER="postgres", DATABASE_PASSWORD=password)
        finally:
            subprocess.run([*ctl, "stop", "-m", "fast"], check=True)


@contextmanager
def service(name, command, url, env):
    with (OUT / f"{name}.log").open("wb") as log:
        child = subprocess.Popen(command, env=env, cwd=ROOT, stdout=log, stderr=subprocess.STDOUT)
        try:
            wait_for(url, child)
            yield
        finally:
            child.terminate()
            child.wait(timeout=20)


@contextmanager
def ai_service(key, ai_port, calls, stub):
    from app.config import Settings
    from app.main import create_app
    from fastapi.responses import Response

    app = create_app(Settings(service_key=key, llm_enabled=stub, llm_model="synthetic",
                              llm_base_url=f"http://{HOST}:{ai_port}/test"))

    if stub:
        @app.post("/test/chat/completions")
        def completion():
            return Response('data: {"choices":[{"delta":{"content":"[TEST] Tin nhắn tổng hợp."}}]}\n\n'
                            'data: [DONE]\n\n', media_type="text/event-stream")

    @app.middleware("http")
    async def observe(request, call_next):
        if not request.url.path.startswith("/v1/"):
            return await call_next(request)
        body = await request.json()
        response = await call_next(request)
        # Retain only the IDs needed to compare Java, Python and SSE.
        calls.append((request.url.path, response.status_code, set(body.get("facts", [])),
                      {rule["id"] for rule in body.get("rules", [])}))
        return response

    server = uvicorn.Server(uvicorn.Config(app, host=HOST, port=ai_port, log_level="warning"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    try:
        wait_for(f"http://{HOST}:{ai_port}/healthz")
        yield
    finally:
        server.should_exit = True
        thread.join(timeout=10)


@contextmanager
def stack(stub=False):
    OUT.mkdir(parents=True, exist_ok=True)
    jar, = (ROOT / "backend/target").glob("health-assistant-backend-*.jar")
    key = secrets.token_hex(32)
    password = "Test!" + secrets.token_hex(16) + "1"
    ai_port, java_port, web_port = port(), port(), port()
    web = f"http://{HOST}:{web_port}"
    api = f"http://{HOST}:{java_port}"
    calls = []
    with ExitStack() as scope:
        db, settings = scope.enter_context(database())
        scope.enter_context(ai_service(key, ai_port, calls, stub))
        env = dict(os.environ, **settings, PORT=str(java_port), DATA_MODE="postgres",
                   DATABASE_DIR=str(ROOT / "database"), WEB_ORIGIN=web, DEMO_ACCOUNTS_ENABLED="true",
                   DEMO_USER_EMAIL="user@e2e.test", DEMO_EXPERT_EMAIL="expert@e2e.test",
                   DEMO_USER_PASSWORD=password, DEMO_EXPERT_PASSWORD=password,
                   AUTH_TOKEN_SECRET=secrets.token_hex(32), EMAIL_OTP_HASH_SECRET=secrets.token_hex(32),
                   AI_SERVICE_KEY=key, AI_SERVICE_URL=f"http://{HOST}:{ai_port}",
                   SEED_SYNTHETIC="false", KNOWLEDGE_INGEST_ENABLED="false",
                   ADMIN_BOOTSTRAP_ENABLED="false", SAFETY_FACTS_PATH=str(ROOT / "config/safety_facts.json"))
        scope.enter_context(service("spring", ["java", "-jar", jar, "--server.address=" + HOST,
                                               "--app.rate-limit-per-minute=1000"], api + "/healthz", env))
        preview = """
            import {preview} from 'vite';
            await preview({configFile:false, root:'apps/web', preview:{
              host:'127.0.0.1', port:Number(process.env.WEB_PORT), strictPort:true,
              proxy:{'/api':process.env.TEST_API}
            }});
        """
        scope.enter_context(service("web", ["node", "--input-type=module", "-e", preview], web,
                                    dict(os.environ, WEB_PORT=str(web_port), TEST_API=api)))
        yield db, web, password, calls
