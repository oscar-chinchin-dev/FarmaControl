import os
import json
import re
import socket
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
RESULTS = ROOT / "test-results"


@pytest.fixture(scope="session", autouse=True)
def results_directory():
    RESULTS.mkdir(exist_ok=True)
    (RESULTS / "screenshots").mkdir(exist_ok=True)
    (RESULTS / "traces").mkdir(exist_ok=True)


@pytest.fixture(scope="session")
def server_url():
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    handler = partial(SimpleHTTPRequestHandler, directory=str(ROOT / "index"))
    server = ThreadingHTTPServer(("127.0.0.1", port), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield f"http://127.0.0.1:{port}"
    server.shutdown()
    thread.join()


@pytest.fixture(scope="session")
def browser():
    with sync_playwright() as pw:
        headed = os.getenv("HEADED", "0") == "1"
        browser = pw.chromium.launch(headless=not headed)
        yield browser
        browser.close()


@pytest.fixture
def page(browser, server_url, request):
    context = browser.new_context(viewport={"width": 1366, "height": 768})
    context.tracing.start(screenshots=True, snapshots=True, sources=True)
    page = context.new_page()
    page.console_errors = []
    page.on("pageerror", lambda error: page.console_errors.append(str(error)))
    page.on("requestfailed", lambda req: page.console_errors.append({"url": req.url, "failure": req.failure}))
    page.on("response", lambda response: page.console_errors.append({"url":response.url,"status":response.status}) if response.status >= 400 else None)
    page.goto(server_url, wait_until="networkidle")
    request.node.e2e_page = page
    yield page
    report = getattr(request.node, "rep_call", None)
    slug = re.sub(r"[^A-Za-z0-9_.-]", "_", request.node.name)
    logs = RESULTS / ('05-logs-' + os.getenv('QA_RUN', 'other'))
    logs.mkdir(exist_ok=True)
    (logs / (slug + '.json')).write_text(json.dumps(page.console_errors, ensure_ascii=False, indent=2), encoding='utf-8')
    if report and report.failed:
        page.screenshot(path=RESULTS / "screenshots" / f"{slug}.png", full_page=True)
        context.tracing.stop(path=RESULTS / "traces" / f"{slug}.zip")
    else:
        context.tracing.stop()
    context.close()


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    outcome = yield
    report = outcome.get_result()
    if report.when == "call":
        item.rep_call = report


def login(page, user_name):
    page.get_by_role("button", name=re.compile(user_name, re.I)).click()
    page.get_by_role("heading", name=re.compile("Hola,")).wait_for()


@pytest.fixture
def auxiliary_page(page):
    login(page, "Camila Rojas")
    return page


@pytest.fixture
def technical_page(page):
    login(page, "Andrea Muñoz")
    return page
