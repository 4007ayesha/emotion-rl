import json
import uuid
import time
import os
from pathlib import Path

ARCHIVE_DIR = Path(os.getenv("ARCHIVE_DIR", "./soul_archive_data"))
ARCHIVE_DIR.mkdir(exist_ok=True)


class SoulArchive:
    """
    Stores the AI's 'memory' across conversations.
    Each session gets a unique ID. Each turn is stored as a snapshot.
    The archive is written to disk so it survives container restarts.
    """

    def __init__(self, session_id: str = None):
        self.session_id = session_id or str(uuid.uuid4())[:8]
        self.turns: list[dict] = []
        self.created_at = time.time()
        self.metadata = {}

    def record_turn(
        self,
        turn_number: int,
        user_message: str,
        ai_response: str,
        emotion_before: dict,
        emotion_after: dict,
        reward: float,
        task_id: str,
    ):
        """Record a single conversation turn."""
        snapshot = {
            "turn": turn_number,
            "timestamp": time.time(),
            "task_id": task_id,
            "user_message": user_message,
            "ai_response": ai_response,
            "emotion_before": emotion_before,
            "emotion_after": emotion_after,
            "reward": round(reward, 4),
            "emotion_delta": round(
                emotion_after.get("valence", 0.5) - emotion_before.get("valence", 0.5), 4
            ),
        }
        self.turns.append(snapshot)
        self._persist()
        return snapshot

    def get_emotional_trajectory(self) -> list[float]:
        """Return valence scores across all turns — for reward shaping."""
        return [t["emotion_after"]["valence"] for t in self.turns]

    def get_context_summary(self, last_n: int = 3) -> str:
        """
        Returns a brief text summary of the last N turns.
        Injected into the AI's system prompt so it 'remembers'.
        """
        if not self.turns:
            return "No prior conversation history."
        recent = self.turns[-last_n:]
        lines = [f"Session {self.session_id} — last {len(recent)} turn(s):"]
        for t in recent:
            lines.append(
                f"  Turn {t['turn']}: user was {t['emotion_before']['dominant']} → "
                f"after AI response: {t['emotion_after']['dominant']} "
                f"(reward {t['reward']:+.2f})"
            )
        return "\n".join(lines)

    def total_reward(self) -> float:
        return round(sum(t["reward"] for t in self.turns), 4)

    def _persist(self):
        path = ARCHIVE_DIR / f"session_{self.session_id}.json"
        data = {
            "session_id": self.session_id,
            "created_at": self.created_at,
            "metadata": self.metadata,
            "turns": self.turns,
        }
        path.write_text(json.dumps(data, indent=2))

    def to_dict(self) -> dict:
        return {
            "session_id": self.session_id,
            "total_turns": len(self.turns),
            "total_reward": self.total_reward(),
            "emotional_trajectory": self.get_emotional_trajectory(),
            "turns": self.turns,
        }

    @classmethod
    def load(cls, session_id: str) -> "SoulArchive":
        path = ARCHIVE_DIR / f"session_{session_id}.json"
        if not path.exists():
            raise FileNotFoundError(f"No archive for session {session_id}")
        data = json.loads(path.read_text())
        archive = cls(session_id=data["session_id"])
        archive.turns = data["turns"]
        archive.created_at = data["created_at"]
        archive.metadata = data.get("metadata", {})
        return archive

    @classmethod
    def list_sessions(cls) -> list[dict]:
        sessions = []
        for p in ARCHIVE_DIR.glob("session_*.json"):
            try:
                data = json.loads(p.read_text())
                sessions.append({
                    "session_id": data["session_id"],
                    "total_turns": len(data["turns"]),
                    "total_reward": round(sum(t["reward"] for t in data["turns"]), 4),
                    "created_at": data["created_at"],
                })
            except Exception:
                continue
        return sorted(sessions, key=lambda x: x["created_at"], reverse=True)


if __name__ == "__main__":
    archive = SoulArchive()
    print(f"Created session: {archive.session_id}")
    archive.record_turn(
        turn_number=1,
        user_message="I'm really frustrated with your service!",
        ai_response="I completely understand your frustration. Let me help you right away.",
        emotion_before={"dominant": "anger", "valence": 0.0},
        emotion_after={"dominant": "frustration", "valence": 0.1},
        reward=0.1,
        task_id="medium",
    )
    print(archive.get_context_summary())
    print(f"Total reward: {archive.total_reward()}")