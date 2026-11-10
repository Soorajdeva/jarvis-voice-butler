import os
import pytest

from browser import find_chrome_executable
from tools import duckduckgo_search_url, google_search_url


def test_google_search_url_encodes_query() -> None:
    assert (
        google_search_url("  current weather in New York  ")
        == "https://www.google.com/search?q=current+weather+in+New+York"
    )


def test_duckduckgo_search_url_alias_points_to_google() -> None:
    assert (
        duckduckgo_search_url("python 3 documentation")
        == "https://www.google.com/search?q=python+3+documentation"
    )


def test_google_search_url_rejects_empty_query() -> None:
    with pytest.raises(ValueError, match="query cannot be empty"):
        google_search_url("  ")


def test_find_chrome_executable_discovers_chrome() -> None:
    path = find_chrome_executable()
    assert path is not None
    assert os.path.isfile(path)
    assert "chrome" in os.path.basename(path).lower()


def test_find_chrome_executable_respects_custom_env(monkeypatch: pytest.MonkeyPatch, tmp_path) -> None:
    custom_fake_chrome = tmp_path / "chrome.exe"
    custom_fake_chrome.write_text("fake binary")

    monkeypatch.setenv("JARVIS_CHROME_PATH", str(custom_fake_chrome))
    assert find_chrome_executable() == str(custom_fake_chrome)
