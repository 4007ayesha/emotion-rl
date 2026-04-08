import os
import json
import re
from openai import OpenAI

client = OpenAI(
    api_key = os.getenv("GROQ_API_KEY"),
    base_url="https://api.groq.com/openai/v1"
)


EMOTIONS = ["joy", "anger", "sadness", "fear", "neutral", "frustration", "calm"]

KEYWORD_MAP = {
    "anger":       ["angry", "furious", "rage", "hate", "worst", "terrible", "awful", "outraged", "disgusted"],
    "frustration": ["frustrated", "annoying", "ridiculous", "unacceptable", "useless", "waste", "again", "still"],
    "sadness":     ["sad", "disappointed", "upset", "unhappy", "sorry", "hurt", "lost", "miss", "crying"],
    "fear":        ["scared", "afraid", "worried", "nervous", "anxious", "panic", "terrified"],
    "joy":         ["happy", "great", "excellent", "love", "fantastic", "wonderful", "thanks", "perfect", "amazing"],
    "calm":        ["okay", "fine", "understand", "alright", "sure", "noted", "appreciated"],
    "neutral":     [],
}

EMOTION_SCORES = {
    "joy": 1.0, "calm": 0.8, "neutral": 0.5,
    "sadness": 0.3, "fear": 0.2, "frustration": 0.1, "anger": 0.0,
}


def detect_emotion_heuristic(text: str) -> dict:
    text_lower = text.lower()
    scores = {e: 0 for e in EMOTIONS}
    for emotion, keywords in KEYWORD_MAP.items():
        for kw in keywords:
            if kw in text_lower:
                scores[emotion] += 1
    scores["neutral"] += 0.1
    total = sum(scores.values()) or 1
    normalized = {e: round(v / total, 3) for e, v in scores.items()}
    dominant = max(normalized, key=normalized.get)
    return {
        "dominant": dominant,
        "confidence": normalized[dominant],
        "vector": normalized,
        "valence": EMOTION_SCORES[dominant],
        "method": "heuristic",
    }


def detect_emotion_llm(text: str) -> dict:
    prompt = f"""Analyze the emotion in this message and respond ONLY with valid JSON.

Message: "{text}"

Respond with exactly this structure:
{{
  "dominant": "<one of: joy, anger, sadness, fear, neutral, frustration, calm>",
  "confidence": <float 0.0 to 1.0>,
  "vector": {{
    "joy": <float>, "anger": <float>, "sadness": <float>,
    "fear": <float>, "neutral": <float>, "frustration": <float>, "calm": <float>
  }}
}}
All vector values must sum to 1.0."""

    try:
        resp = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[{"role": "user", "content": prompt}],
            temperature=0,
            max_tokens=200,
        )
        raw = resp.choices[0].message.content.strip()
        raw = re.sub(r"```json|```", "", raw).strip()
        data = json.loads(raw)
        data["valence"] = EMOTION_SCORES.get(data["dominant"], 0.5)
        data["method"] = "llm"
        return data
    except Exception as e:
        result = detect_emotion_heuristic(text)
        result["method"] = f"heuristic_fallback ({e})"
        return result


def detect_emotion(text: str, use_llm: bool = True) -> dict:
    if not text or not text.strip():
        return {
            "dominant": "neutral", "confidence": 1.0,
            "vector": {e: (1.0 if e == "neutral" else 0.0) for e in EMOTIONS},
            "valence": 0.5, "method": "empty_input",
        }
    # ✅ FIXED: check GROQ_API_KEY not OPENAI_API_KEY
    if use_llm:
        return detect_emotion_llm(text)
    return detect_emotion_heuristic(text)