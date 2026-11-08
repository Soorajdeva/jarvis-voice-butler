from __future__ import annotations

import asyncio
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest
from livekit.agents.llm import ToolError

import browser as browser_module
from browser import BrowserError, BrowserManager
from tools import BrowserTools


def test_validate_url_accepts_http_urls() -> None:
    BrowserManager._validate_url("https://example.com/path")
    BrowserManager._validate_url("http://localhost:3000")


@pytest.mark.parametrize(
    "url",
    [
        "example.com",
        "file:///tmp/page.html",
        "javascript:alert(1)",
        "https://user:password@example.com",
    ],
)
def test_validate_url_rejects_unsafe_urls(url: str) -> None:
    with pytest.raises(BrowserError):
        BrowserManager._validate_url(url)


def test_consequential_controls_require_confirmation() -> None:
    assert BrowserTools._requires_confirmation("Submit order")
    assert BrowserTools._requires_confirmation("Delete account")
    assert not BrowserTools._requires_confirmation("Search")


def test_direct_navigation_is_prioritized_over_fallback_search() -> None:
    tools = BrowserTools(BrowserManager(headless=True)).tools

    assert [tool.id for tool in tools[:2]] == ["open_url", "search_the_web"]


@pytest.mark.asyncio
async def test_visible_browser_window_is_brought_to_front(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class FakePage:
        def __init__(self) -> None:
            self.titles: list[str] = []
            self.was_brought_to_front = False

        async def title(self) -> str:
            return "Original title"

        async def evaluate(self, expression: str, title: str) -> None:
            self.titles.append(title)

        async def bring_to_front(self) -> None:
            self.was_brought_to_front = True

    monkeypatch.setattr(
        browser_module,
        "_find_chromium_window",
        lambda pid, marker, timeout_seconds=3.0: (12345, marker or "Title"),
    )
    monkeypatch.setattr(
        browser_module,
        "_focus_hwnd",
        lambda hwnd: (True, "Focused Title"),
    )
    page = FakePage()

    success, hwnd, _title = await browser_module._bring_page_window_to_front(page)  # type: ignore[arg-type]

    assert page.was_brought_to_front
    assert success is True
    assert hwnd == 12345


class _TestPageHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        body = b"""
        <html>
          <head><title>Local Test Page</title></head>
          <body>
            <label for="search">Search</label>
            <input id="search" type="search" placeholder="Search the site">
            <button>Go</button>
          </body>
        </html>
        """
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, message_format: str, *args: object) -> None:
        return


