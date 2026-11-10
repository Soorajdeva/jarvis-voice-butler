from __future__ import annotations

import logging
from urllib.parse import urlencode

from livekit.agents import RunContext, function_tool
from livekit.agents.llm import ToolError

from browser import BrowserError, BrowserManager

logger = logging.getLogger("tools")


def google_search_url(query: str) -> str:
    """Generate a Google Search URL for the given query."""
    query = query.strip()
    if not query:
        raise ValueError("The search query cannot be empty.")
    return f"https://www.google.com/search?{urlencode({'q': query})}"


# Maintain alias for backwards compatibility
duckduckgo_search_url = google_search_url


class BrowserTools:
    def __init__(self, browser: BrowserManager) -> None:
        self.browser = browser
        self._confirmed_target: str | None = None

    @property
    def tools(self) -> list:
        return [
            self.open_url,
            self.search_the_web,
            self.read_page,
            self.inspect_page,
            self.go_back,
            self.take_screenshot,
            self.click,
            self.confirm_browser_action,
            self.type_text,
            self.scroll,
            self.press_key,
            self.clear_browser_session,
        ]

    @function_tool()
    async def search_the_web(
        self,
        context: RunContext,
        query: str,
    ) -> dict[str, str | bool | int | None]:
        """Open Google Search results in Google Chrome.

        Use this only when the user needs a general internet search and did not name a
        website, service, or domain. If the user names a destination, open its official
        URL directly with open_url instead. Read or inspect the resulting page before
        answering the user.

        Args:
            query: A concise Google search query containing all relevant context.
        """
        try:
            return await self.browser.open_url(google_search_url(query))
        except (BrowserError, ValueError) as exc:
            raise ToolError(str(exc)) from exc

    @function_tool()
    async def open_url(
        self, context: RunContext, url: str
    ) -> dict[str, str | bool | int | None]:
        """Open a public webpage directly in Google Chrome.

        Prefer this over Google Search whenever the user names a website, service, domain,
        or specific destination. Use the destination's official URL.

        Args:
            url: A complete http or https URL to open.
        """
        # Normalize URLs that omit the protocol (e.g. "claude.ai" -> "https://claude.ai/")
        normalized_url = url.strip()
        if normalized_url and not normalized_url.startswith(("http://", "https://")):
            normalized_url = f"https://{normalized_url}"

        try:
            res = await self.browser.open_url(normalized_url)
            focus_status = "success" if res.get("focused") else "failure"
            hwnd_info = f"{res.get('hwnd') or 'None'} / {getattr(self.browser, '_last_window_title', '')}"
            logger.info(
                "\n==================== BROWSER TOOL CALL ====================\n"
                "TOOL: open_url\n"
                "INPUT: %s\n"
                "RESULT: success\n"
                "URL: %s\n"
                "TITLE: %s\n"
                "FOCUS: %s\n"
                "WINDOW: HWND %s\n"
                "===========================================================",
                url,
                res.get("url"),
                res.get("title"),
                focus_status,
                hwnd_info,
            )
            return res
        except (BrowserError, ValueError) as exc:
            logger.warning(
                "\n==================== BROWSER TOOL CALL ====================\n"
                "TOOL: open_url\n"
                "INPUT: %s\n"
                "RESULT: failure (%s)\n"
                "===========================================================",
                url,
                exc,
            )
            raise ToolError(str(exc)) from exc

    @function_tool()
    async def read_page(self, context: RunContext) -> dict[str, str | bool]:
        """Read the visible text from the current browser page."""
        try:
            return await self.browser.read_page()
        except BrowserError as exc:
            raise ToolError(str(exc)) from exc

    @function_tool()
    async def inspect_page(self, context: RunContext) -> dict[str, object]:
        """Inspect the current page, including readable text and interactive element names.

        Use this before clicking or typing so you can choose a visible control by its
        returned name or role.
        """
        try:
            return await self.browser.inspect_page()
        except BrowserError as exc:
            raise ToolError(str(exc)) from exc

    @function_tool()
    async def go_back(self, context: RunContext) -> dict[str, str | bool | int | None]:
        """Go back to the previous page in the agent-controlled browser."""
        try:
            return await self.browser.go_back()
        except BrowserError as exc:
            raise ToolError(str(exc)) from exc

    @function_tool()
    async def take_screenshot(self, context: RunContext) -> dict[str, str | int | bool]:
        """Capture the current browser page for diagnostics."""
        try:
            return await self.browser.take_screenshot()
        except BrowserError as exc:
            raise ToolError(str(exc)) from exc

    @function_tool()
    async def click(self, context: RunContext, target: str) -> dict[str, str]:
        """Click a visible control by its accessible name.

        Args:
            target: The visible or accessible name of the control to click.
        """
        if self._requires_confirmation(target):
            if self._confirmed_target != target.casefold():
                raise ToolError(
                    f"This action may be consequential. Ask the user to confirm clicking {target!r} before retrying."
                )
            self._confirmed_target = None

        try:
            return await self.browser.click(target)
        except BrowserError as exc:
            raise ToolError(str(exc)) from exc

    @function_tool()
    async def confirm_browser_action(self, context: RunContext, target: str) -> str:
        """Authorize one previously discussed consequential browser click.

        Call this only after the user explicitly confirms the exact action.

        Args:
            target: The exact accessible name of the control the user approved.
        """
        self._confirmed_target = target.casefold()
        return f"The user confirmed clicking {target!r}."

    @function_tool()
    async def type_text(
        self,
        context: RunContext,
        target: str,
        text: str,
    ) -> dict[str, str]:
        """Fill a visible text field by its label, placeholder, or accessible name.

        Args:
            target: The label, placeholder, or accessible name of the text field.
            text: The text to enter.
        """
        try:
            res = await self.browser.type_text(target, text)
            logger.info(
                "\n==================== BROWSER TOOL CALL ====================\n"
                "TOOL: type_text\n"
                "INPUT: target=%r (characters=%d)\n"
                "RESULT: success\n"
                "URL: %s\n"
                "===========================================================",
                target,
                len(text),
                res.get("url"),
            )
            return res
        except (BrowserError, ValueError) as exc:
            logger.warning(
                "\n==================== BROWSER TOOL CALL ====================\n"
                "TOOL: type_text\n"
                "INPUT: target=%r (characters=%d)\n"
                "RESULT: failure (%s)\n"
                "===========================================================",
                target,
                len(text),
                exc,
            )
            raise ToolError(str(exc)) from exc

    @function_tool()
    async def scroll(self, context: RunContext, direction: str) -> dict[str, str]:
        """Scroll the current browser page up or down.

        Args:
            direction: Either 'up' or 'down'.
        """
        try:
            return await self.browser.scroll(direction)  # type: ignore[arg-type]
        except BrowserError as exc:
            raise ToolError(str(exc)) from exc

    @function_tool()
    async def press_key(self, context: RunContext, key: str) -> dict[str, str]:
        """Press a safe navigation key in the current browser page.

        Args:
            key: One of Enter, Escape, Tab, an arrow key, or Backspace.
        """
        try:
            return await self.browser.press_key(key)
        except BrowserError as exc:
            raise ToolError(str(exc)) from exc

    @function_tool()
    async def clear_browser_session(self, context: RunContext) -> dict[str, str]:
        """Clear all stored browser cookies, login sessions, and local credentials.

        Use this tool only when the user explicitly asks to clear cookies, log out of websites,
        or reset browser session memory.
        """
        try:
            return await self.browser.clear_session_data()
        except (BrowserError, Exception) as exc:
            logger.warning("Failed clearing browser session: %s", exc)
            raise ToolError(str(exc)) from exc

    @staticmethod
    def _requires_confirmation(target: str) -> bool:
        risky_words = {
            "buy",
            "confirm",
            "delete",
            "purchase",
            "remove",
            "send",
            "submit",
        }
        return bool(risky_words.intersection(target.casefold().split()))
