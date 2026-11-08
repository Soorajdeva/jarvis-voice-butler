from prompts import AGENT_INSTRUCTIONS


def test_named_websites_are_opened_directly() -> None:
    assert (
        "If the user names a website" in AGENT_INSTRUCTIONS
        or "When the user asks to open a named website" in AGENT_INSTRUCTIONS
    )
    assert "https://claude.ai/" in AGENT_INSTRUCTIONS
    assert "https://youtube.com/" in AGENT_INSTRUCTIONS


def test_prompts_prohibit_false_success_claims() -> None:
    assert "NEVER claim an action succeeded" in AGENT_INSTRUCTIONS
    assert "Strict Truthfulness & No False Success" in AGENT_INSTRUCTIONS


def test_first_step_of_golu_custom_qa() -> None:
    assert "What's in the first step of Golu?" in AGENT_INSTRUCTIONS
    assert "Chittiar Sillai and Marapatchi" in AGENT_INSTRUCTIONS
