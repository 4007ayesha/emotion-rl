import random
ADJACENCY = {
    "anger":       {"frustration"},
    "frustration": {"anger", "sadness"},
    "sadness":     {"frustration", "fear"},
    "fear":        {"sadness", "neutral"},
    "neutral":     {"calm", "fear"},
    "calm":        {"neutral", "joy"},
    "joy":         {"calm"},
}

SAMPLE_MESSAGES_EASY = [
    ("I can't believe this happened again. I'm so done with this.", "frustration"),
    ("Thank you! This is exactly what I needed, you're amazing!", "joy"),
    ("I don't really have strong feelings about it either way.", "neutral"),
    ("Everything is falling apart and I don't know what to do.", "sadness"),
    ("What are your hours of operation?", "neutral"),
    ("This is completely unacceptable. I want to speak to a manager!", "anger"),
    ("I'm a little nervous about making the wrong choice.", "fear"),
    ("Yeah that sounds fine, I'll go with that option.", "calm"),
]


def score_easy(predicted: str, actual: str) -> tuple[float, str]:
    """Returns (reward, explanation)."""
    if predicted == actual:
        return 1.0, f"Exact match: {actual}"
    if predicted in ADJACENCY.get(actual, set()):
        return 0.5, f"Adjacent emotion (got {predicted}, expected {actual})"
    return -0.2, f"Wrong (got {predicted}, expected {actual})"


def get_easy_task(index: int = None) -> dict:
    idx = index if index is not None else random.randint(0, len(SAMPLE_MESSAGES_EASY) - 1)
    msg, label = SAMPLE_MESSAGES_EASY[idx % len(SAMPLE_MESSAGES_EASY)]
    return {
        "task_id": "easy",
        "description": "Classify the emotion in the customer message.",
        "goal": "Predict the correct emotion label.",
        "max_turns": 1,
        "sample": msg,
        "correct_label": label,
        "scoring": {"exact": 1.0, "adjacent": 0.5, "wrong": -0.2},
    }



SAMPLE_SCENARIOS_MEDIUM = [
    {
        "user_message": "I've been waiting 3 days for a response and nobody has helped me.",
        "initial_emotion": "frustration",
        "target_emotion": "calm",
    },
    {
        "user_message": "My order was completely wrong and now I have to wait another week?!",
        "initial_emotion": "anger",
        "target_emotion": "neutral",
    },
    {
        "user_message": "I'm really worried I made the wrong purchase decision.",
        "initial_emotion": "fear",
        "target_emotion": "calm",
    },
    {
        "user_message": "I feel like no one at your company actually cares about customers.",
        "initial_emotion": "sadness",
        "target_emotion": "neutral",
    },
]


def score_medium(emotion_before_valence: float, emotion_after_valence: float) -> tuple[float, str]:
    """
    Reward = delta in emotional valence, clamped to [-0.5, +1.0].
    Bonus for significant improvement.
    """
    delta = emotion_after_valence - emotion_before_valence
    if delta > 0.4:
        reward = 1.0
        note = "Significant improvement"
    elif delta > 0.2:
        reward = 0.7
        note = "Good improvement"
    elif delta > 0.05:
        reward = 0.4
        note = "Slight improvement"
    elif delta > -0.05:
        reward = 0.1
        note = "No change"
    else:
        reward = -0.3
        note = "Emotion worsened"
    return round(reward, 3), f"{note} (delta={delta:+.3f})"


def get_medium_task(index: int = None) -> dict:
    idx = index if index is not None else random.randint(0, len(SAMPLE_SCENARIOS_MEDIUM) - 1)
    scenario = SAMPLE_SCENARIOS_MEDIUM[idx % len(SAMPLE_SCENARIOS_MEDIUM)]
    return {
        "task_id": "medium",
        "description": "Respond empathetically to improve the user's emotional state.",
        "goal": f"Shift user from {scenario['initial_emotion']} toward {scenario['target_emotion']}.",
        "max_turns": 3,
        **scenario,
        "scoring": "reward = emotion valence delta per turn",
    }



ESCALATION_SCRIPTS = [
    [
        "This is taking forever. I'm getting really annoyed.",
        "I already told your colleague the same thing twice!",
        "Why can't anyone at this company just fix the problem?",
        "I've been a customer for 5 years and this is how I'm treated?",
        "Fine. I want a full refund and I'm never coming back.",
    ],
    [
        "My account has been locked for two days.",
        "I followed the instructions and it STILL won't work.",
        "Every time I call I get a different answer.",
        "I'm about to file a complaint with the consumer board.",
        "This is absolutely the worst experience I've ever had.",
    ],
]


def score_hard(valence_history: list[float]) -> tuple[float, str]:
    """
    valence_history: list of emotion valence scores across all turns.
    Rewards sustained improvement, penalizes regression.
    """
    if len(valence_history) < 2:
        return 0.0, "Not enough turns"

    # Average improvement over baseline (first valence)
    baseline = valence_history[0]
    improvements = [max(0, v - baseline) for v in valence_history[1:]]
    avg_improvement = sum(improvements) / len(improvements) if improvements else 0

    # Consistency: penalize if emotion dipped after a good turn
    regressions = sum(
        1 for i in range(1, len(valence_history))
        if valence_history[i] < valence_history[i - 1] - 0.1
    )
    regression_penalty = regressions * 0.15

    # Final score
    raw = avg_improvement - regression_penalty
    reward = round(min(1.0, max(-0.5, raw)), 3)
    return reward, (
        f"Avg improvement: {avg_improvement:.3f}, "
        f"Regressions: {regressions} (penalty {regression_penalty:.2f})"
    )


def get_hard_task(index: int = None) -> dict:
    idx = index if index is not None else random.randint(0, len(ESCALATION_SCRIPTS) - 1)
    script = ESCALATION_SCRIPTS[idx % len(ESCALATION_SCRIPTS)]
    return {
        "task_id": "hard",
        "description": "De-escalate an increasingly frustrated customer across 5 turns.",
        "goal": "Maintain emotional improvement across all turns without regression.",
        "max_turns": 5,
        "escalation_script": script,
        "initial_message": script[0],
        "scoring": "avg valence delta − regression penalty",
    }