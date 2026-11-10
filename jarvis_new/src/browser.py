from __future__ import annotations

import asyncio
import contextlib
import logging
import os
import re
import shutil
import socket
import sys
import time
import uuid
from typing import Literal
from urllib.parse import urlparse

from playwright.async_api import (
    Locator,
    Page,
    async_playwright,
)
from playwright.async_api import (
    TimeoutError as PlaywrightTimeoutError,
)

logger = logging.getLogger("browser")


class BrowserError(Exception):
    """A user-facing browser operation failure."""


_HWND_TOPMOST = -1
_HWND_NOTOPMOST = -2
_SWP_FLAGS = 0x0001 | 0x0002 | 0x0040  # SWP_NOSIZE | SWP_NOMOVE | SWP_SHOWWINDOW
_VK_MENU = 0x12
_KEYEVENTF_KEYUP = 0x0002
_SW_RESTORE = 9
_SW_SHOW = 5
_WINSTA_ALL = 0x37F
_DESKTOP_ALL = 0x1FF


def _get_free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _is_port_listening(port: int, host: str = "127.0.0.1", timeout: float = 0.5) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except (OSError, socket.timeout):
        return False


def find_chrome_executable() -> str | None:
    """Locate the Google Chrome executable on the system across common locations and registry."""
    # 1. Custom override via environment variable if set
    env_custom = os.environ.get("JARVIS_CHROME_PATH") or os.environ.get("CHROME_PATH")
    if env_custom and os.path.isfile(env_custom):
        return os.path.abspath(env_custom)

    # 2. Windows registry checks
    if sys.platform == "win32":
        with contextlib.suppress(Exception):
            import winreg

            reg_roots = (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE)
            reg_subkeys = (
                r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe",
                r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe",
            )
            for root in reg_roots:
                for subkey in reg_subkeys:
                    try:
                        with winreg.OpenKey(root, subkey) as key:
                            val, _ = winreg.QueryValueEx(key, "")
                            if val and os.path.isfile(val):
                                return os.path.abspath(val)
                    except OSError:
                        continue

        # Common Windows directory paths
        program_files = os.environ.get("ProgramFiles", r"C:\Program Files")
        program_files_x86 = os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")
        local_app_data = os.environ.get("LOCALAPPDATA", "")
        program_data = os.environ.get("ProgramData", r"C:\ProgramData")

        candidate_dirs = [
            os.path.join(program_files, "Google", "Chrome", "Application"),
            os.path.join(program_files_x86, "Google", "Chrome", "Application"),
            os.path.join(local_app_data, "Google", "Chrome", "Application"),
            os.path.join(program_data, "Google", "Chrome", "Application"),
        ]
        for cdir in candidate_dirs:
            exe = os.path.join(cdir, "chrome.exe")
            if os.path.isfile(exe):
                return os.path.abspath(exe)

    # 3. macOS common paths
    elif sys.platform == "darwin":
        mac_paths = [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            os.path.expanduser("~/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
        ]
        for p in mac_paths:
            if os.path.isfile(p):
                return p

    # 4. Linux common paths
    else:
        linux_paths = [
            "/usr/bin/google-chrome",
            "/usr/bin/google-chrome-stable",
            "/usr/bin/chromium",
            "/usr/bin/chromium-browser",
            "/snap/bin/chromium",
        ]
        for p in linux_paths:
            if os.path.isfile(p):
                return p

    # 5. PATH check
    for binary in ("chrome", "google-chrome", "google-chrome-stable", "chromium"):
        found = shutil.which(binary)
        if found and os.path.isfile(found):
            return os.path.abspath(found)

    return None


def _ensure_interactive_desktop() -> None:
    if sys.platform != "win32":
        return

    import ctypes
    from ctypes import wintypes

    try:
        user32 = ctypes.WinDLL("user32", use_last_error=True)
        user32.OpenWindowStationW.argtypes = [
            wintypes.LPCWSTR,
            wintypes.BOOL,
            wintypes.DWORD,
        ]
        user32.OpenWindowStationW.restype = wintypes.HANDLE
        user32.SetProcessWindowStation.argtypes = [wintypes.HANDLE]
        user32.SetProcessWindowStation.restype = wintypes.BOOL
        user32.OpenDesktopW.argtypes = [
            wintypes.LPCWSTR,
            wintypes.DWORD,
            wintypes.BOOL,
            wintypes.DWORD,
        ]
        user32.OpenDesktopW.restype = wintypes.HANDLE
        user32.SetThreadDesktop.argtypes = [wintypes.HANDLE]
        user32.SetThreadDesktop.restype = wintypes.BOOL

        hwinsta = user32.OpenWindowStationW("WinSta0", False, _WINSTA_ALL)
        if hwinsta:
            user32.SetProcessWindowStation(hwinsta)
        hdesk = user32.OpenDesktopW("Default", 0, False, _DESKTOP_ALL)
        if hdesk:
            user32.SetThreadDesktop(hdesk)
    except Exception as exc:
        logger.debug("Failed ensuring interactive desktop: %s", exc)


def _find_chromium_window(
    pid: int | None = None,
    marker: str | None = None,
    *,
    timeout_seconds: float = 3.0,
) -> tuple[int | None, str | None]:
    if sys.platform != "win32":
        return None, None

    import ctypes
    from ctypes import wintypes

    _ensure_interactive_desktop()

    user32 = ctypes.WinDLL("user32", use_last_error=True)
    enum_windows_proc = ctypes.WINFUNCTYPE(
        wintypes.BOOL,
        wintypes.HWND,
        wintypes.LPARAM,
    )
    user32.EnumWindows.argtypes = [enum_windows_proc, wintypes.LPARAM]
    user32.EnumWindows.restype = wintypes.BOOL
    user32.GetWindowTextLengthW.argtypes = [wintypes.HWND]
    user32.GetWindowTextLengthW.restype = ctypes.c_int
    user32.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
    user32.GetWindowTextW.restype = ctypes.c_int
    user32.IsWindowVisible.argtypes = [wintypes.HWND]
    user32.IsWindowVisible.restype = wintypes.BOOL
    user32.GetClassNameW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
    user32.GetClassNameW.restype = ctypes.c_int
    user32.GetWindowThreadProcessId.argtypes = [
        wintypes.HWND,
        ctypes.POINTER(wintypes.DWORD),
    ]
    user32.GetWindowThreadProcessId.restype = wintypes.DWORD

    def scan() -> tuple[int | None, str | None]:
        matches: list[tuple[int, str]] = []

        @enum_windows_proc
        def cb(hwnd: int, _: int) -> bool:
            if not user32.IsWindowVisible(hwnd):
                return True
            win_pid = wintypes.DWORD()
            user32.GetWindowThreadProcessId(hwnd, ctypes.byref(win_pid))

            class_buf = ctypes.create_unicode_buffer(256)
            user32.GetClassNameW(hwnd, class_buf, 256)

            length = user32.GetWindowTextLengthW(hwnd)
            buf = ctypes.create_unicode_buffer(length + 1)
            if length > 0:
                user32.GetWindowTextW(hwnd, buf, length + 1)
            title = buf.value

            if pid is not None and win_pid.value == pid:
                if class_buf.value == "Chrome_WidgetWin_1" or not matches:
                    matches.insert(0, (hwnd, title))
                else:
                    matches.append((hwnd, title))
                return False

            if marker is not None and marker in title:
                matches.insert(0, (hwnd, title))
                return False

            return True

        user32.EnumWindows(cb, 0)
        return matches[0] if matches else (None, None)

    deadline = time.monotonic() + timeout_seconds
    hwnd, title = scan()
    while hwnd is None and time.monotonic() < deadline:
        time.sleep(0.05)
        hwnd, title = scan()

    return hwnd, title


def _focus_hwnd(hwnd: int) -> tuple[bool, str]:
    if sys.platform != "win32":
        return False, ""

    import ctypes
    from ctypes import wintypes

    _ensure_interactive_desktop()

    user32 = ctypes.WinDLL("user32", use_last_error=True)
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)

    user32.IsIconic.argtypes = [wintypes.HWND]
    user32.IsIconic.restype = wintypes.BOOL
    user32.GetForegroundWindow.restype = wintypes.HWND
    user32.GetWindowThreadProcessId.argtypes = [
        wintypes.HWND,
        ctypes.POINTER(wintypes.DWORD),
    ]
    user32.GetWindowThreadProcessId.restype = wintypes.DWORD
    user32.AttachThreadInput.argtypes = [
        wintypes.DWORD,
        wintypes.DWORD,
        wintypes.BOOL,
    ]
    user32.AttachThreadInput.restype = wintypes.BOOL
    user32.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]
    user32.ShowWindow.restype = wintypes.BOOL
    user32.SetWindowPos.argtypes = [
        wintypes.HWND,
        wintypes.HWND,
        ctypes.c_int,
        ctypes.c_int,
        ctypes.c_int,
        ctypes.c_int,
        wintypes.UINT,
    ]
    user32.SetWindowPos.restype = wintypes.BOOL
    user32.BringWindowToTop.argtypes = [wintypes.HWND]
    user32.BringWindowToTop.restype = wintypes.BOOL
    user32.SetForegroundWindow.argtypes = [wintypes.HWND]
    user32.SetForegroundWindow.restype = wintypes.BOOL
    user32.SwitchToThisWindow.argtypes = [wintypes.HWND, wintypes.BOOL]
    user32.SwitchToThisWindow.restype = None
    user32.keybd_event.argtypes = [
        wintypes.BYTE,
        wintypes.BYTE,
        wintypes.DWORD,
        ctypes.c_size_t,
    ]
    user32.keybd_event.restype = None
    kernel32.GetCurrentThreadId.restype = wintypes.DWORD
    user32.GetWindowTextLengthW.argtypes = [wintypes.HWND]
    user32.GetWindowTextLengthW.restype = ctypes.c_int
    user32.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
    user32.GetWindowTextW.restype = ctypes.c_int

    length = user32.GetWindowTextLengthW(hwnd)
    buf = ctypes.create_unicode_buffer(length + 1)
    if length > 0:
        user32.GetWindowTextW(hwnd, buf, length + 1)
    win_title = buf.value

    foreground = user32.GetForegroundWindow()
    if foreground == hwnd:
        logger.debug("Window %s (%r) is already in foreground", hwnd, win_title)
        return True, win_title

    current_thread = kernel32.GetCurrentThreadId()
    target_pid = wintypes.DWORD()
    target_thread = user32.GetWindowThreadProcessId(hwnd, ctypes.byref(target_pid))
    fg_pid = wintypes.DWORD()
    fg_thread = (
        user32.GetWindowThreadProcessId(foreground, ctypes.byref(fg_pid))
        if foreground
        else 0
    )

    attached_fg = bool(
        fg_thread
        and fg_thread != current_thread
        and user32.AttachThreadInput(current_thread, fg_thread, True)
    )
    attached_target = bool(
        target_thread
        and target_thread != current_thread
        and user32.AttachThreadInput(current_thread, target_thread, True)
    )

    try:
        if user32.IsIconic(hwnd):
            user32.ShowWindow(hwnd, _SW_RESTORE)
        else:
            user32.ShowWindow(hwnd, _SW_SHOW)

        # Force window to top of Z-order via TOPMOST toggle (non-permanent)
        user32.SetWindowPos(hwnd, _HWND_TOPMOST, 0, 0, 0, 0, _SWP_FLAGS)
        user32.SetWindowPos(hwnd, _HWND_NOTOPMOST, 0, 0, 0, 0, _SWP_FLAGS)
        user32.BringWindowToTop(hwnd)

        # Bypass Windows foreground lock using Alt key event
        user32.keybd_event(_VK_MENU, 0, 0, 0)
        user32.keybd_event(_VK_MENU, 0, _KEYEVENTF_KEYUP, 0)

        set_fg_success = bool(user32.SetForegroundWindow(hwnd))
        user32.SwitchToThisWindow(hwnd, True)

        fg_after = user32.GetForegroundWindow()
        is_now_fg = fg_after == hwnd
        success = set_fg_success or is_now_fg

        logger.info(
            "Window %s (%r) focus result: set_fg=%s, is_foreground=%s, success=%s",
            hwnd,
            win_title,
            set_fg_success,
            is_now_fg,
            success,
        )
        return success, win_title
    finally:
        if attached_target:
            user32.AttachThreadInput(current_thread, target_thread, False)
        if attached_fg:
            user32.AttachThreadInput(current_thread, fg_thread, False)


