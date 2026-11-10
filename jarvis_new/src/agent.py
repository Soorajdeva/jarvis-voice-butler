import asyncio
import base64
import json
import logging
import time

from dotenv import load_dotenv
from google.genai import types as genai_types
from livekit.agents import (
    Agent,
    AgentServer,
    AgentSession,
    JobContext,
    TurnHandlingOptions,
    cli,
    llm,
    room_io,
)
from livekit.agents.beta.tools import EndCallTool
from livekit.plugins import ai_coustics, google

from browser import BrowserManager
from memory import get_memory_service
from memory_tools import MemoryTools
from prompts import AGENT_INSTRUCTIONS
from reminder_tools import ReminderTools
from reminders import get_reminder_service
from task_tools import TaskTools
from tasks import get_task_service
from tools import BrowserTools

load_dotenv(".env.local")


class Assistant(Agent):
    def __init__(
        self,
        browser: BrowserManager | None = None,
        reminder_tools: ReminderTools | None = None,
        task_tools: TaskTools | None = None,
        memory_tools: MemoryTools | None = None,
        *,
        llm: object | None = None,
    ) -> None:
        self.browser = browser or BrowserManager(headless=True)
        self.browser_tools = BrowserTools(self.browser)
        self.reminder_tools = reminder_tools or ReminderTools()
        self.task_tools = task_tools or TaskTools()
        self.memory_tools = memory_tools or MemoryTools()
        self._end_call_tool = EndCallTool(
            extra_description=(
                "Only end the call after the user clearly says they are finished, "
                "says goodbye, or directly asks to end the call."
            ),
            end_instructions=(
                "Give Jarvis's brief, polite British-English farewell, then end the call."
            ),
        )
        super().__init__(
            # A Large Language Model (LLM) is your agent's brain, processing user input and generating a response
            # See all available models at https://docs.livekit.io/agents/models/llm/
            # llm=inference.LLM(model="google/gemma-4-31b-it"),
            llm=llm
            or google.beta.realtime.RealtimeModel(
                model="gemini-3.1-flash-live-preview",
                voice="Enceladus",
                language="en-GB",
                tool_response_scheduling=genai_types.FunctionResponseScheduling.WHEN_IDLE,
            ),
            instructions=AGENT_INSTRUCTIONS,
            tools=[
                *self.browser_tools.tools,
                *self._end_call_tool.tools,
                *self.reminder_tools.tools,
                *self.task_tools.tools,
                *self.memory_tools.tools,
            ],
        )


server = AgentServer()


