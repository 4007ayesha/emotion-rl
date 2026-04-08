import os
from openai import OpenAI
from emotion_detector import detect_emotion
from soul_archive import SoulArchive
from tasks import score_medium

client = OpenAI(
    api_key=os.getenv("GROQ_API_KEY"),
    base_url="https://api.groq.com/openai/v1"
)


class EmotionRLEnvironment:
    def __init__(self, use_llm_emotion=True):
        self.use_llm_emotion = use_llm_emotion
        self.current_state = None
        self.done = False
        self.archive = None
        self.turn_count = 0

    def state(self) -> dict:
        if not self.current_state:
            return {"error": "Call reset() first"}
        return {
            **self.current_state,
            "done": self.done,
            "turn_count": self.turn_count,
            "total_reward": self.archive.total_reward() if self.archive else 0,
            "valence_history": self.archive.get_emotional_trajectory() if self.archive else []
        }

    def _generate_ai_response(self, customer_message: str, emotion: dict, archive_context: str) -> str:
        dominant = emotion.get("dominant", "neutral")
        valence  = emotion.get("valence", 0.5)
        system_prompt = f"""You are an empathetic AI customer service agent. The customer is currently feeling: {dominant} (valence: {valence:.2f}, scale 0=worst to 1=best).
Respond in a way that improves their emotional state. Acknowledge their feelings and offer concrete help.
Keep it to 2-3 sentences. Sound human and caring.
{f"Context: {archive_context}" if archive_context and archive_context != "No prior conversation history." else ""}"""
        try:
            resp = client.chat.completions.create(
                model="llama-3.3-70b-versatile",
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user",   "content": customer_message},
                ],
                temperature=0.7,
                max_tokens=150,
            )
            return resp.choices[0].message.content.strip()
        except Exception as e:
            print(f"[Groq ERROR] {e}")
            return "I understand how you feel and I'm here to help you."

    def reset(self, task_id: str = "medium"):
        self.done = False
        self.turn_count = 0
        self.archive = SoulArchive()
        self.archive.metadata["task_id"] = task_id
        self.current_state = {
            "task_id": task_id,
            "message": "Hello, how can I help you today?",
            "session_id": self.archive.session_id,
        }
        return self.current_state

    def step(self, customer_message: str):
        if self.done:
            return {"error": "Episode finished. Call reset()."}
        self.turn_count += 1

        emotion_before_raw = detect_emotion(customer_message, use_llm=self.use_llm_emotion)
        emotion_before = {
            "dominant": emotion_before_raw["dominant"],
            "score":    emotion_before_raw["confidence"],
            "valence":  emotion_before_raw["valence"],
        }

        archive_context = self.archive.get_context_summary(last_n=3)
        ai_response = self._generate_ai_response(customer_message, emotion_before_raw, archive_context)

        emotion_after_raw = detect_emotion(ai_response, use_llm=self.use_llm_emotion)
        emotion_after = {
            "dominant": emotion_after_raw["dominant"],
            "score":    emotion_after_raw["confidence"],
            "valence":  emotion_after_raw["valence"],
        }

        reward, reward_reason = score_medium(emotion_before["valence"], emotion_after["valence"])
        self.done = True

        self.archive.record_turn(
            turn_number=self.turn_count,
            user_message=customer_message,
            ai_response=ai_response,
            emotion_before=emotion_before,
            emotion_after=emotion_after,
            reward=reward,
            task_id=self.current_state["task_id"],
        )

        return {
            "observation": {
                "customer_message": customer_message,
                "ai_response": ai_response,
            },
            "reward": reward,
            "done": self.done,
            "info": {
                "ai_response":     ai_response,
                "reward_reason":   reward_reason,
                "emotion_before":  emotion_before,
                "emotion_after":   emotion_after,
                "valence_history": self.archive.get_emotional_trajectory(),
            }
        }