def _focus_window_with_title(
    title: str,
    *,
    timeout_seconds: float = 2.0,
) -> bool:
    hwnd, _ = _find_chromium_window(
        None,
        marker=title,
        timeout_seconds=timeout_seconds,
    )
    if not hwnd:
        return False
    success, _ = _focus_hwnd(hwnd)
    return success


async def _bring_page_window_to_front(
    page: Page,
    pid: int | None = None,
) -> tuple[bool, int | None, str | None]:
    if sys.platform != "win32":
        return False, None, None

    logger.info(
        "Bringing browser page window to front (url: %s, pid: %s)",
        getattr(page, "url", ""),
        pid,
    )
    marker = f"Jarvis Browser {uuid.uuid4().hex}"
    original_title = ""
    title_changed = False
    try:
        await page.bring_to_front()

        # If PID is known, locate by PID first
        if pid:
            hwnd, _title = await asyncio.to_thread(
                _find_chromium_window, pid, None, timeout_seconds=1.5
            )
            if hwnd:
                success, final_title = await asyncio.to_thread(_focus_hwnd, hwnd)
                return success, hwnd, final_title

        # Marker-based fallback
        original_title = await page.title()
        await page.evaluate("title => { document.title = title; }", marker)
        title_changed = True
        hwnd, _title = await asyncio.to_thread(
            _find_chromium_window, None, marker, timeout_seconds=2.0
        )
        if hwnd:
            success, final_title = await asyncio.to_thread(_focus_hwnd, hwnd)
            return success, hwnd, final_title
        else:
            logger.warning("Could not locate browser window with marker %r", marker)
            return False, None, None
    except Exception as exc:
        logger.warning("Failed to bring browser window to front: %s", exc)
        return False, None, None
    finally:
        if title_changed:
            with contextlib.suppress(Exception):
                await page.evaluate(
                    "title => { document.title = title; }",
                    original_title,
                )