@pytest.mark.asyncio
async def test_inspect_and_interact_with_local_page() -> None:
    server = ThreadingHTTPServer(("127.0.0.1", 0), _TestPageHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    manager = BrowserManager(headless=True)

    try:
        await manager.open_url(f"http://127.0.0.1:{server.server_port}")
        inspected = await manager.inspect_page()
        elements = inspected["elements"]

        assert isinstance(elements, list)
        assert any(element["name"] == "Search" for element in elements)
        assert any(element["name"] == "Go" for element in elements)

        await manager.type_text("Search", "LiveKit")
        await manager.click("Go")
    finally:
        await manager.close()
        server.shutdown()
        thread.join(timeout=2)


@pytest.mark.asyncio
async def test_focus_in_headless_mode_is_noop(monkeypatch: pytest.MonkeyPatch) -> None:
    called = False

    async def fake_bring(
        page: object, pid: int | None = None
    ) -> tuple[bool, int | None, str | None]:
        nonlocal called
        called = True
        return True, 1, "test"

    monkeypatch.setattr(browser_module, "_bring_page_window_to_front", fake_bring)
    manager = BrowserManager(headless=True)
    res = await manager.focus()
    assert not called
    assert res is False


@pytest.mark.asyncio
async def test_focus_in_headed_mode_calls_bring_to_front(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    called_pages = []

    async def fake_bring(
        page: object, pid: int | None = None
    ) -> tuple[bool, int | None, str | None]:
        called_pages.append(page)
        return True, 9999, "Headed Page"

    monkeypatch.setattr(browser_module, "_bring_page_window_to_front", fake_bring)
    manager = BrowserManager(headless=False)
    fake_page = object()
    manager._page = fake_page  # type: ignore[assignment]

    res = await manager.focus()
    assert called_pages == [fake_page]
    assert res is True
    assert manager._last_hwnd == 9999
    assert manager._last_window_title == "Headed Page"


@pytest.mark.asyncio
async def test_open_url_returns_actual_url_and_title() -> None:
    server = ThreadingHTTPServer(("127.0.0.1", 0), _TestPageHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    manager = BrowserManager(headless=True)

    try:
        res = await manager.open_url(f"http://127.0.0.1:{server.server_port}")
        assert res["url"] == f"http://127.0.0.1:{server.server_port}/"
        assert res["title"] == "Local Test Page"
    finally:
        await manager.close()
        server.shutdown()
        thread.join(timeout=2)


@pytest.mark.asyncio
async def test_browser_starts_in_headed_mode(monkeypatch: pytest.MonkeyPatch) -> None:
    manager = BrowserManager(headless=False)
    assert manager._headless is False

    launched_kwargs = {}

    class FakePlaywright:
        class FakeChromium:
            executable_path = "chrome.exe"

            async def launch_persistent_context(self, user_data_dir: str, **kwargs: object) -> object:
                launched_kwargs.update(kwargs)

                class FakeContext:
                    def __init__(self) -> None:
                        self.pages = []

                    async def new_page(self) -> object:
                        class FakePage:
                            url = "about:blank"

                            async def title(self) -> str:
                                return "Blank"

                            def set_default_timeout(self, ms: int) -> None:
                                pass

                        return FakePage()

                    async def close(self) -> None:
                        pass

                return FakeContext()

            async def launch(self, **kwargs: object) -> object:
                launched_kwargs.update(kwargs)

                class FakeBrowser:
                    def __init__(self) -> None:
                        self.contexts = []

                    async def new_context(self) -> object:
                        class FakeContext:
                            def __init__(self) -> None:
                                self.pages = []

                            async def new_page(self) -> object:
                                class FakePage:
                                    url = "about:blank"

                                    async def title(self) -> str:
                                        return "Blank"

                                    def set_default_timeout(self, ms: int) -> None:
                                        pass

                                return FakePage()

                            async def close(self) -> None:
                                pass

                        return FakeContext()

                    async def close(self) -> None:
                        pass

                return FakeBrowser()

        chromium = FakeChromium()

        async def stop(self) -> None:
            pass

    monkeypatch.setattr(
        browser_module,
        "async_playwright",
        lambda: type(
            "AP", (), {"start": lambda self: asyncio.sleep(0, result=FakePlaywright())}
        )(),
    )
    monkeypatch.setattr(
        browser_module,
        "_bring_page_window_to_front",
        lambda page, pid=None: asyncio.sleep(0, result=(True, 123, "Blank")),
    )

    # Prevent WinSta0 CDP spawn in test
    monkeypatch.setattr(browser_module.sys, "platform", "linux")

    await manager.start()
    assert launched_kwargs.get("headless") is False
    assert manager._page is not None
    await manager.close()


@pytest.mark.asyncio
async def test_browser_errors_propagate_as_tool_error() -> None:
    manager = BrowserManager(headless=True)
    tools = BrowserTools(manager)

    class FakeContext:
        pass

    with pytest.raises(ToolError):
        await tools.open_url(FakeContext(), "invalid://url_test")


def test_browser_persistence_configuration(monkeypatch: pytest.MonkeyPatch, tmp_path) -> None:
    custom_profile = str(tmp_path / "custom_profile")
    monkeypatch.setenv("JARVIS_BROWSER_PROFILE_DIR", custom_profile)

    manager = BrowserManager(headless=True)
    assert manager.user_data_dir == custom_profile
    assert manager.persistent is True
    assert manager.storage_state_path.endswith("storage_state.json")


@pytest.mark.asyncio
async def test_clear_session_data(tmp_path) -> None:
    profile_dir = str(tmp_path / "test_profile")
    manager = BrowserManager(user_data_dir=profile_dir, headless=True)

    # Simulate existing storage state file
    import os
    os.makedirs(profile_dir, exist_ok=True)
    state_file = manager.storage_state_path
    with open(state_file, "w") as f:
        f.write('{"cookies": [], "origins": []}')
    assert os.path.exists(state_file)

    class FakeContext:
        def __init__(self) -> None:
            self.cookies_cleared = False

        async def clear_cookies(self) -> None:
            self.cookies_cleared = True

    fake_context = FakeContext()
    manager._context = fake_context  # type: ignore[assignment]

    result = await manager.clear_session_data()
    assert result["status"] == "success"
    assert fake_context.cookies_cleared is True
    assert not os.path.exists(state_file)


@pytest.mark.asyncio
async def test_clear_browser_session_tool(tmp_path) -> None:
    profile_dir = str(tmp_path / "test_profile_tool")
    manager = BrowserManager(user_data_dir=profile_dir, headless=True)
    tools = BrowserTools(manager)

    class FakeContext:
        pass

    res = await tools.clear_browser_session(FakeContext())
    assert res["status"] == "success"
    assert "Browser session data and cookies cleared successfully" in res["message"]


@pytest.mark.asyncio
async def test_clear_session_data_clears_pages_storage(tmp_path) -> None:
    profile_dir = str(tmp_path / "test_profile_storage")
    manager = BrowserManager(user_data_dir=profile_dir, headless=True)

    class FakePage:
        def __init__(self) -> None:
            self.evaluated: list[str] = []

        def is_closed(self) -> bool:
            return False

        async def evaluate(self, script: str) -> None:
            self.evaluated.append(script)

    fake_page = FakePage()

    class FakeContext:
        def __init__(self) -> None:
            self.cookies_cleared = False
            self.permissions_cleared = False
            self.pages = [fake_page]

        async def clear_cookies(self) -> None:
            self.cookies_cleared = True

        async def clear_permissions(self) -> None:
            self.permissions_cleared = True

    fake_context = FakeContext()
    manager._context = fake_context  # type: ignore[assignment]

    result = await manager.clear_session_data()
    assert result["status"] == "success"
    assert fake_context.cookies_cleared is True
    assert fake_context.permissions_cleared is True
    assert fake_page.evaluated != []
    assert "localStorage.clear()" in fake_page.evaluated[0]


@pytest.mark.asyncio
async def test_capture_viewport_jpeg_recompresses_large_images() -> None:
    manager = BrowserManager(headless=True)

    class FakePage:
        def __init__(self) -> None:
            self.calls: list[dict[str, object]] = []

        def is_closed(self) -> bool:
            return False

        async def screenshot(self, **kwargs) -> bytes:
            self.calls.append(kwargs)
            # Return >45KB on first call (quality=50), then smaller on retry (quality=30)
            if kwargs.get("quality") == 50:
                return b"X" * 50000
            return b"Y" * 20000

    manager._page = FakePage()  # type: ignore[assignment]
    res = await manager.capture_viewport_jpeg(quality=50)

    assert res == b"Y" * 20000
    assert len(manager._page.calls) == 2
    assert manager._page.calls[0]["quality"] == 50
    assert manager._page.calls[1]["quality"] == 30
