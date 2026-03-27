// ===== In-memory game state =====
let currentState = {
  player: { name: "", avatar: "cassette" },
  session: { phase: "splash", genre: "Pop", roundsTotal: 3 },
  progress: {
    currentRound: 1,
    currentClue: { text: "RAIN", mode: "word" },
    scores: []
  }
};

// ===== DOM =====
const screens = {
  splash: document.getElementById("splashScreen"),
  guide: document.getElementById("guideScreen"),
  lobby: document.getElementById("lobbyScreen"),
  round: document.getElementById("roundScreen"),
  pause: document.getElementById("pauseScreen"),
  results: document.getElementById("resultsScreen"),
};

const playerNameInput = document.getElementById("playerName");
const genreSelect     = document.getElementById("genreSelect");
const clueDisplay     = document.getElementById("clueDisplay");
const guessInput      = document.getElementById("guessInput");
const feedback        = document.getElementById("feedback");
const scoreboard      = document.getElementById("scoreboard");
const resultsBoard    = document.getElementById("resultsBoard");

// Buttons
document.getElementById("splashContinueBtn").addEventListener("click", () => showScreen("guide"));
document.getElementById("gotoLobbyBtn").addEventListener("click", () => showScreen("lobby"));
document.getElementById("openGuideBtn").addEventListener("click", () => showScreen("guide"));
document.getElementById("startGameBtn").addEventListener("click", startGame);
document.getElementById("submitGuessBtn").addEventListener("click", submitGuess);
document.getElementById("pauseBtn").addEventListener("click", () => showScreen("pause"));
document.getElementById("resumeBtn").addEventListener("click", () => showScreen("round"));
document.getElementById("quitToLobbyBtn").addEventListener("click", () => { resetGame(); showScreen("lobby"); });
document.getElementById("playAgainBtn").addEventListener("click", () => { resetGame(); showScreen("lobby"); });

// Keyboard shortcuts: Enter continues splash/pause
window.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    if (currentState.session.phase === "splash") showScreen("guide");
    else if (currentState.session.phase === "pause") showScreen("round");
  }
});

// Toast
function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 1400);
}

// Screen switcher
function showScreen(which) {
  Object.values(screens).forEach(s => s.classList.add("hidden"));
  if (which === "splash")      screens.splash.classList.remove("hidden");
  if (which === "guide")       screens.guide.classList.remove("hidden");
  if (which === "lobby")       screens.lobby.classList.remove("hidden");
  if (which === "round")       screens.round.classList.remove("hidden");
  if (which === "pause")       screens.pause.classList.remove("hidden");
  if (which === "results")     screens.results.classList.remove("hidden");

  currentState.session.phase =
    which === "lobby"  ? "lobby"  :
    which === "round"  ? "guessing" :
    which === "pause"  ? "pause"  :
    which === "guide"  ? "guide"  :
    which === "results"? "results": "splash";

  if (which === "round") renderRoundUI();
  if (which === "results") renderResults();
}

// Start game
function startGame() {
  currentState.player.name = playerNameInput.value.trim() || "Player";
  currentState.session.genre = genreSelect.value;
  currentState.progress.currentRound = 1;
  currentState.progress.scores = [];
  // For prototype: fixed first clue; you can rotate a small set
  currentState.progress.currentClue = { text: "RAIN", mode: "word" };
  showScreen("round");
}

// Round UI
function renderRoundUI() {
  clueDisplay.textContent = "CLUE: " + currentState.progress.currentClue.text;
  feedback.textContent = "";
  guessInput.value = "";
  renderScoreboard();
}

// Guess handling (basic mechanic & objective)
function submitGuess() {
  const guess = guessInput.value.toLowerCase().trim();
  if (!guess) { feedback.textContent = "Type a guess first 🙂"; return; }

  if (guess.includes("umbrella")) {
    feedback.textContent = "✅ Correct! +50 points";
    addPoints(50);
  } else if (guess.includes("rain")) {
    feedback.textContent = "💡 Close! +20 points";
    addPoints(20);
  } else {
    feedback.textContent = "❌ Not quite.";
    addPoints(0);
  }
  renderScoreboard();

  // Prototype flow: move to results quickly, or advance to next round
  setTimeout(() => nextStepAfterGuess(), 700);
}

function addPoints(pts) {
  const name = currentState.player.name || "Player";
  const s = currentState.progress.scores;
  const row = s.find(x => x.player === name);
  if (row) row.points += pts; else s.push({ player: name, points: pts });
}

function renderScoreboard() {
  const s = currentState.progress.scores.slice().sort((a,b)=>b.points-a.points);
  scoreboard.innerHTML = s.map(x => `<p>${x.player}: ${x.points} pts</p>`).join("");
}

function nextStepAfterGuess() {
  // Simple 3-round prototype: RAIN -> STOP -> FIRE, then results
  const r = currentState.progress.currentRound;
  if (r === 1) {
    currentState.progress.currentRound = 2;
    currentState.progress.currentClue = { text: "STOP", mode: "word" };
    renderRoundUI();
  } else if (r === 2) {
    currentState.progress.currentRound = 3;
    currentState.progress.currentClue = { text: "FIRE", mode: "word" };
    renderRoundUI();
  } else {
    showScreen("results");
  }
}

// Results
function renderResults() {
  const s = currentState.progress.scores.slice().sort((a,b)=>b.points-a.points);
  resultsBoard.innerHTML = s.length
    ? s.map((x,i)=> `<p>${i+1}. ${x.player} — ${x.points} pts</p>`).join("")
    : "<p>No scores yet.</p>";
}

// Reset
function resetGame() {
  currentState.session.phase = "lobby";
  currentState.progress.currentRound = 1;
  currentState.progress.scores = [];
  currentState.progress.currentClue = { text: "RAIN", mode: "word" };
}

// Save/Load hooks (used by saveLoad.js)
function buildCurrentStateFromUI() { return currentState; }
function hydrateUIFromState(state) {
  currentState = state;
  if (state.session.phase === "lobby") showScreen("lobby");
  else if (state.session.phase === "guessing") showScreen("round");
  else if (state.session.phase === "pause") showScreen("pause");
  else if (state.session.phase === "results") showScreen("results");
  else showScreen("guide");
  feedback.textContent = "🔁 Loaded previous session!";
}

// Boot to splash for the prototype
showScreen("splash");