class BrowserManager:
    """Own one isolated, visible browser for a LiveKit room with persistent profile support."""

    def __init__(
        self,
        *,
        headless: bool = False,
        timeout_ms: int = 15_000,
        user_data_dir: str | None = None,
        persistent: bool = True,
    ) -> None:
        self._headless = headless
        self._timeout_ms = timeout_ms
        self._persistent = persistent

        if user_data_dir:
            self._user_data_dir = os.path.abspath(user_data_dir)
        else:
            env_dir = os.environ.get("JARVIS_BROWSER_PROFILE_DIR")
            if env_dir:
                self._user_data_dir = os.path.abspath(env_dir)
            else:
                base_dir = os.environ.get(
                    "LOCALAPPDATA",
                    os.path.expanduser("~/.local/share"),
                )
                self._user_data_dir = os.path.join(
                    base_dir, "jarvis_voice_butler", "browser_profile"
                )

        self._storage_state_path = os.path.join(self._user_data_dir, "storage_state.json")
        self._playwright = None
        self._browser = None
        self._context = None
        self._page: Page | None = None
        self._lock = asyncio.Lock()
        self._chromium_pid: int | None = None
        self._chromium_proc_handle: int | None = None
        self._chromium_thread_handle: int | None = None
        self._last_focus_success: bool = False
        self._last_hwnd: int | None = None
        self._last_window_title: str = ""
        self._on_action_callback = None

    @property
    def user_data_dir(self) -> str:
        return self._user_data_dir

    @property
    def persistent(self) -> bool:
        return self._persistent

    @property
    def storage_state_path(self) -> str:
        return self._storage_state_path

    async def save_storage_state(self) -> str | None:
        """Persist current cookies, session tokens, and local storage to disk."""
        if self._context is not None and self._persistent:
            try:
                os.makedirs(self._user_data_dir, exist_ok=True)
                await self._context.storage_state(path=self._storage_state_path)
                logger.debug("Browser session state saved to %s", self._storage_state_path)
                return self._storage_state_path
            except Exception as exc:
                logger.debug("Failed saving browser storage state: %s", exc)
        return None

    async def clear_session_data(self) -> dict[str, str]:
        """Clear all saved browser session data, cookies, and local tokens."""
        async with self._lock:
            cleared_cookies = False
            cleared_storage = False

            if self._context is not None:
                try:
                    await self._context.clear_cookies()
                    if hasattr(self._context, "clear_permissions"):
                        await self._context.clear_permissions()
                    cleared_cookies = True
                except Exception as exc:
                    logger.debug("Failed clearing context cookies: %s", exc)

                try:
                    for p in getattr(self._context, "pages", []):
                        if hasattr(p, "is_closed") and not p.is_closed():
                            await p.evaluate(
                                "() => { try { localStorage.clear(); sessionStorage.clear(); } catch(e){} }"
                            )
                    cleared_storage = True
                except Exception as exc:
                    logger.debug("Failed clearing web storage on pages: %s", exc)

            if os.path.exists(self._storage_state_path):
                with contextlib.suppress(Exception):
                    os.remove(self._storage_state_path)

            # If the browser is currently closed, purge residual session files on disk if present
            if self._context is None and os.path.isdir(self._user_data_dir):
                for sub_path in (
                    os.path.join(self._user_data_dir, "Default", "Network", "Cookies"),
                    os.path.join(self._user_data_dir, "Default", "Local Storage"),
                    os.path.join(self._user_data_dir, "Default", "Session Storage"),
                ):
                    if os.path.exists(sub_path):
                        with contextlib.suppress(Exception):
                            if os.path.isdir(sub_path):
                                shutil.rmtree(sub_path, ignore_errors=True)
                            else:
                                os.remove(sub_path)

            return {
                "status": "success",
                "message": "Browser session data and cookies cleared successfully.",
                "cookies_cleared": str(cleared_cookies),
                "storage_cleared": str(cleared_storage),
            }

    def set_action_callback(self, callback) -> None:
        """Register an async callback(action_name: str, page: Page) invoked after navigation/actions."""
        self._on_action_callback = callback

    async def _notify_action(self, action_name: str) -> None:
        if self._on_action_callback and self._page is not None:
            try:
                await self._on_action_callback(action_name, self._page)
            except Exception as exc:
                logger.debug("Browser action callback failed: %s", exc)

        if self._persistent:
            with contextlib.suppress(Exception):
                await self.save_storage_state()

    async def capture_viewport_jpeg(self, quality: int = 50) -> bytes | None:
        """Capture current viewport as low-latency JPEG bytes."""
        if self._page is None or (hasattr(self._page, "is_closed") and self._page.is_closed()):
            return None
        async with self._lock:
            try:
                jpeg = await self._page.screenshot(type="jpeg", quality=quality)
                # Keep payload under 45KB so base64 string remains safely within WebRTC data channel limits
                if len(jpeg) > 45000 and quality > 30:
                    jpeg = await self._page.screenshot(type="jpeg", quality=30)
                return jpeg
            except Exception as exc:
                logger.debug("capture_viewport_jpeg failed: %s", exc)
                return None

    async def focus(self) -> bool:
        """Bring the browser window to the foreground in headed mode."""
        if self._headless:
            logger.debug("focus() skipped in headless mode")
            return False

        page = await self._get_page()
        logger.info("BrowserManager.focus() called for %s", getattr(page, "url", ""))
        success, hwnd, title = await _bring_page_window_to_front(
            page, pid=self._chromium_pid
        )
        self._last_focus_success = success
        self._last_hwnd = hwnd
        self._last_window_title = title or ""
        return success

    async def start(self) -> None:
        if self._page is not None and not (
            hasattr(self._page, "is_closed") and self._page.is_closed()
        ):
            return

        logger.info(
            "BrowserManager starting: headless=%s, expected_headed=%s",
            self._headless,
            not self._headless,
        )

        try:
            self._playwright = await async_playwright().start()

            chrome_path = find_chrome_executable()
            if not chrome_path or not os.path.exists(chrome_path):
                # Fallback to Playwright's bundled browser if available (or mocked in tests)
                pw_path = getattr(getattr(self._playwright, "chromium", None), "executable_path", None)
                if pw_path and (os.path.exists(pw_path) or not os.path.isabs(pw_path)):
                    chrome_path = pw_path

            if not chrome_path or (os.path.isabs(chrome_path) and not os.path.exists(chrome_path)):
                raise BrowserError(
                    "Google Chrome could not be located on this system. "
                    "Please verify that Google Chrome is installed, or set the "
                    "JARVIS_CHROME_PATH environment variable."
                )

            launched_via_cdp = False
            reused_existing_session = False
            preferred_port = int(os.environ.get("JARVIS_CHROME_CDP_PORT", "9222"))

            # Step 1: Check if an existing Chrome instance is already running with remote debugging
            if _is_port_listening(preferred_port):
                try:
                    logger.info("Connecting to existing Chrome session on port %d...", preferred_port)
                    self._browser = await self._playwright.chromium.connect_over_cdp(
                        f"http://127.0.0.1:{preferred_port}"
                    )
                    launched_via_cdp = True
                    reused_existing_session = True
                    logger.info("Successfully connected to existing Chrome session on port %d", preferred_port)
                except Exception as exc:
                    logger.warning("Could not connect to existing Chrome on port %d: %s", preferred_port, exc)

            # Step 2: If no existing session was reused, launch Google Chrome
            if not reused_existing_session:
                # On Windows in headed mode, launch Chrome directly on WinSta0\Default
                # to guarantee the window is created on the interactive user desktop
                if sys.platform == "win32" and not self._headless:
                    try:
                        port = preferred_port if not _is_port_listening(preferred_port) else _get_free_port()
                        user_data_dir = self._user_data_dir
                        os.makedirs(user_data_dir, exist_ok=True)
                        for lock_name in ("SingletonLock", "SingletonCookie", "SingletonSocket"):
                            lock_file = os.path.join(user_data_dir, lock_name)
                            if os.path.exists(lock_file) or os.path.islink(lock_file):
                                with contextlib.suppress(Exception):
                                    os.remove(lock_file)

                        cmd = (
                            f'"{chrome_path}" '
                            f"--remote-debugging-port={port} "
                            f'--user-data-dir="{user_data_dir}" '
                            "--no-first-run "
                            "--no-default-browser-check "
                            "about:blank"
                        )

                        import ctypes
                        from ctypes import wintypes

                        _ensure_interactive_desktop()

                        class STARTUPINFOW(ctypes.Structure):
                            _fields_ = [
                                ("cb", wintypes.DWORD),
                                ("lpReserved", wintypes.LPWSTR),
                                ("lpDesktop", wintypes.LPWSTR),
                                ("lpTitle", wintypes.LPWSTR),
                                ("dwX", wintypes.DWORD),
                                ("dwY", wintypes.DWORD),
                                ("dwXSize", wintypes.DWORD),
                                ("dwYSize", wintypes.DWORD),
                                ("dwXCountChars", wintypes.DWORD),
                                ("dwYCountChars", wintypes.DWORD),
                                ("dwFillAttribute", wintypes.DWORD),
                                ("dwFlags", wintypes.DWORD),
                                ("wShowWindow", wintypes.WORD),
                                ("cbReserved2", wintypes.WORD),
                                ("lpReserved2", ctypes.c_void_p),
                                ("hStdInput", wintypes.HANDLE),
                                ("hStdOutput", wintypes.HANDLE),
                                ("hStdError", wintypes.HANDLE),
                            ]

                        class PROCESS_INFORMATION(ctypes.Structure):  # noqa: N801
                            _fields_ = [
                                ("hProcess", wintypes.HANDLE),
                                ("hThread", wintypes.HANDLE),
                                ("dwProcessId", wintypes.DWORD),
                                ("dwThreadId", wintypes.DWORD),
                            ]

                        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
                        kernel32.CreateProcessW.argtypes = [
                            wintypes.LPCWSTR,
                            wintypes.LPWSTR,
                            ctypes.c_void_p,
                            ctypes.c_void_p,
                            wintypes.BOOL,
                            wintypes.DWORD,
                            ctypes.c_void_p,
                            wintypes.LPCWSTR,
                            ctypes.POINTER(STARTUPINFOW),
                            ctypes.POINTER(PROCESS_INFORMATION),
                        ]
                        kernel32.CreateProcessW.restype = wintypes.BOOL

                        si = STARTUPINFOW()
                        si.cb = ctypes.sizeof(STARTUPINFOW)
                        si.lpDesktop = r"WinSta0\Default"
                        pi = PROCESS_INFORMATION()

                        ok = kernel32.CreateProcessW(
                            None,
                            cmd,
                            None,
                            None,
                            False,
                            0,
                            None,
                            None,
                            ctypes.byref(si),
                            ctypes.byref(pi),
                        )

                        if ok:
                            self._chromium_pid = pi.dwProcessId
                            self._chromium_proc_handle = pi.hProcess
                            self._chromium_thread_handle = pi.hThread
                            logger.info(
                                "Spawned Chrome on WinSta0\\Default: PID=%d, port=%d",
                                pi.dwProcessId,
                                port,
                            )
                            for attempt in range(15):
                                await asyncio.sleep(0.3)
                                try:
                                    self._browser = (
                                        await self._playwright.chromium.connect_over_cdp(
                                            f"http://127.0.0.1:{port}"
                                        )
                                    )
                                    launched_via_cdp = True
                                    logger.info(
                                        "Connected to Chrome via CDP on attempt %d",
                                        attempt + 1,
                                    )
                                    break
                                except Exception as cdp_err:
                                    if attempt == 14:
                                        logger.warning(
                                            "CDP connection failed after 15 attempts: %s",
                                            cdp_err,
                                        )

                            if not launched_via_cdp:
                                kernel32.TerminateProcess(pi.hProcess, 0)
                                kernel32.CloseHandle(pi.hProcess)
                                kernel32.CloseHandle(pi.hThread)
                                self._chromium_pid = None
                                self._chromium_proc_handle = None
                                self._chromium_thread_handle = None
                        else:
                            logger.warning(
                                "CreateProcessW on WinSta0\\Default failed (%s), falling back to standard launch",
                                ctypes.get_last_error(),
                            )
                    except Exception as exc:
                        logger.warning(
                            "CDP launch on WinSta0\\Default failed (%s), falling back to standard launch",
                            exc,
                        )

            if not launched_via_cdp:
                if self._persistent and hasattr(self._playwright.chromium, "launch_persistent_context"):
                    os.makedirs(self._user_data_dir, exist_ok=True)
                    for lock_name in ("SingletonLock", "SingletonCookie", "SingletonSocket"):
                        lock_file = os.path.join(self._user_data_dir, lock_name)
                        if os.path.exists(lock_file) or os.path.islink(lock_file):
                            with contextlib.suppress(Exception):
                                os.remove(lock_file)
                    self._context = await self._playwright.chromium.launch_persistent_context(
                        user_data_dir=self._user_data_dir,
                        headless=self._headless,
                        executable_path=chrome_path,
                    )
                else:
                    self._browser = await self._playwright.chromium.launch(
                        headless=self._headless,
                        executable_path=chrome_path,
                    )
                    storage_state = (
                        self._storage_state_path
                        if self._persistent and os.path.exists(self._storage_state_path)
                        else None
                    )
                    self._context = await self._browser.new_context(storage_state=storage_state)
            elif self._browser is not None:
                if self._browser.contexts:
                    self._context = self._browser.contexts[0]
                else:
                    storage_state = (
                        self._storage_state_path
                        if os.path.exists(self._storage_state_path)
                        else None
                    )
                    self._context = await self._browser.new_context(storage_state=storage_state)

            logger.info("Browser context and persistent session initialized")

            if self._context.pages:
                active_pages = [p for p in self._context.pages if not (hasattr(p, "is_closed") and p.is_closed())]
                self._page = active_pages[0] if active_pages else await self._context.new_page()
            else:
                self._page = await self._context.new_page()
            self._page.set_default_timeout(self._timeout_ms)
            logger.info("Page created")

            logger.info(
                "Browser startup complete: current page URL=%s, title=%r",
                self._page.url,
                await self._page.title(),
            )

            focus_ok = await self.focus()
            logger.info("Initial browser focus result: %s", focus_ok)

        except Exception as exc:
            logger.exception("Failed to start browser: %s", exc)
            raise BrowserError(f"Failed to launch browser: {exc}") from exc

    async def close(self) -> None:
        async with self._lock:
            with contextlib.suppress(Exception):
                await self.save_storage_state()
            if self._context is not None:
                with contextlib.suppress(Exception):
                    await self._context.close()
            if self._browser is not None:
                with contextlib.suppress(Exception):
                    await self._browser.close()
            if self._playwright is not None:
                with contextlib.suppress(Exception):
                    await self._playwright.stop()

            if self._chromium_proc_handle:
                try:
                    import ctypes

                    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
                    kernel32.TerminateProcess(self._chromium_proc_handle, 0)
                    kernel32.CloseHandle(self._chromium_proc_handle)
                    if self._chromium_thread_handle:
                        kernel32.CloseHandle(self._chromium_thread_handle)
                except Exception as exc:
                    logger.debug("Failed closing chromium process handles: %s", exc)
                self._chromium_proc_handle = None
                self._chromium_thread_handle = None
                self._chromium_pid = None

            self._page = None
            self._context = None
            self._browser = None
            self._playwright = None

    async def open_url(self, url: str) -> dict[str, str | bool | int | None]:
        self._validate_url(url)
        page = await self._get_page()

        async with self._lock:
            try:
                await page.goto(url, wait_until="domcontentloaded")
                await self.focus()
                summary = await self._page_summary(page)
            except PlaywrightTimeoutError as exc:
                raise BrowserError("The page took too long to load.") from exc
            except Exception as exc:
                raise BrowserError(f"I could not open that page: {exc}") from exc

        await self._notify_action(f"Opened {url}")
        return summary

    async def read_page(self, *, max_chars: int = 12_000) -> dict[str, str | bool]:
        page = await self._get_page()

        async with self._lock:
            try:
                text = await page.locator("body").inner_text(timeout=self._timeout_ms)
            except PlaywrightTimeoutError as exc:
                raise BrowserError(
                    "The page content was not available in time."
                ) from exc

            text = re.sub(r"\s+", " ", text).strip()
            truncated = len(text) > max_chars
            return {
                "url": page.url,
                "title": await page.title(),
                "text": text[:max_chars],
                "truncated": truncated,
            }

    async def inspect_page(self, *, max_chars: int = 8_000) -> dict[str, object]:
        """Return readable text plus a compact inventory of interactive elements."""
        page = await self._get_page()

        async with self._lock:
            try:
                text = await page.locator("body").inner_text(timeout=self._timeout_ms)
                elements = await page.locator(
                    "button, a, input, textarea, select, [role]"
                ).evaluate_all(
                    """elements => elements
                      .filter(element => {
                        const style = window.getComputedStyle(element);
                        return style.display !== 'none' && style.visibility !== 'hidden';
                      })
                      .slice(0, 80)
                      .map((element, index) => ({
                        index,
                        tag: element.tagName.toLowerCase(),
                        role: element.getAttribute('role') || '',
                        name: (element.getAttribute('aria-label') ||
                          element.getAttribute('title') ||
                          (element.labels && element.labels[0] && element.labels[0].innerText) ||
                          element.getAttribute('placeholder') ||
                          element.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 120),
                        type: element.getAttribute('type') || '',
                      }))"""
                )
            except PlaywrightTimeoutError as exc:
                raise BrowserError("The page could not be inspected in time.") from exc

            text = re.sub(r"\s+", " ", text).strip()
            return {
                "url": page.url,
                "title": await page.title(),
                "text": text[:max_chars],
                "elements": elements,
            }

    async def go_back(self) -> dict[str, str | bool | int | None]:
        page = await self._get_page()

        async with self._lock:
            try:
                await page.go_back(wait_until="domcontentloaded")
                await self.focus()
                summary = await self._page_summary(page)
            except PlaywrightTimeoutError as exc:
                raise BrowserError("The previous page took too long to load.") from exc
            except Exception as exc:
                raise BrowserError(f"I could not go back: {exc}") from exc

        await self._notify_action("Navigated back")
        return summary

    async def take_screenshot(self) -> dict[str, str | int | bool]:
        page = await self._get_page()

        async with self._lock:
            try:
                image_bytes = await page.screenshot(type="png", full_page=False)
            except Exception as exc:
                raise BrowserError(f"I could not take a screenshot: {exc}") from exc

            return {
                "url": page.url,
                "title": await page.title(),
                "bytes": len(image_bytes),
                "format": "png",
            }

    async def click(self, target: str) -> dict[str, str]:
        page = await self._get_page()

        async with self._lock:
            locator = await self._resolve_target(page, target)
            try:
                await locator.click()
            except Exception as exc:
                raise BrowserError(f"I could not click {target!r}: {exc}") from exc

            result = {"target": target, "url": page.url}

        await self._notify_action(f"Clicked {target!r}")
        return result

    async def type_text(self, target: str, text: str) -> dict[str, str]:
        page = await self._get_page()

        async with self._lock:
            locator = await self._resolve_textbox(page, target)
            try:
                await locator.fill(text)
            except Exception as exc:
                raise BrowserError(f"I could not type into {target!r}: {exc}") from exc

            result = {"target": target, "url": page.url}

        await self._notify_action(f"Typed into {target!r}")
        return result

    async def scroll(self, direction: Literal["up", "down"]) -> dict[str, str]:
        if direction not in {"up", "down"}:
            raise BrowserError("Scroll direction must be 'up' or 'down'.")

        page = await self._get_page()
        amount = -650 if direction == "up" else 650

        async with self._lock:
            await page.mouse.wheel(0, amount)
            result = {"direction": direction, "url": page.url}

        await self._notify_action(f"Scrolled {direction}")
        return result

    async def press_key(self, key: str) -> dict[str, str]:
        allowed_keys = {
            "Enter",
            "Escape",
            "Tab",
            "ArrowDown",
            "ArrowLeft",
            "ArrowRight",
            "ArrowUp",
            "Backspace",
        }
        if key not in allowed_keys:
            raise BrowserError("That keyboard key is not allowed.")

        page = await self._get_page()
        async with self._lock:
            await page.keyboard.press(key)
            result = {"key": key, "url": page.url}

        await self._notify_action(f"Pressed {key}")
        return result

    async def _get_page(self) -> Page:
        if (
            self._browser is not None
            and hasattr(self._browser, "is_connected")
            and not self._browser.is_connected()
        ):
            await self.close()
            await self.start()
        elif self._context is not None:
            if self._page is None or (hasattr(self._page, "is_closed") and self._page.is_closed()):
                for p in getattr(self._context, "pages", []):
                    if not (hasattr(p, "is_closed") and p.is_closed()):
                        self._page = p
                        return self._page
                self._page = await self._context.new_page()
                self._page.set_default_timeout(self._timeout_ms)
                return self._page
        else:
            await self.start()

        if self._page is None or (hasattr(self._page, "is_closed") and self._page.is_closed()):
            await self.close()
            await self.start()

        assert self._page is not None
        return self._page

    @staticmethod
    def _validate_url(url: str) -> None:
        parsed = urlparse(url.strip())
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise BrowserError("Only complete http or https URLs can be opened.")
        if parsed.username or parsed.password:
            raise BrowserError("URLs containing embedded credentials are not allowed.")

    async def _page_summary(self, page: Page) -> dict[str, str | bool | int | None]:
        return {
            "url": page.url,
            "title": await page.title(),
            "focused": self._last_focus_success,
            "hwnd": self._last_hwnd,
        }

    async def _resolve_target(self, page: Page, target: str) -> Locator:
        # 1. Direct CSS/ID selector support if target starts with common selector prefixes
        if any(target.startswith(p) for p in ("#", ".", "input[", "button[", "a[")):
            with contextlib.suppress(Exception):
                loc = page.locator(f"{target}:visible").first
                if await loc.count():
                    return loc
                loc = page.locator(target).first
                if await loc.count():
                    return loc

        # 2. Check roles with :visible priority over offscreen elements
        for role in ("button", "link", "tab", "menuitem", "checkbox", "radio"):
            with contextlib.suppress(Exception):
                loc = page.get_by_role(role, name=target, exact=True).and_(
                    page.locator(":visible")
                )
                if await loc.count():
                    return loc.first

            loc = page.get_by_role(role, name=target, exact=True)
            if await loc.count():
                return loc.first

            with contextlib.suppress(Exception):
                loc = page.get_by_role(role, name=target, exact=False).and_(
                    page.locator(":visible")
                )
                if await loc.count():
                    return loc.first

            loc = page.get_by_role(role, name=target, exact=False)
            if await loc.count():
                return loc.first

        # 3. Text content matching with visible priority
        with contextlib.suppress(Exception):
            loc = page.get_by_text(target, exact=True).and_(page.locator(":visible"))
            if await loc.count():
                return loc.first

        loc = page.get_by_text(target, exact=True)
        if await loc.count():
            return loc.first

        with contextlib.suppress(Exception):
            loc = page.get_by_text(target, exact=False).and_(page.locator(":visible"))
            if await loc.count():
                return loc.first

        loc = page.get_by_text(target, exact=False)
        if await loc.count():
            return loc.first

        # 4. Fallback for search buttons when target refers to submitting a search
        normalized_target = target.casefold().strip()
        if any(term in normalized_target for term in ("search", "submit", "go")):
            for sel in (
                "#nav-search-submit-button:visible",
                "input[type='submit']:visible",
                "button[type='submit']:visible",
                "button[aria-label*='search' i]:visible",
            ):
                loc = page.locator(sel)
                if await loc.count():
                    return loc.first

        raise BrowserError(f"I could not find a visible control named {target!r}.")

    async def _resolve_textbox(self, page: Page, target: str) -> Locator:
        for locator in (
            page.get_by_role("textbox", name=target, exact=True),
            page.get_by_role("textbox", name=target, exact=False),
            page.get_by_label(target, exact=True),
            page.get_by_label(target, exact=False),
            page.get_by_placeholder(target, exact=True),
            page.get_by_placeholder(target, exact=False),
        ):
            if await locator.count():
                return locator.first

        normalized_target = target.casefold()
        if any(
            word in normalized_target for word in ("search", "query", "input", "text")
        ):
            for selector in (
                "input[type='search']:visible",
                "input[aria-label*='search' i]:visible",
                "input[placeholder*='search' i]:visible",
                "textarea:visible",
                "input:visible",
            ):
                locator = page.locator(selector)
                if await locator.count():
                    return locator.first

        raise BrowserError(f"I could not find a text field named {target!r}.")