@server.rtc_session(agent_name="my-agent")
async def my_agent(ctx: JobContext):
    # Logging setup
    # Add any other context you want in all log entries here
    ctx.log_context_fields = {
        "room": ctx.room.name,
    }

    browser = BrowserManager(headless=False)
    ctx.add_shutdown_callback(browser.close)

    # Reminder, Task, and Memory services with LiveKit broadcast channel
    reminder_service = get_reminder_service()
    task_service = get_task_service()
    memory_service = get_memory_service()
    active_conv = memory_service.create_conversation(title=f"Session {ctx.room.name[:8]}", topic="General")

    async def broadcast_packet(topic: str, payload_str: str) -> None:
        try:
            if ctx.room and ctx.room.local_participant:
                await ctx.room.local_participant.publish_data(payload_str, topic=topic)
        except Exception as exc:
            logging.getLogger("agent").debug("Failed publishing %s packet: %s", topic, exc)

    reminder_tools = ReminderTools(
        service=reminder_service,
        publish_callback=broadcast_packet,
    )
    task_tools = TaskTools(
        service=task_service,
        publish_callback=broadcast_packet,
    )
    memory_tools = MemoryTools(
        service=memory_service,
        publish_callback=broadcast_packet,
    )

    # Broadcast live browser snapshots to the frontend HUD over LiveKit data channel
    async def publish_browser_feed(action_name: str, page) -> None:
        try:
            if not ctx.room or not ctx.room.local_participant:
                return

            jpeg_bytes = await browser.capture_viewport_jpeg(quality=60)
            if not jpeg_bytes:
                return

            base64_img = base64.b64encode(jpeg_bytes).decode("ascii")
            title = ""
            try:
                title = await page.title()
            except Exception:
                pass

            payload = json.dumps({
                "type": "browser_snapshot",
                "action": action_name,
                "url": page.url,
                "title": title,
                "image": f"data:image/jpeg;base64,{base64_img}",
                "timestamp": int(time.time() * 1000),
            })
            await ctx.room.local_participant.publish_data(payload, topic="jarvis.browser.feed")
        except Exception as exc:
            logging.getLogger("agent").debug("Failed publishing browser feed snapshot: %s", exc)

    browser.set_action_callback(publish_browser_feed)

    # Bridge typed commands from the frontend command bar into the voice & tool pipeline
    async def handle_text_input(session: AgentSession, ev: room_io.TextInputEvent) -> None:
        text = (ev.text or "").strip()
        if not text:
            return

        agent_logger = logging.getLogger("agent")
        agent_logger.info("Received typed command: %s", text)

        # 1. Interrupt any ongoing agent speech so Jarvis immediately prioritizes the typed command
        try:
            await session.interrupt()
        except Exception as exc:
            agent_logger.debug("Interrupt before text command failed: %s", exc)

        # 2. Record message into chat context and persistent conversation database
        try:
            user_msg = llm.ChatMessage(role="user", content=[text])
            session._conversation_item_added(user_msg)
            memory_service.add_message(active_conv["id"], role="user", content=text)
        except Exception as exc:
            agent_logger.debug("Could not record conversation item: %s", exc)

        # 3. Declare programmatic user turn and route to Gemini Live Realtime session
        async with session._claim_user_turn():
            rt_session = None
            if hasattr(session, "_activity") and session._activity is not None:
                rt_session = getattr(session._activity, "realtime_llm_session", None) or getattr(
                    session._activity, "_rt_session", None
                )

            if rt_session is not None:
                try:
                    if getattr(rt_session, "_in_user_activity", False):
                        rt_session._send_client_event(
                            genai_types.LiveClientRealtimeInput(
                                activity_end=genai_types.ActivityEnd(),
                            )
                        )
                        rt_session._in_user_activity = False

                    client_content = genai_types.LiveClientContent(
                        turns=[
                            genai_types.Content(
                                parts=[genai_types.Part(text=text)],
                                role="user",
                            )
                        ],
                        turn_complete=True,
                    )
                    rt_session._send_client_event(client_content)
                    agent_logger.info(
                        "Dispatched typed command to Gemini Live realtime session: %s", text
                    )
                    return
                except Exception as exc:
                    agent_logger.error("Failed sending content to realtime session: %s", exc)

            # Fallback for standard LLM pipelines
            try:
                session.generate_reply(user_input=text)
            except Exception as exc:
                agent_logger.error("Fallback generate_reply failed: %s", exc)

    # Gemini realtime handles the voice input and output for this session.
    session = AgentSession(
        turn_handling=TurnHandlingOptions(
            preemptive_generation={"enabled": True},
        ),
    )

    # When a scheduled reminder triggers in APScheduler, notify HUD and announce via voice
    async def on_reminder_triggered(reminder: dict) -> None:
        logging.getLogger("agent").info("Reminder triggered: %s", reminder.get("title"))
        payload = json.dumps({
            "type": "reminder_alert",
            "reminder": reminder,
            "timestamp": int(time.time() * 1000),
        })
        await broadcast_packet("jarvis.reminders", payload)
        # Allow 450ms for the client-side futuristic reminder chime to complete
        # before Jarvis speaks, avoiding voice overlap and speech interference.
        await asyncio.sleep(0.45)
        try:
            session.generate_reply(
                user_input=f"Pardon the interruption, Sir, but this is a scheduled reminder: {reminder.get('title')}."
            )
        except Exception as exc:
            logging.getLogger("agent").debug("Could not voice reminder alert: %s", exc)

    reminder_service.on_trigger_callback = on_reminder_triggered
    reminder_service.start()

    # Start the session, which initializes the voice pipeline and warms up the models
    await session.start(
        agent=Assistant(
            browser=browser,
            reminder_tools=reminder_tools,
            task_tools=task_tools,
            memory_tools=memory_tools,
        ),
        room=ctx.room,
        room_options=room_io.RoomOptions(
            text_input=room_io.TextInputOptions(text_input_cb=handle_text_input),
            video_input=True,
            audio_input=room_io.AudioInputOptions(
                noise_cancellation=ai_coustics.audio_enhancement(
                    model=ai_coustics.EnhancerModel.QUAIL_VF_S
                ),
            ),
        ),
    )

    # Join the room and connect to the user
    await ctx.connect()


if __name__ == "__main__":
    cli.run_app(server)
