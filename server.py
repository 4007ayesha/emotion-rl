

import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from environment import EmotionRLEnvironment
from soul_archive import SoulArchive
app = FastAPI(title="Emotion RL Environment API", version="1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# One environment instance per server (stateful)
env = EmotionRLEnvironment(use_llm_emotion=True)


class ResetRequest(BaseModel):
    task_id: str = "medium"  # "easy" | "medium" | "hard"


class StepRequest(BaseModel):
    customer_message: str  # The customer's words typed in the browser by Person 2's user


@app.get("/health")
def health():
    return {"status": "ok", "openai_key_set": bool(os.getenv("OPENAI_API_KEY"))}


@app.post("/reset")
def reset(req: ResetRequest):
    """Start a new episode. Returns initial observation."""
    if req.task_id not in ("easy", "medium", "hard"):
        raise HTTPException(400, "task_id must be easy, medium, or hard")
    obs = env.reset(task_id=req.task_id)
    return {"observation": obs, "done": False}


@app.post("/step")
def step(req: StepRequest):
    """
    Receive the customer's message from the frontend.
    The environment generates the AI response internally via OpenAI.
    Returns: { observation, reward, done, info { ai_response, reward_reason, ... } }
    """
    if env.done:
        raise HTTPException(400, "Episode done. Call /reset first.")
    if not env.current_state:
        raise HTTPException(400, "No active episode. Call /reset first.")
    result = env.step(req.customer_message)
    return result


@app.get("/state")
def state():
    """Get the current environment state without taking an action."""
    return env.state()


@app.get("/archive/sessions")
def list_sessions():
    """List all past sessions from the soul archive."""
    return {"sessions": SoulArchive.list_sessions()}


@app.get("/archive/{session_id}")
def get_session(session_id: str):
    """Get full archive data for a specific session."""
    try:
        archive = SoulArchive.load(session_id)
        return archive.to_dict()
    except FileNotFoundError:
        raise HTTPException(404, f"Session {session_id} not found")