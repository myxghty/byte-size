import os
import random
import time
import unicodedata
import uuid
from datetime import datetime, timezone

from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_from_directory
from supabase import create_client

load_dotenv()  # reads .env on your computer (on Vercel the keys come from its settings)

STATIC = os.path.join(os.path.dirname(__file__), "..", "static")
app = Flask(__name__, static_folder=STATIC, static_url_path="")

db = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_KEY"])

time_limit = 15

def now():
    """The current time in UTC, in a format Supabase understands."""
    return datetime.now(timezone.utc).isoformat()



CACHE_SECONDS = 300
_cache = {"at": 0.0, "questions": {}}


def all_questions(force=False):
    """All questions as {id: row}, from memory when possible."""
    if force or not _cache["questions"] or time.time() - _cache["at"] > CACHE_SECONDS:
        rows = db.table("questions").select("id, q, choices, answer, fact").execute().data
        _cache["questions"] = {r["id"]: r for r in rows}
        _cache["at"] = time.time()
    return _cache["questions"]


def get_question(qid):
    """One full question (WITH answer: for the server only)."""
    q = all_questions().get(qid)
    if q is None:                       # maybe added after the cache was filled
        q = all_questions(force=True)[qid]
    return q


def public_question(qid):
    """A question WITHOUT its answer, safe to send to the browser."""
    row = get_question(qid)
    return {"q": row["q"], "choices": row["choices"]}


def load_game(game_id):
    """Get a game row, or None if the ID is missing, badly formed, or unknown."""
    try:
        uuid.UUID(str(game_id))
    except ValueError:
        return None
    rows = db.table("games").select("*").eq("id", game_id).execute().data
    return rows[0] if rows else None


# ---- The page itself ----
@app.get("/")
def home():
    return send_from_directory(STATIC, "index.html")


# ---- Start a new game ----
@app.post("/api/start")
def start():
    # 1. Get every question ID, pick 10 different ones at random
    ids = list(all_questions().keys())
    picked = random.sample(ids, min(10, len(ids)))

    # 2. Save the new game; asked_at = "the clock starts now"
    game = db.table("games").insert({
        "question_ids": picked,
        "asked_at": now()
    }).execute().data[0]

    # 3. Send back the game ID and the first question (no answer!)
    return jsonify({
        "game_id": game["id"],
        "total": len(picked),
        "number": 1,
        "question": public_question(picked[0])
    })


# ---- Check an answer ----
@app.post("/api/answer")
def answer():
    body = request.get_json(silent=True) or {}
    game = load_game(body.get("game_id"))
    if not game or game["finished"]:
        return jsonify({"error": "No such game, or it's already over"}), 400
    if game["asked_at"] is None:
        return jsonify({"error": "This question was already answered"}), 400

    choice = body.get("choice")
    qid = game["question_ids"][game["current"]]
    q = get_question(qid)

    asked = datetime.fromisoformat(game["asked_at"])
    elapsed = (datetime.now(timezone.utc) - asked).total_seconds()
    in_time = elapsed <= time_limit + 1.5

    correct = in_time and type(choice) is int and choice == q["answer"]

    streak = game["streak"]
    points = 0
    if correct:
        streak += 1
        time_left = max(0, time_limit - elapsed)
        multiplier = 1 + 0.25 * min(streak - 1, 4)
        points = round((100 + time_left * 10) * multiplier)
    else:
        streak = 0

    next_index = game["current"] + 1
    finished = next_index >= len(game["question_ids"])

    changes = {
        "score": game["score"] + points,
        "streak": streak,
        "best_streak": max(game["best_streak"], streak),
        "correct": game["correct"] + (1 if correct else 0),
        "current": next_index,
        "asked_at": None,
        "finished": finished,
    }
    saved = (db.table("games").update(changes)
             .eq("id", game["id"]).eq("current", game["current"])
             .execute().data)
    if not saved:
        return jsonify({"error": "This question was already answered"}), 400

    return jsonify({
        "correct": correct,
        "timed_out": not in_time or choice is None,  # no answer sent = the timer ran out
        "right": q["answer"],
        "fact": q["fact"],
        "points": points,
        "score": changes["score"],
        "streak": streak,
        "finished": finished,
    })


# ---- Send the next question and start its clock ----
@app.post("/api/next")
def next_question():
    body = request.get_json(silent=True) or {}
    game = load_game(body.get("game_id"))
    if not game or game["finished"]:
        return jsonify({"error": "No such game, or it's already over"}), 400

    if game["asked_at"] is None:
        db.table("games").update({"asked_at": now()}).eq("id", game["id"]).execute()

    qid = game["question_ids"][game["current"]]
    return jsonify({
        "number": game["current"] + 1,
        "total": len(game["question_ids"]),
        "question": public_question(qid),
    })


# ---- Leaderboard ----
def valid_name(name):
    """1-20 characters: letters/numbers in any language (with their accent
    and vowel marks, e.g. Tamil or Hindi), spaces, _ - or ."""
    return 1 <= len(name) <= 20 and all(
        ch.isalnum() or ch in " _.-" or unicodedata.category(ch).startswith("M")
        for ch in name
    )


def top_scores(limit=10):
    """The best scores; ties go to whoever got there first."""
    return (db.table("scores")
            .select("name, score, correct, best_streak")
            .order("score", desc=True)
            .order("created_at")
            .limit(limit)
            .execute().data)


@app.get("/api/leaderboard")
def leaderboard():
    return jsonify({"top": top_scores()})


@app.post("/api/submit")
def submit():
    body = request.get_json(silent=True) or {}
    name = str(body.get("name", "")).strip()
    if not valid_name(name):
        return jsonify({"error": "Use 1-20 letters, numbers, spaces, _ - or ."}), 400

    game = load_game(body.get("game_id"))
    if not game or not game["finished"]:
        return jsonify({"error": "Finish the game first!"}), 400
    
    claimed = (db.table("games").update({"submitted": True})
               .eq("id", game["id"]).eq("submitted", False)
               .execute().data)
    if not claimed:
        return jsonify({"error": "This score was already saved"}), 400

    db.table("scores").insert({
        "name": name,
        "score": game["score"],
        "correct": game["correct"],
        "best_streak": game["best_streak"],
    }).execute()

    # Your rank = how many scores beat yours, plus one
    higher = (db.table("scores").select("id", count="exact")
              .gt("score", game["score"]).execute().count)

    return jsonify({"rank": higher + 1, "top": top_scores()})


if __name__ == "__main__":
    app.run(debug=True, port=5000)