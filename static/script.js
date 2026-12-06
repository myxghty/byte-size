// ---- Elements ----
const screens = {
  start: document.getElementById("start"),
  game: document.getElementById("game"),
  end: document.getElementById("end"),
  board: document.getElementById("board")
};
const questionEl = document.getElementById("question");
const answersEl = document.getElementById("answers");
const qNumEl = document.getElementById("qNum");
const scoreEl = document.getElementById("score");
const streakEl = document.getElementById("streak");
const resultEl = document.getElementById("result");
const bannerEl = document.getElementById("banner");
const factEl = document.getElementById("fact");
const nextBtn = document.getElementById("nextBtn");
const timerBar = document.getElementById("timerBar");
const timeLeftEl = document.getElementById("timeLeft");

const TIME_LIMIT = 15;
const ICONS = ["{ }", "[ ]", "( )", "< >"];
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let gameId = null;
let total = 10;
let answered = false;
let timerId = null;
let questionStart = 0;
let correctCount = 0;
let bestStreak = 0;
let shownScore = 0;

// ---- Talk to the server ----
async function api(path, body = {}) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

// For GET requests (the leaderboard)
async function getJSON(path) {
  const res = await fetch(path);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

function showScreen(name) {
  for (const key in screens) screens[key].classList.remove("active");
  screens[name].classList.add("active");
  window.scrollTo(0, 0);
}

// ---- Animation helpers ----

// Restart a CSS animation: remove the class, make the browser notice, add it back
function replay(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

// Show a spinner on a button while we wait for the server
function setLoading(btn, on) {
  btn.disabled = on;
  btn.classList.toggle("loading", on);
}

// Count a number up smoothly, e.g. 0 → 249 over 0.6 s
function countUp(el, from, to, ms = 600, suffix = "") {
  const start = performance.now();
  function frame(now) {
    const p = Math.min(1, (now - start) / ms);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(from + (to - from) * eased) + suffix;
    if (p < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// "+249" that floats up from the score
function popPoints(points) {
  const pop = document.createElement("span");
  pop.className = "points-pop";
  pop.textContent = `+${points}`;
  scoreEl.parentElement.appendChild(pop);
  setTimeout(() => pop.remove(), 1000);
}

// Confetti for the end screen
function confetti() {
  if (reduceMotion) return;
  const colors = ["#ff6b6b", "#4dabf7", "#ffd43b", "#38d9a9", "#ffffff"];
  for (let i = 0; i < 80; i++) {
    const c = document.createElement("span");
    c.className = "confetti";
    c.style.left = Math.random() * 100 + "vw";
    c.style.background = colors[i % colors.length];
    c.style.animationDuration = 2 + Math.random() * 2 + "s";
    c.style.animationDelay = Math.random() * 0.6 + "s";
    c.style.setProperty("--drift", Math.random() * 200 - 100 + "px");
    document.body.appendChild(c);
    c.addEventListener("animationend", () => c.remove());
  }
}

function setStreak(streak) {
  const before = parseInt(streakEl.textContent.replace(/\D/g, "")) || 0;
  streakEl.textContent = `🔥 ${streak}`;
  streakEl.classList.toggle("hot", streak >= 3);
  if (streak > before) replay(streakEl, "bump");
}

// ---- Start ----
async function startGame(e) {
  const btn = e.currentTarget;
  setLoading(btn, true);
  try {
    const data = await api("/api/start");
    gameId = data.game_id;
    total = data.total;
    correctCount = 0;
    bestStreak = 0;
    shownScore = 0;
    scoreEl.textContent = "0 pts";
    setStreak(0);
    showScreen("game");
    showQuestion(data);
  } catch (err) {
    alert(err.message);
  } finally {
    setLoading(btn, false);
  }
}

// ---- Show a question (data comes from /api/start or /api/next) ----
function showQuestion(data) {
  answered = false;
  qNumEl.textContent = `${data.number} / ${data.total}`;
  questionEl.textContent = data.question.q;
  replay(questionEl, "in");
  resultEl.hidden = true;

  answersEl.innerHTML = "";
  data.question.choices.forEach((choice, i) => {
    const btn = document.createElement("button");
    btn.style.setProperty("--i", i);

    const icon = document.createElement("span");
    icon.className = "icon";
    icon.textContent = ICONS[i];

    const text = document.createElement("span");
    text.textContent = choice;

    btn.append(icon, text);
    btn.addEventListener("click", () => submitAnswer(i));
    answersEl.appendChild(btn);
  });

  startTimer();
}

// ---- The timer bar (just for show; the server keeps the real time) ----
function startTimer() {
  clearInterval(timerId);
  questionStart = performance.now();
  timerBar.classList.remove("low");
  timeLeftEl.classList.remove("low");
  timerBar.style.width = "100%";
  timeLeftEl.textContent = TIME_LIMIT;
  let shown = TIME_LIMIT;

  timerId = setInterval(() => {
    const elapsed = (performance.now() - questionStart) / 1000;
    const left = Math.max(0, TIME_LIMIT - elapsed);
    timerBar.style.width = (left / TIME_LIMIT) * 100 + "%";

    const secs = Math.ceil(left);
    if (secs !== shown) {
      shown = secs;
      timeLeftEl.textContent = secs;
      if (secs <= 5) {
        timerBar.classList.add("low");
        timeLeftEl.classList.add("low");
        replay(timeLeftEl, "beat");
      }
    }
    if (left === 0) submitAnswer(null);
  }, 50);
}

// ---- Send the answer, show the result ----
async function submitAnswer(choice) {
  if (answered) return;
  answered = true;
  clearInterval(timerId);
  timerBar.classList.remove("low");
  timeLeftEl.classList.remove("low");

  const buttons = answersEl.querySelectorAll("button");
  buttons.forEach(b => (b.disabled = true));
  if (choice !== null) buttons[choice].classList.add("picked", "waiting");

  try {
    const r = await api("/api/answer", { game_id: gameId, choice });
    if (choice !== null) buttons[choice].classList.remove("waiting");

    buttons.forEach((b, i) => {
      if (i !== r.right && i !== choice) b.classList.add("dim");
    });
    addMark(buttons[r.right], "✓");
    buttons[r.right].classList.add("right");
    if (choice !== null && !r.correct) {
      addMark(buttons[choice], "✗");
      buttons[choice].classList.add("wrong");
    }

    if (r.correct) {
      correctCount++;
      bannerEl.textContent = `Correct! +${r.points}`;
      bannerEl.className = "good";
      popPoints(r.points);
    } else {
      bannerEl.textContent = r.timed_out ? "Time's up!" : "Incorrect";
      bannerEl.className = "bad";
    }
    factEl.textContent = r.fact || "";

    countUp(scoreEl, shownScore, r.score, 600, " pts");
    shownScore = r.score;
    setStreak(r.streak);
    bestStreak = Math.max(bestStreak, r.streak);

    if (r.finished) {
      nextBtn.textContent = "See results →";
      nextBtn.onclick = () => showEnd(r.score);
    } else {
      nextBtn.textContent = "Next →";
      nextBtn.onclick = loadNext;
    }
    resultEl.hidden = false;
  } catch (err) {
    showError(err.message);
  }
}

// A big ✓ or ✗ on the right side of a tile
function addMark(btn, symbol) {
  const mark = document.createElement("span");
  mark.className = "mark";
  mark.textContent = symbol;
  btn.appendChild(mark);
}

// Show a problem in the result area
function showError(message) {
  bannerEl.textContent = "Oops!";
  bannerEl.className = "bad";
  factEl.textContent = message;
  nextBtn.textContent = "Back to start";
  nextBtn.onclick = () => showScreen("start");
  resultEl.hidden = false;
}

// ---- Next question ----
async function loadNext() {
  setLoading(nextBtn, true);
  try {
    const data = await api("/api/next", { game_id: gameId });
    showQuestion(data);
  } catch (err) {
    showError(err.message);
  } finally {
    setLoading(nextBtn, false);
  }
}

// ---- Leaderboard ----
const saveForm = document.getElementById("saveForm");
const nameInput = document.getElementById("nameInput");
const saveBtn = document.getElementById("saveBtn");
const saveMsg = document.getElementById("saveMsg");
const endBoard = document.getElementById("endBoard");
const fullBoard = document.getElementById("fullBoard");
const NAME_OK = /^[\p{L}\p{M}\p{N}_ .\-]{1,20}$/u;

function renderBoard(listEl, rows, myRank = null) {
  listEl.innerHTML = "";
  if (rows.length === 0) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "No scores yet. Be the first!";
    listEl.appendChild(li);
    return;
  }
  rows.forEach((row, i) => {
    const li = document.createElement("li");
    li.style.setProperty("--i", i);
    if (myRank === i + 1) li.classList.add("me");

    const rank = document.createElement("span");
    rank.className = "rank";
    rank.textContent = i + 1;

    const name = document.createElement("span");
    name.className = "name";
    name.textContent = row.name;

    const pts = document.createElement("span");
    pts.className = "pts";
    pts.textContent = row.score;

    li.append(rank, name, pts);
    listEl.appendChild(li);
  });
}

async function loadBoard(listEl) {
  listEl.innerHTML = "<li class='empty'>Loading…</li>";
  try {
    const data = await getJSON("/api/leaderboard");
    renderBoard(listEl, data.top);
  } catch (err) {
    listEl.innerHTML = "";
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = err.message;
    listEl.appendChild(li);
  }
}

saveForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = nameInput.value.trim();
  if (!NAME_OK.test(name)) {
    saveMsg.textContent = "Use 1-20 letters, numbers, spaces, _ - or .";
    saveMsg.className = "save-msg bad";
    return;
  }
  setLoading(saveBtn, true);
  try {
    const r = await api("/api/submit", { game_id: gameId, name });
    localStorage.setItem("trivia-name", name);
    saveForm.hidden = true;
    saveMsg.textContent = r.rank <= 10 ? `You're #${r.rank}! 🎉` : `Saved! You're #${r.rank}.`;
    saveMsg.className = "save-msg good";
    renderBoard(endBoard, r.top, r.rank);
  } catch (err) {
    saveMsg.textContent = err.message;
    saveMsg.className = "save-msg bad";
  } finally {
    setLoading(saveBtn, false);
  }
});

// ---- End screen ----
function showEnd(score) {
  const finalEl = document.getElementById("finalScore");
  finalEl.textContent = "0";
  document.getElementById("finalStats").textContent =
    `${correctCount} / ${total} correct · best streak 🔥 ${bestStreak}`;

  saveForm.hidden = false;
  saveMsg.textContent = "";
  nameInput.value = localStorage.getItem("trivia-name") || "";

  showScreen("end");
  countUp(finalEl, 0, score, 1200);
  confetti();
  loadBoard(endBoard);
}

// ---- Buttons with data-go="..." switch screens ----
document.querySelectorAll("[data-go]").forEach(btn => {
  btn.addEventListener("click", () => {
    const where = btn.dataset.go;
    if (where === "board") loadBoard(fullBoard);
    showScreen(where);
  });
});

document.getElementById("startBtn").addEventListener("click", startGame);
document.getElementById("againBtn").addEventListener("click", startGame);