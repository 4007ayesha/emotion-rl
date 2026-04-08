import os
import sys
import json
import time
from environment import EmotionRLEnvironment

LOG_FILE = os.getenv("LOG_FILE", "inference_log.jsonl")


def log(event_type: str, data: dict):
    """Write a structured log line. Also prints to stdout."""
    entry = {"event": event_type, "timestamp": round(time.time(), 3), **data}
    line = json.dumps(entry)
    print(line)
    with open(LOG_FILE, "a") as f:
        f.write(line + "\n")



INFERENCE_SCRIPTS = {
    "easy": [
        "I can't believe this happened again — I'm absolutely furious!",
    ],
    "medium": [
        "I've been waiting 3 days for a response and nobody has helped me.",
        "Well I hope so. I already explained the issue twice.",
        "Okay, I appreciate you looking into it.",
    ],
    "hard": [

        None, None, None, None, None,
    ],
}


def run_task(task_id: str, env: EmotionRLEnvironment) -> dict:
    """Run one complete episode for a task. Returns summary."""
    log("[START]", {"task_id": task_id, "description": f"Starting task: {task_id}"})

    obs = env.reset(task_id=task_id)
    total_reward = 0.0
    step_count = 0
    info = {}

    log("[STEP]", {
        "step": 0,
        "task_id": task_id,
        "event": "reset",
        "initial_customer_message": obs.get("user_message", ""),
        "initial_emotion": obs.get("emotion", {}).get("dominant", ""),
        "initial_valence": obs.get("emotion", {}).get("valence", 0),
    })

    script = INFERENCE_SCRIPTS.get(task_id, [None])
    script_idx = 0

    while not env.done:
        # Get the customer message for this turn
        if task_id == "hard":
            # Hard task feeds its own scripted messages internally —
            # we just send a trigger string and the env uses the script
            customer_message = f"[hard_turn_{step_count + 1}]"
        elif script_idx < len(script) and script[script_idx] is not None:
            customer_message = script[script_idx]
        else:
            customer_message = obs.get("user_message", "Hello")
        script_idx += 1

      
        result = env.step(customer_message)
        obs = result["observation"]
        reward = result["reward"]
        done = result["done"]
        info = result["info"]
        step_count += 1
        total_reward += reward

        log("[STEP]", {
            "step": step_count,
            "task_id": task_id,
            "customer_message": customer_message[:120],
            "ai_response": info.get("ai_response", "")[:120],  # AI's generated response
            "reward": reward,
            "reward_reason": info.get("reward_reason", ""),
            "emotion_before": info["emotion_before"]["dominant"],
            "emotion_after": info["emotion_after"]["dominant"],
            "valence_before": round(info["emotion_before"]["valence"], 3),
            "valence_after": round(info["emotion_after"]["valence"], 3),
            "done": done,
            "total_reward_so_far": round(total_reward, 4),
        })

        if done:
            break

    # Normalize score to 0–1
    max_possible = {"easy": 1.0, "medium": 3.0, "hard": 1.0}
    normalized_score = round(
        min(1.0, max(0.0, total_reward / max_possible.get(task_id, 1.0))), 4
    )

    summary = {
        "task_id": task_id,
        "steps": step_count,
        "raw_reward": round(total_reward, 4),
        "normalized_score": normalized_score,
        "session_id": env.archive.session_id,
        "valence_trajectory": info.get("valence_history", []),
    }

    log("[END]", {"task_id": task_id, **summary})
    return summary


def main():
    print("=" * 60)
    print("Emotion-Aware RL Environment — Inference Run")
    print("=" * 60)

    if not os.getenv("OPENAI_API_KEY"):
        print("ERROR: OPENAI_API_KEY not set. Export it before running.")
        sys.exit(1)

    open(LOG_FILE, "w").close()

    env = EmotionRLEnvironment(use_llm_emotion=True)
    results = []

    for task_id in ["easy", "medium", "hard"]:
        print(f"\n{'─'*40}\nRunning task: {task_id.upper()}\n{'─'*40}")
        summary = run_task(task_id, env)
        results.append(summary)
        time.sleep(1)

    overall_score = round(sum(r["normalized_score"] for r in results) / len(results), 4)
    print("\n" + "=" * 60)
    print("FINAL RESULTS")
    print("=" * 60)
    for r in results:
        print(f"  {r['task_id'].upper():8} | score: {r['normalized_score']:.4f} | steps: {r['steps']}")
    print(f"\n  OVERALL SCORE: {overall_score:.4f}")
    print("=" * 60)
    print(f"\nFull log written to: {LOG_FILE}")
    return overall_score


if __name__ == "__main__":
    main()
