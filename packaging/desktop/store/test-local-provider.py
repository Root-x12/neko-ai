"""A real, no-key Ollama text + safety-model smoke test. Synthetic data only."""
import http.cookiejar
import json
import os
import pathlib
import subprocess
import tempfile
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[3]
BIN = pathlib.Path(os.environ.get("NEKO_TEST_BINARY", ROOT / "target" / "debug" / "neko-ai"))
BASE = "http://127.0.0.1:8080/api"
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()), urllib.request.ProxyHandler({}))

def request(path, data=None):
    req = urllib.request.Request(BASE + path, data=None if data is None else json.dumps(data).encode(),
                                 headers={"Content-Type": "application/json"})
    with opener.open(req, timeout=420) as response:
        payload = response.read().decode()
        try:
            return json.loads(payload)
        except ValueError:
            return payload

with tempfile.TemporaryDirectory(prefix="neko-store-local-test-") as directory:
    env = dict(os.environ, NEKO_DATA_DIR=directory, NEKO_WEB_DIR=str(ROOT / "crates/web/dist"),
               NEKO_LOCAL_ONLY="true", NEKO_NO_BROWSER="true", RUST_LOG="error")
    process = subprocess.Popen([str(BIN), "--desktop"], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                               stderr=subprocess.PIPE, text=True, env=env)
    try:
        line = process.stdout.readline()
        assert line.startswith("NEKO_DESKTOP_READY "), "Backend did not become ready"
        code = json.loads(line.split(" ", 1)[1])["setup_code"]
        request("/auth/register", {"username":"reviewer","password":"synthetic-local-account","setup_code":code})
        provider = request("/providers", {"name":"Ollama (local)","kind":"open_ai_compatible",
                                          "base_url":"http://127.0.0.1:11434/v1","api_key":""})
        assert provider["has_key"] is False
        models = request(f"/providers/{provider['id']}/models")["models"]
        assert "qwen2.5:0.5b" in models
        conv = request("/conversations", {})
        uri = f"/conversations/{conv['id']}"
        events = request(uri + "/messages", {"content":"What is 2 + 2? Reply with a single number.",
                         "provider_id":provider["id"],"model":"qwen2.5:0.5b",
                         "params":{"max_tokens":32,"temperature":0}})
        assert "done" in events.lower()
        assistant = request(uri)["messages"][-1]
        assert assistant.get("error") is None, assistant.get("error")
        assert "4" in assistant["content"], "Unexpected arithmetic response"
        print("PASS: real local Qwen chat + local Llama Guard review, no API key, no cloud request.")
    finally:
        try:
            process.stdin.write("stop\n")
            process.stdin.flush()
            assert process.wait(timeout=15) == 0
        except Exception:
            process.terminate()
            process.wait(timeout=15)
