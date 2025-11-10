// Minimal in-memory state object
// Keep the live state here. Save/Load will serialize/restore this.
let currentState = {
  player: { name: "", avatar: "cassette" },           // demo: avatar string only
  session: { phase: "lobby", genre: "Pop", roundsTotal: 5 },
  progress: {
    currentRound: 1,
    // For the demo, keep a single active clue; in a real game, this changes per round
    currentClue: { text: "RAIN", mode: "word" },
    // Simple scoreboard: [{ player, points }]
    scores: []
  }
};

// Cache DOM elements (reads once; faster and cleaner)
const lobbyScreen   = document.getElementById("lobbyScreen");
const roundScreen   = document.getElementById("roundScreen");
const resultsScreen = document.getElementById("resultsScreen");

const playerNameInput = document.getElementById("playerName");
const genreSelect     = document.getElementById("genreSelect");
const clueDisplay     = document.getElementById("clueDisplay");
const guessInput      = document.getElementById("guessInput");
const feedback        = document.getElementById("feedback");
const scoreboard      = document.getElementById("scoreboard");
const resultsBoard    = document.getElementById("resultsBoard");

const startGameBtn    = document.getElementById("startGameBtn");
const submitGuessBtn  = document.getElementById("submitGuessBtn");
const playAgainBtn    = document.getElementById("playAgainBtn");

// Wire up buttons 
startGameBtn.addEventListener("click", startGame);
submitGuessBtn.addEventListener("click", submitGuess);
playAgainBtn.addEventListener("click", resetGame);

// Toast helper: shows a small message for ~1.5s 
function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 1500);
}

// Screen switching: hide all, then show one by id 
function showScreen(id) {
  // Hide all screens
  document.querySelectorAll(".screen").forEach(s => s.classList.add("hidden"));
  // Show the requested screen
  document.getElementById(id).classList.remove("hidden");
  // Track phase in state so can restore correctly on Load
  currentState.session.phase = (id === "lobbyScreen")
    ? "lobby"
    : (id === "roundScreen")
      ? "guessing"
      : "results";
}

// Start game: capture name/genre, go to the round screen 
function startGame() {
  // Read UI values into state
  currentState.player.name = playerNameInput.value.trim() || "Player";
  currentState.session.genre = genreSelect.value;

  // For demo: start with a predictable clue ("RAIN")
  currentState.progress.currentRound = 1;
  currentState.progress.currentClue = { text: "RAIN", mode: "word" };
  currentState.progress.scores = []; // Reset scores when starting

  // Move to round screen and render initial UI
  showScreen("roundScreen");
  renderRoundUI();
}

// Render the visible elements for a round 
function renderRoundUI() {
  clueDisplay.textContent = "CLUE: " + currentState.progress.currentClue.text;
  feedback.textContent = "";            // clear last feedback
  guessInput.value = "";                // clear input
  renderScoreboard();
}

// Guess submission: basic keyword-based scoring for the demo 
function submitGuess() {
  const guess = guessInput.value.toLowerCase().trim();
  if (!guess) {
    feedback.textContent = "Type a guess first 🙂";
    return;
  }

  let resultText = "";
  // Demo rule: "umbrella" is correct for clue RAIN; else if "rain" present, it's close
  if (guess.includes("umbrella")) {
    resultText = "✅ Correct! +50 points";
    addPointsToCurrentPlayer(50);
  } else if (guess.includes("rain")) {
    resultText = "💡 Close! +20 points";
    addPointsToCurrentPlayer(20);
  } else {
    resultText = "❌ Not quite.";
    addPointsToCurrentPlayer(0);
  }

  feedback.textContent = resultText;
  renderScoreboard();

  // Optionally proceed to a results screen after a delay (demo flow)
  // In a real game you'd wait for all players or a timer
  setTimeout(() => {
    showResults();
  }, 800);
}

// Points helper: create-or-update the player's score 
function addPointsToCurrentPlayer(points) {
  const player = currentState.player.name || "Player";
  const scores = currentState.progress.scores;
  const entry = scores.find(s => s.player === player);
  if (entry) {
    entry.points += points;
  } else {
    scores.push({ player, points });
  }
}

// Scoreboard renderer: simple <p> list of name: points 
function renderScoreboard() {
  const scores = currentState.progress.scores
    .slice()
    .sort((a, b) => b.points - a.points);

  scoreboard.innerHTML = scores
    .map(s => `<p>${s.player}: ${s.points} pts</p>`)
    .join("");
}

// Show basic results and allow "Play Again" 
function showResults() {
  showScreen("resultsScreen");

  // Dump scores into the results screen
  const scores = currentState.progress.scores
    .slice()
    .sort((a, b) => b.points - a.points);

  resultsBoard.innerHTML = scores.length
    ? scores.map((s, i) => `<p>${i + 1}. ${s.player} — ${s.points} pts</p>`).join("")
    : "<p>No scores yet.</p>";
}

// Reset to Lobby for another run 
function resetGame() {
  currentState.session.phase = "lobby";
  currentState.progress.currentRound = 1;
  currentState.progress.scores = [];
  showScreen("lobbyScreen");
}

// Save/Load integration stubs used by saveLoad.js 
// Called by saveLoad.js → handleSaveClick()
function buildCurrentStateFromUI() {
  // Return a structured snapshot of state; if you had more UI inputs,
  // you’d read them here and place into the returned object.
  return currentState;
}

// Called by saveLoad.js → handleLoadClick() after validating checksum
function hydrateUIFromState(state) {
  currentState = state;

  // Route to proper screen based on saved phase
  if (state.session.phase === "lobby") {
    showScreen("lobbyScreen");
    // Refill inputs
    playerNameInput.value = state.player.name || "";
    genreSelect.value = state.session.genre || "Pop";
  } else if (state.session.phase === "guessing") {
    showScreen("roundScreen");
    renderRoundUI();
    // Optional: show a hint that was loaded from save
    feedback.textContent = "🔁 Loaded previous session!";
  } else {
    showScreen("resultsScreen");
    // Re-render results if it was saved on results phase
    showResults();
  }
}
