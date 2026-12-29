"""Capture the actual unpacked Store UI on Windows using synthetic test providers."""
import os, pathlib, tempfile, subprocess, json, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path.cwd()
RUNTIME=ROOT/'packaging'/'desktop'/'dist-store'/'verification'/'resources'/'neko-runtime'
OUT=ROOT/'store-listing-screenshots'
OUT.mkdir(exist_ok=True)
DEMO_REPLIES={
    "Plan a productive morning": "## A calm, productive morning\n\n- **8:00 AM:** Review your priorities and choose three important tasks.\n- **8:30 AM:** Spend 45 minutes on focused work.\n- **9:15 AM:** Take a short break and stretch.\n- **9:30 AM:** Review your progress and plan the next block.\n\nStart with one task at a time. Keep your schedule realistic and flexible.",
    "Explain continuous integration": "## Continuous integration (CI)\n\nCI automatically checks your changes whenever code is pushed to a shared repository.\n\n1. **Build** the application.\n2. **Test** it automatically.\n3. **Review** the results before merging.\n\nA simple example:\n\n```yaml\nsteps:\n  - run: npm ci\n  - run: npm test\n```\n\nThis helps teams catch problems early."
}
class Demo(BaseHTTPRequestHandler):
    def do_GET(self):
        data=json.dumps({"object":"list","data":[{"id":"demo-model","object":"model"}]}).encode()
        self.send_response(200); self.send_header("Content-Type","application/json");self.send_header("Content-Length",str(len(data)));self.end_headers();self.wfile.write(data)
    def do_POST(self):
        body=json.loads(self.rfile.read(int(self.headers.get("Content-Length",0))))
        prompt=body["messages"][-1]["content"]
        reply=DEMO_REPLIES.get(prompt,"This is a sample reply in the local Neko-AI test workspace.")
        payload=("data: "+json.dumps({"choices":[{"delta":{"content":reply}}]})+"\n\ndata: [DONE]\n\n").encode()
        self.send_response(200);self.send_header("Content-Type","text/event-stream");self.send_header("Content-Length",str(len(payload)));self.end_headers();self.wfile.write(payload)
    def log_message(self,*args): pass
demo=ThreadingHTTPServer(("127.0.0.1",0),Demo)
threading.Thread(target=demo.serve_forever,daemon=True).start()
class Guard(BaseHTTPRequestHandler):
    def do_POST(self):
        data=json.loads(self.rfile.read(int(self.headers.get("Content-Length",0))))
        assert data["model"] == "llama-guard3:1b"
        payload=json.dumps({"model":"llama-guard3:1b","done":True,"done_reason":"stop","message":{"role":"assistant","content":"safe"}}).encode()
        self.send_response(200); self.send_header("Content-Type","application/json"); self.send_header("Content-Length",str(len(payload))); self.end_headers(); self.wfile.write(payload)
    def log_message(self,*args): pass
guard=ThreadingHTTPServer(("127.0.0.1",11434),Guard)
threading.Thread(target=guard.serve_forever,daemon=True).start()

def checked(resp):
    if not resp.ok: raise RuntimeError(str(resp.status)+" "+resp.text()[:400])
    return resp.json()
with tempfile.TemporaryDirectory(prefix="neko-store-test-") as data:
    env=dict(os.environ,NEKO_DATA_DIR=data,NEKO_WEB_DIR=str(RUNTIME/'web'),NEKO_LOCAL_ONLY="true",NEKO_NO_BROWSER="true",RUST_LOG="warn")
    proc=subprocess.Popen([str(RUNTIME/'neko-ai.exe'),"--desktop"],env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        first=proc.stdout.readline()
        assert first.startswith("NEKO_DESKTOP_READY "), "Backend did not emit ready signal"
        setup=json.loads(first.split(" ",1)[1])["setup_code"]
        with sync_playwright() as p:
            browser=p.chromium.launch(headless=True,args=["--disable-dev-shm-usage"])
            ctx=browser.new_context(viewport={"width":1440,"height":900},device_scale_factor=1,color_scheme="light")
            page=ctx.new_page()
            base="http://127.0.0.1:8080"
            checked(ctx.request.post(base+"/api/auth/register",data={"username":"demo","password":"example-local-test-569","setup_code":setup}))
            pr=checked(ctx.request.post(base+"/api/providers",data={"name":"Demo provider","kind":"open_ai_compatible","base_url":f"http://127.0.0.1:{demo.server_port}/v1/","api_key":""}))
            print("provider configured",pr["name"],flush=True)
            def add_chat(title,prompt):
                c=checked(ctx.request.post(base+"/api/conversations",data={"title":title}))
                resp=ctx.request.post(base+f"/api/conversations/{c['id']}/messages",data={"content":prompt,"provider_id":pr["id"],"model":"demo-model"})
                assert resp.ok and "done" in resp.text().lower(),str(resp.status)+resp.text()[:350]
                saved=checked(ctx.request.get(base+f"/api/conversations/{c['id']}"))
                assert saved["messages"][-1]["content"]==DEMO_REPLIES[prompt],str(saved["messages"][-1])[:300]
            add_chat("Productive morning","Plan a productive morning")
            add_chat("Continuous integration","Explain continuous integration")
            page.goto(base,wait_until="domcontentloaded")
            page.get_by_text("Purr… how can I help?").wait_for(timeout=90000)
            page.wait_for_timeout(2000)
            print("UI loaded",page.title(),flush=True)
            page.screenshot(path=str(OUT/"01-general-workspace.png"),animations="disabled")
            page.locator(".conv-list").get_by_text("Productive morning",exact=True).click()
            page.get_by_text("A calm, productive morning",exact=True).wait_for(timeout=12000)
            page.get_by_role("button", name="Report AI response").wait_for(timeout=12000)
            page.wait_for_timeout(1200)
            page.screenshot(path=str(OUT/"02-general-chat.png"),animations="disabled")
            page.locator(".conv-list").get_by_text("Continuous integration",exact=True).click()
            page.get_by_text("Continuous integration (CI)",exact=True).wait_for(timeout=12000)
            page.locator(".mode-switch").click()
            page.wait_for_timeout(1600)
            page.screenshot(path=str(OUT/"03-cyber-chat.png"),animations="disabled")
            page.get_by_role("button",name="Settings",exact=True).click()
            page.get_by_text("General Chat themes",exact=True).wait_for(timeout=10000)
            assert page.get_by_role("button", name="Tools", exact=True).count() == 0
            assert page.get_by_role("button", name="Skills", exact=True).count() == 0
            page.wait_for_timeout(1200)
            page.screenshot(path=str(OUT/"04-theme-picker.png"),animations="disabled")
            print("Captured four screenshots",flush=True)
            browser.close()
    finally:
        try:
            proc.stdin.write("stop\n");proc.stdin.flush()
            proc.wait(timeout=10)
        except Exception:
            proc.terminate();proc.wait(timeout=10)
        demo.shutdown()
        guard.shutdown()
