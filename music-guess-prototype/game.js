// Music Guess - Game Logic

// Global Game State

// list of rooms currently available in the game, in the real multiplayer version, this would live on the server
let rooms = [];

// Current client-side game state (for this browser tab).
let currentState = {
  // Single local player representation
  player: {
    id: null,        // numeric index in room.players
    name: "",
    avatar: "cassette"
  },

  // The room this local player is currently in (snapshot)
  room: {
    roomId: null,
    roomName: "",
    isPrivate: false,
    password: null,
    maxPlayers: 4,
    category: "Pop",
    roundsPlanned: 3,
    hostId: null,        // id in room.players array
    players: []          // [{id, name}]
  },

  // Which part of the UI we are on
  session: {
    phase: "splash"      // "splash" | "lobby" | "guide" | "round" | "pause" | "results"
  },

  // Progress inside the current room/game
  progress: {
    currentRound: 1,
    currentClue: { text: "RAIN", mode: "word" }, // still prototype clue
    cluesByRound: {},      // e.g. {1: [{playerId, clue, song, singer}]}
    scores: []             // [{ player, points }]
  }
};

// "create" => full Room Settings (host sets everything)
// "joinPublic" => join existing room (public rooms table)
// "privateSimple" => simple private room page (only name + room + password visible)
let lobbyMode = "create";

// When joining public rooms, we need to know which one is selected.
let selectedPublicRoomId = null;


// Helper Functions - Room IDs & Names
const ROOM_ADJECTIVES = ["Neon", "Retro", "Electric", "Cosmic", "Disco", "Turbo", "Funky", "Groovy", "Vibrant", "Luminous", "Dynamic", "Radiant", "Sonic", "Harmonic", "Melodic", "Rhythmic", "Epic", "Chill", "Lively", "Vivid"];


// Audio & Video Manager

// Keep track of whether we've already tried to start background music
// This avoids spamming play() calls
let bgMusicStarted = false;

// Play or resume the looping background music
function startBackgroundMusic() {
  // If we don't have the <audio> element, do nothing (safety check)
  if (!bgMusicEl) return;

  // Set volume to something reasonable (0.0 to 1.0)
  bgMusicEl.volume = 0.25;

  // Try to play the music. This returns a Promise in modern browsers
  const playPromise = bgMusicEl.play();

  // Some browsers might reject the Promise if autoplay is blocked,
  // so we catch it to avoid console errors.
  if (playPromise !== undefined) {
    playPromise
      .then(() => {
        // Successfully started background music
        bgMusicStarted = true;
      })
      .catch((err) => {
        // Autoplay probably blocked; we can try again on next click.
        console.warn("Background music play blocked:", err);
      });
  }
}

// Pause the background music (like when going back to Lobby)
function stopBackgroundMusic() {
  if (!bgMusicEl) return;
  bgMusicEl.pause();
}

// Play a short sound effect by name
function playSfx(type) {
  // Choose which <audio> element to use based on the type
  let el = null;

  if (type === "click")   el = sfxClickEl;
  if (type === "correct") el = sfxCorrectEl;
  if (type === "wrong")   el = sfxWrongEl;

  // If we didn't find a matching element, bail out
  if (!el) return;

  // Always rewind to the start so it can play again quickly
  el.currentTime = 0;

  // Play the sound (no need for Promise handling, it's very short)
  el.play().catch((err) => {
    console.warn("SFX play blocked:", err);
  });
}

// Play the longer "victory" music track, called when we show the Results screen
function playVictoryMusic() {
  stopBackgroundMusic() // stop bg music first
  if (!musicVictoryEl) return;

  // Set volume a bit higher than background, but still reasonable
  musicVictoryEl.volume = 0.4;

  // Rewind to the start so it always plays from the beginning
  musicVictoryEl.currentTime = 0;

  // Start playing the victory music
  musicVictoryEl.play().catch((err) => {
    console.warn("Victory music play blocked:", err);
  });
}

// Stop the victory music (e.g., when leaving Results)
function stopVictoryMusic() {
  if (!musicVictoryEl) return;
  musicVictoryEl.pause();
}

// Show the video overlay and play the confetti clip, called when we show the Results screen
function showConfettiVideo() {
  if (!videoOverlayEl || !confettiVideoEl) return;

  // Make the overlay visible (you can style it in CSS)
  videoOverlayEl.classList.remove("hidden");

  // Rewind the video to the beginning
  confettiVideoEl.currentTime = 0;

  // Play the video.
  confettiVideoEl.play().catch((err) => {
    console.warn("Video play blocked:", err);
  });

  // Optional: when the video ends, hide the overlay again
  confettiVideoEl.onended = () => {
    videoOverlayEl.classList.add("hidden");
  };
}

// Hide the video overlay and pause the video, called when leaving Results or going back to Lobby
function hideConfettiVideo() {
  if (!videoOverlayEl || !confettiVideoEl) return;

  // Pause the video and reset to the beginning.
  confettiVideoEl.pause();
  confettiVideoEl.currentTime = 0;

  // Hide the overlay so it does not cover the UI.
  videoOverlayEl.classList.add("hidden");
}


// Avatars (character images)
const AVATARS = [
  { id: "cassette",    label: "Cassette Tape",   emoji: "📼" },
  { id: "vinyl",       label: "Vinyl Record",    emoji: "💿" },
  { id: "cd",          label: "CD Disc",         emoji: "📀" },
  { id: "microphone",  label: "Microphone",      emoji: "🎤" },
  { id: "radio",       label: "Radio",           emoji: "📻" },
  { id: "wig",         label: "Colorful Wig",    emoji: "🧑‍🎤" },
  { id: "sunglasses",  label: "Sunglasses",      emoji: "😎" },
  { id: "headphones",  label: "Headphones",      emoji: "🎧" },
  { id: "boombox",     label: "Boombox",         emoji: "📻" },
  { id: "musicNote",   label: "Music Note",      emoji: "🎵" }
];

// Helper: get emoji from avatar id
function emojiForAvatar(id) {
  const found = AVATARS.find(a => a.id === id);
  return found ? found.emoji : "🎵";
}


function shortCategoryCode(category) {
  if (!category) return "GEN";
  const c = category.toLowerCase();
  if (c.includes("pop")) return "POP";
  if (c.includes("80")) return "E80";
  if (c.includes("latin")) return "LAT";
  return category.slice(0, 3).toUpperCase();
}

function randomHex(len) {
  let out = "";
  const chars = "0123456789ABCDEF";
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function pickRandomAdjective() {
  return ROOM_ADJECTIVES[Math.floor(Math.random() * ROOM_ADJECTIVES.length)];
}

// Example: "POP-7F3B9C"
function generateRoomId(category) {
  const code = shortCategoryCode(category);
  const hex = randomHex(6);
  return `${code}-${hex}`;
}

// Example: "Room Neon Pop #4821"
function generateRoomName(category) {
  const adj = pickRandomAdjective();
  const num = Math.floor(1000 + Math.random() * 9000);
  return `Room ${adj} ${category} #${num}`;
}


// Helper Functions - Players

// Auto-name players if they leave the name blank
function getAutoPlayerName(room) {
  const players = room.players || [];
  if (players.length === 0) return "Host";
  return `Player ${players.length}`;
}

// Ensure the current player is in the room's players list. Also make sure we store their chosen avatar
// Returns that player's id (numeric index)
function ensureCurrentPlayerInRoom() {
  const r = currentState.room;
  if (!r.players) r.players = [];

  // Try to find an existing entry by name
  let existing = r.players.find(p => p.name === currentState.player.name);
  if (existing) {
    // Update avatar in case the player changed it
    existing.avatar = currentState.player.avatar;
    currentState.player.id = existing.id;
    return existing.id;
  }

  // If not found, create a new entry at the end
  const newId = r.players.length;
  const newPlayer = {
    id: newId,
    name: currentState.player.name,
    avatar: currentState.player.avatar
  };
  r.players.push(newPlayer);

  // If this is the first player, make them host
  if (r.hostId === null || r.hostId === undefined) {
    r.hostId = newId;
  }

  currentState.player.id = newId;
  return newId;
}


// Helper Functions - Rooms array

// Find a room in the global rooms[] list by its roomId
function findRoomById(roomId) {
  return rooms.find(r => r.roomId === roomId) || null;
}

// Save/overwrite the currentState.room into rooms[], so the lobby "public rooms" list has up-to-date info
function upsertCurrentRoomIntoRooms() {
  const r = currentState.room;
  if (!r.roomId) return;

  const idx = rooms.findIndex(x => x.roomId === r.roomId);
  if (idx === -1) {
    rooms.push(structuredClone(r));
  } else {
    rooms[idx] = structuredClone(r);
  }
}


// DOM References
const screens = {
  splash:  document.getElementById("splashScreen"),
  guide:   document.getElementById("guideScreen"),
  lobby:   document.getElementById("lobbyScreen"),
  round:   document.getElementById("roundScreen"),
  pause:   document.getElementById("pauseScreen"),
  results: document.getElementById("resultsScreen"),
};

// Audio DOM elements: Background music <audio> element (looping)
const bgMusicEl      = document.getElementById("bgMusic");

// Short sound effects <audio> elements
const sfxClickEl     = document.getElementById("sfxClick");
const sfxCorrectEl   = document.getElementById("sfxCorrect");
const sfxWrongEl     = document.getElementById("sfxWrong");

// Triggered music (longer victory song) <audio> element
const musicVictoryEl = document.getElementById("musicVictory");

// Video DOM elements: Overlay div that holds the video (we show/hide this)
const videoOverlayEl = document.getElementById("videoOverlay");
// Actual <video> element that plays the confetti (or other) clip
const confettiVideoEl = document.getElementById("confettiVideo");


// Avatar selection
const avatarChoices = document.getElementById("avatarChoices");

// Splash buttons
const splashPublicBtn     = document.getElementById("splashPublicBtn");
const splashPrivateBtn    = document.getElementById("splashPrivateBtn");
const splashCreateRoomBtn = document.getElementById("splashCreateRoomBtn");

// Lobby fields
const playerNameInput      = document.getElementById("playerName");
const roomNameInput        = document.getElementById("roomNameInput");
const roomPrivacySelect    = document.getElementById("roomPrivacySelect");
const roomPasswordInput    = document.getElementById("roomPasswordInput");
const roomMaxPlayersSelect = document.getElementById("roomMaxPlayersSelect");
const roomCategorySelect   = document.getElementById("roomCategorySelect");
const roomRoundsSelect     = document.getElementById("roomRoundsSelect");
const lobbyError           = document.getElementById("lobbyError");

const roomSettingsBlock = document.getElementById("roomSettingsBlock");
const publicRoomsBlock  = document.getElementById("publicRoomsBlock");
const publicRoomsTable  = document.getElementById("publicRoomsTable");

// Room settings rows (for show/hide)
const privacyRow    = document.getElementById("privacyRow");
const maxPlayersRow = document.getElementById("maxPlayersRow");
const categoryRow   = document.getElementById("categoryRow");
const roundsRow     = document.getElementById("roundsRow");
const passwordRow   = document.getElementById("passwordRow");
passwordRow.style.display = "none"; // default hidden until needed

// Lobby buttons on other screens
const roundLobbyBtn   = document.getElementById("roundLobbyBtn");
const resultsLobbyBtn = document.getElementById("resultsLobbyBtn");


// Round / results DOM
const clueDisplay      = document.getElementById("clueDisplay");
const roomInfo         = document.getElementById("roomInfo");
const guessInput       = document.getElementById("guessInput");
const feedback         = document.getElementById("feedback");
const scoreboard       = document.getElementById("scoreboard");
const resultsRoomInfo  = document.getElementById("resultsRoomInfo");
const resultsBoard     = document.getElementById("resultsBoard");

// Clue submission DOM
const clueTextInput   = document.getElementById("clueTextInput");
const clueSongInput   = document.getElementById("clueSongInput");
const clueSingerInput = document.getElementById("clueSingerInput");
const clueFeedback    = document.getElementById("clueFeedback");

// Buttons
const startGameBtn   = document.getElementById("startGameBtn");
const openGuideBtn   = document.getElementById("openGuideBtn");
const pauseBtn       = document.getElementById("pauseBtn");
const resumeBtn      = document.getElementById("resumeBtn");
const quitToLobbyBtn = document.getElementById("quitToLobbyBtn");
const playAgainBtn   = document.getElementById("playAgainBtn");
const submitGuessBtn = document.getElementById("submitGuessBtn");
const submitClueBtn  = document.getElementById("submitClueBtn");
const gotoLobbyBtn   = document.getElementById("gotoLobbyBtn");


// Render the avatar choices under the name input
// The selected avatar is stored in currentState.player.avatar
function renderAvatarChoices() {
  avatarChoices.innerHTML = "";

  AVATARS.forEach(avatar => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "avatar-choice";
    btn.textContent = avatar.emoji; // simple sample visual
    btn.title = avatar.label;

    // Highlight the currently selected avatar
    if (currentState.player.avatar === avatar.id) {
      btn.style.outline = "2px solid #00ff88";
    }

    btn.addEventListener("click", () => {
      // Update selected avatar
      currentState.player.avatar = avatar.id;

      // Re-render to update highlight
      renderAvatarChoices();
    });

    avatarChoices.appendChild(btn);
  });
}



// Event Listeners

// Splash screen buttons
splashPublicBtn.addEventListener("click", () => {
  // Play a click sound for feedback on button press
  playSfx("click");

  // Try to start background music (user interaction happened)
  startBackgroundMusic();

  // Join an existing public room
  lobbyMode = "joinPublic";
  showScreen("lobby");
});

// Private path: join an existing private room
splashPrivateBtn.addEventListener("click", () => {
  // Play a click sound
  playSfx("click");

  // Start background music
  startBackgroundMusic();

  // Join an existing private room
  lobbyMode = "joinPrivate";
  roomPrivacySelect.value = "private";
  showScreen("lobby");
});

// Create a room (default to public, but user can change)
splashCreateRoomBtn.addEventListener("click", () => {
  // Play a click sound
  playSfx("click");

  // Start background music
  startBackgroundMusic();

  // Create a room (full settings)
  lobbyMode = "create";
  roomPrivacySelect.value = "public";
  passwordRow.style.display = "none";
  showScreen("lobby");
});

// Show/hide password row when privacy dropdown changes
roomPrivacySelect.addEventListener("change", () => {
  const isPrivate = roomPrivacySelect.value === "private";
  passwordRow.style.display = isPrivate ? "block" : "none";
  if (!isPrivate) {
    roomPasswordInput.value = "";
  }
});

// Lobby buttons/listeners
startGameBtn.addEventListener("click", startGame);
openGuideBtn.addEventListener("click", () => {
  playSfx("click");
  showScreen("guide");
});
gotoLobbyBtn.addEventListener("click", () => {
  playSfx("click");
  showScreen("splash");
});

// Round / pause / results
pauseBtn.addEventListener("click", () => showScreen("pause"));
resumeBtn.addEventListener("click", () => showScreen("round"));
quitToLobbyBtn.addEventListener("click", () => { 
  playSfx("click");
  resetGameState(); showScreen("splash"); 
});
playAgainBtn.addEventListener("click", restartGameInSameRoom);

// Guess + clue input
submitGuessBtn.addEventListener("click", submitGuess);
submitClueBtn.addEventListener("click", handleClueSubmit);

// Keyboard shortcut: ENTER to resume from pause
window.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && currentState.session.phase === "pause") {
    showScreen("round");
  }
});

// From guide screen back to splash "Lobby" page
gotoLobbyBtn.addEventListener("click", () => {
  playSfx("click");
  resetGameState();
  showScreen("splash");
});

// From round screen back to "Lobby"
roundLobbyBtn.addEventListener("click", () => {
  playSfx("click");
  resetGameState();
  showScreen("splash");
});

// From results screen back to "Lobby"
resultsLobbyBtn.addEventListener("click", () => {
  playSfx("click");
  resetGameState();
  showScreen("splash");
});

// From pause screen back to splash
  quitToLobbyBtn.addEventListener("click", () => {
    playSfx("click");
    resetGameState();
    showScreen("splash");
  });

// Toast helper
function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 1400);
}


// Screen Management
function showScreen(which) {
  // Hide all screens
  Object.values(screens).forEach(s => s.classList.add("hidden"));

  // Show requested screen
  if (which === "splash")  screens.splash.classList.remove("hidden");
  if (which === "guide")   screens.guide.classList.remove("hidden");
  if (which === "lobby")   screens.lobby.classList.remove("hidden");
  if (which === "round")   screens.round.classList.remove("hidden");
  if (which === "pause")   screens.pause.classList.remove("hidden");
  if (which === "results") screens.results.classList.remove("hidden");

  currentState.session.phase = which;

  if (which === "round") {
    startBackgroundMusic();
    renderRoundUI();
  }  
  // When entering Results
  if (which === "results") {
    stopBackgroundMusic()
    //render the final scores
    renderResults();
    // play a longer victory music track
    playVictoryMusic();
    // Show a confetti video
    showConfettiVideo();
  }
  // When entering Lobby, we can stop victory music and hide the video
  if (which === "lobby")   {
    stopVictoryMusic();
    hideConfettiVideo();
    renderLobby();
  }
  // When going to Splash screen
   if (which === "splash") {
    // stop victory music and hide video
    stopVictoryMusic();
    hideConfettiVideo();
  }
}


// Lobby Rendering

// Fill the lobby view based on the chosen mode
function renderLobby() {
  lobbyError.textContent = "";

  // Always render avatar choices in the lobby
  // so the player can see the available characters.
  renderAvatarChoices();


  lobbyError.textContent = "";

  if (lobbyMode === "create") {
    // Full Room Settings (host can configure everything)
    roomSettingsBlock.style.display = "block";
    publicRoomsBlock.style.display  = "none";

    populateLobbyFromState();

    // Show all advanced settings rows
    privacyRow.style.display    = "block";
    maxPlayersRow.style.display = "block";
    categoryRow.style.display   = "block";
    roundsRow.style.display     = "block";

    // Password row depends on current privacy
    const isPrivate = roomPrivacySelect.value === "private";
    passwordRow.style.display = isPrivate ? "block" : "none";

  } else if (lobbyMode === "joinPrivate") {
    // Simple private join page:
    // Player Name + Room Name + Room password
    roomSettingsBlock.style.display = "block";
    publicRoomsBlock.style.display  = "none";

    // Keep or restore the player name if we already know it
    playerNameInput.value = currentState.player.name || "";

    // For joining, we DO NOT want to reuse the last room name/password.
    // The user should type the target room they want to join.
    roomNameInput.value     = "";
    roomPasswordInput.value = "";

    // Internally, this is always a private room
    roomPrivacySelect.value = "private";

    // Show only Room Name + password rows
    privacyRow.style.display    = "none";  // hide the privacy dropdown
    maxPlayersRow.style.display = "none";
    categoryRow.style.display   = "none";
    roundsRow.style.display     = "none";

    // Always show password row on this screen
    passwordRow.style.display   = "block";
  }
}


// Populate the Room Settings UI from currentState (used for create/private path).
function populateLobbyFromState() {
  const p = currentState.player;
  const r = currentState.room;

  playerNameInput.value = p.name || "";
  roomNameInput.value   = r.roomName || "";
  roomPrivacySelect.value = r.isPrivate ? "private" : "public";
  roomPasswordInput.value = r.password || "";
  roomMaxPlayersSelect.value = String(r.maxPlayers || 4);
  roomCategorySelect.value   = r.category || "Pop";
  roomRoundsSelect.value     = String(r.roundsPlanned || 3);

  const isPrivate = roomPrivacySelect.value === "private";
  passwordRow.style.display = isPrivate ? "block" : "none";
}

// Render the public rooms table from rooms[].
// Only shows public rooms with at least one player.
function renderPublicRoomsTable() {
  const tbody = publicRoomsTable.querySelector("tbody");
  tbody.innerHTML = "";

  const publicRooms = rooms.filter(r => !r.isPrivate && r.players && r.players.length > 0);
  selectedPublicRoomId = null; // reset selection

  publicRooms.forEach(room => {
    const tr = document.createElement("tr");
    tr.dataset.roomId = room.roomId;

    const nameTd = document.createElement("td");
    nameTd.textContent = room.roomName;

    const countTd = document.createElement("td");
    countTd.textContent = `${room.players.length}/${room.maxPlayers}`;

    tr.appendChild(nameTd);
    tr.appendChild(countTd);
    tbody.appendChild(tr);

    // Clicking a row selects that room
    tr.addEventListener("click", () => {
      selectedPublicRoomId = room.roomId;

      // Simple highlight by bold text
      [...tbody.querySelectorAll("tr")].forEach(row => row.style.fontWeight = "normal");
      tr.style.fontWeight = "bold";
    });
  });

  if (publicRooms.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 2;
    td.textContent = "No public rooms with players yet.";
    tr.appendChild(td);
    tbody.appendChild(tr);
  }
}


// Build Room from Lobby (Create/Private path)
function buildRoomFromLobby() {
  const rawName   = roomNameInput.value.trim();
  const privacy   = roomPrivacySelect.value;
  const isPrivate = privacy === "private";
  const pw        = roomPasswordInput.value.trim();
  const maxPlayers = parseInt(roomMaxPlayersSelect.value, 10);
  const category   = roomCategorySelect.value;
  const roundsPlanned = parseInt(roomRoundsSelect.value, 10);

  lobbyError.textContent = "";

  if (isPrivate && !pw) {
    // "wrong" sound for no matching room found
    playSfx("wrong")
    lobbyError.textContent = "Private rooms require a password.";
    return null;
  }
  if (![3, 5, 10, 15].includes(roundsPlanned)) {
    // "wrong" sound for no matching room found
    playSfx("wrong")
    lobbyError.textContent = "Rounds must be 3, 5, 10, or 15.";
    return null;
  }

  const roomName = rawName || generateRoomName(category);
  const roomId   = generateRoomId(category);

  return {
    roomId,
    roomName,
    isPrivate,
    password: isPrivate ? pw : null,
    maxPlayers,
    category,
    roundsPlanned,
    hostId: null,
    players: []
  };
}

// Start Game (Create or Join Public)
function startGame() {

  // Short click sound when starting
  playSfx("click");
  // Decide name, auto if blank
  let name = playerNameInput.value.trim();
  if (!name) {
    name = "Temp"; // will be replaced by getAutoPlayerName()
  }

  if (lobbyMode === "create") {
    // === Create / Private or Public room (host sets full settings) ===
    const roomFromUI = buildRoomFromLobby();
    if (!roomFromUI) return;

    roomFromUI.players = currentState.room.players || [];
    roomFromUI.hostId  = currentState.room.hostId;

    if (name === "Temp") {
      name = getAutoPlayerName(roomFromUI);
    }

    currentState.player.name = name;
    currentState.room = roomFromUI;
    ensureCurrentPlayerInRoom();

  } else if (lobbyMode === "joinPrivate") {
    // === Join existing private room by name + password ===

    const enteredRoomName = roomNameInput.value.trim();
    const enteredPassword = roomPasswordInput.value.trim();

    if (!enteredRoomName || !enteredPassword) {
      // "wrong" sound for no matching room found
      playSfx("wrong")
      lobbyError.textContent = "Room name and password are required to join a private room.";
      return;
    }

    // Find a private room with matching name + password
    const matchingRoom = rooms.find(r =>
      r.isPrivate &&
      r.roomName === enteredRoomName &&
      r.password === enteredPassword
    );

    if (!matchingRoom) {
      // "wrong" sound for no matching room found
      playSfx("wrong")
      lobbyError.textContent = "No matching private room. Check name or password.";
      return;
    }

    // Make a local copy of that room
    currentState.room = structuredClone(matchingRoom);

    // Assign auto-name if user left it blank
    if (name === "Temp") {
      name = getAutoPlayerName(currentState.room);
    }
    currentState.player.name = name;

    // Add player to room and respect max players
    ensureCurrentPlayerInRoom();
    if (currentState.room.players.length > currentState.room.maxPlayers) {
      // "wrong" sound for no matching room found
      playSfx("wrong")
      lobbyError.textContent = "This room is already full.";
      return;
    }

  } else {
    // Join Public path 
    if (!selectedPublicRoomId) {
      // "wrong" sound for no matching room found
      playSfx("wrong")
      lobbyError.textContent = "Please select a public room first.";
      return;
    }
    const roomToJoin = findRoomById(selectedPublicRoomId);
    if (!roomToJoin) {
      // "wrong" sound for no matching room found
      playSfx("wrong")
      lobbyError.textContent = "The selected room no longer exists.";
      return;
    }

    if (name === "Temp") {
      name = getAutoPlayerName(roomToJoin);
    }

    currentState.player.name = name;
    currentState.room = structuredClone(roomToJoin);

    ensureCurrentPlayerInRoom();
    if (currentState.room.players.length > currentState.room.maxPlayers) {
      // "wrong" sound for no matching room found
      playSfx("wrong")
      lobbyError.textContent = "This room is already full.";
      return;
    }
  }

  // From here on, valid room and player inside it, reset per-game progress for this client
  currentState.progress.currentRound  = 1;
  currentState.progress.scores        = [];
  currentState.progress.cluesByRound  = {};
  currentState.progress.currentClue   = { text: "RAIN", mode: "word" };

  // Save room into global rooms[] so other players can see it in the public/private lists
  upsertCurrentRoomIntoRooms();

  showScreen("round");
}


// Round & Guessing
function renderRoundUI() {
  const r = currentState.room;

  clueDisplay.textContent = "CLUE: " + currentState.progress.currentClue.text;

  roomInfo.textContent =
    `${r.roomName} (ID: ${r.roomId}) · ${r.category} · ` +
    `${r.isPrivate ? "Private" : "Public"} · ` +
    `${r.players.length}/${r.maxPlayers} players · ` +
    `Round ${currentState.progress.currentRound}/${r.roundsPlanned}`;

  feedback.textContent = "";
  guessInput.value = "";
  clueFeedback.textContent = "";

  renderScoreboard();
}

// Player's guess (still single-player logic)
function submitGuess() {
  const guess = guessInput.value.toLowerCase().trim();
  if (!guess) {
    feedback.textContent = "Type a guess first 🙂";
    // Soft wrong sound if they try to submit empty
    playSfx("wrong");
    return;
  }

  // Correct answer
  if (guess.includes("umbrella")) {
    feedback.textContent = "✅ Correct! +50 points";
    addPoints(50);
    // Play correct sound effect
    playSfx("correct");

  // Close answer
  } else if (guess.includes("rain")) {
    feedback.textContent = "💡 Close! +20 points";
    addPoints(20);
    // Still a positive sound
    playSfx("correct");

  // Incorrect answer
  } else {
    feedback.textContent = "❌ Not quite.";
    addPoints(0);
    // Play a soft wrong sound (not super annoying)
    playSfx("wrong");
  }
  renderScoreboard();

  // Prototype flow: move to results quickly, or advance to next round
  setTimeout(() => nextStepAfterGuess(), 700);
}

function addPointsToPlayer(playerName, pts) {
  const s = currentState.progress.scores;
  let row = s.find(x => x.player === playerName);
  if (!row) {
    row = { player: playerName, points: 0 };
    s.push(row);
  }
  row.points += pts;
}

// Convenience: add points to the current player
function addPoints(pts) {
  addPointsToPlayer(currentState.player.name || "Player", pts);
}

function renderScoreboard() {
  const s = currentState.progress.scores.slice().sort((a, b) => b.points - a.points);

  // Helper to locate a player's avatar from room.players
  function avatarForPlayerName(name) {
    const p = currentState.room.players.find(p => p.name === name);
    return p ? emojiForAvatar(p.avatar) : "🎵";
  }

  scoreboard.innerHTML = s.map(x => {
    const avatarEmoji = avatarForPlayerName(x.player);
    return `<p>${avatarEmoji} ${x.player}: ${x.points} pts</p>`;
  }).join("");
}

// Move to next round or results
function nextStepAfterGuess() {
  const r = currentState.room;
  const cur = currentState.progress.currentRound;

  if (cur < r.roundsPlanned) {
    currentState.progress.currentRound++;

    // Simple demo set of clues
    const n = currentState.progress.currentRound;
    if (n === 2) currentState.progress.currentClue = { text: "STOP", mode: "word" };
    else if (n === 3) currentState.progress.currentClue = { text: "FIRE", mode: "word" };
    else currentState.progress.currentClue = { text: "LOVE", mode: "word" };

    renderRoundUI();
  } else {
    showScreen("results");
  }
}


// Clue Submission (Penalty Rule)
function handleClueSubmit() {
  // Get current round and room
  const round = currentState.progress.currentRound;
  const r = currentState.room;

  // Ensure player is in room and get their id
  const playerId = ensureCurrentPlayerInRoom();
  const currentPlayerName = currentState.player.name;

  // Get clue inputs
  const clue   = clueTextInput.value.trim();
  const song   = clueSongInput.value.trim();
  const singer = clueSingerInput.value.trim();

  // Save the clue for this round
  if (!currentState.progress.cluesByRound[round]) {
    currentState.progress.cluesByRound[round] = [];
  }

  // Append this player's clue
  currentState.progress.cluesByRound[round].push({
    playerId,
    clue,
    song,
    singer
  });

  const anyEmpty = (!clue || !song || !singer);

  if (anyEmpty) {
    // Penalty: everyone else in the room gets +20 points
    (r.players || []).forEach(p => {
      if (p.id !== playerId) {
        addPointsToPlayer(p.name, 20);
      }
    });
    clueFeedback.textContent =
      "You left something empty. Everyone else in the room gets +20 points.";
  } else {
    clueFeedback.textContent = "✅ Clue saved for this round.";
  }

  renderScoreboard();
}


// Results & Play Again
function renderResults() {
  const r = currentState.room;
  resultsRoomInfo.textContent =
    `${r.roomName} · ${r.category} · ${r.roundsPlanned} rounds`;

  const s = currentState.progress.scores.slice().sort((a, b) => b.points - a.points);

  // Helper to locate a player's avatar from room.players
  function avatarForPlayerName(name) {
    const p = currentState.room.players.find(p => p.name === name);
    return p ? emojiForAvatar(p.avatar) : "🎵";
  }
  // Render the results board
  resultsBoard.innerHTML = s.length
    ? s.map((x, i) => {
        const avatarEmoji = avatarForPlayerName(x.player);
        return `<p>${i + 1}. ${avatarEmoji} ${x.player} — ${x.points} pts</p>`;
      }).join("")
    : "<p>No scores yet.</p>";
}


// Reset everything back to a "no room" state (used on Quit to Lobby)
function resetGameState() {
  // Stop the victory music and hide any video before restarting
  stopVictoryMusic();
  hideConfettiVideo();

  currentState.session.phase = "splash";
  currentState.room = {
    roomId: null,
    roomName: "",
    isPrivate: false,
    password: null,
    maxPlayers: 4,
    category: "Pop",
    roundsPlanned: 3,
    hostId: null,
    players: []
  };
  currentState.progress = {
    currentRound: 1,
    currentClue: { text: "RAIN", mode: "word" },
    cluesByRound: {},
    scores: []
  };
  currentState.player.id = null;
}

// "Play again" for all current players, only resets round progress, not room settings or players
function restartGameInSameRoom() {
  // Stop the victory music and hide any video before restarting
  stopVictoryMusic();
  hideConfettiVideo();

  // Reset gameplay-only progress
  currentState.progress.currentRound  = 1;
  currentState.progress.scores        = [];
  currentState.progress.cluesByRound  = {};
  currentState.progress.currentClue   = { text: "RAIN", mode: "word" };

  // Ensure room stays in global rooms[] for future joins
  upsertCurrentRoomIntoRooms();

  showScreen("round");
}


// Save/Load Integration Hooks

// Build the current state for saving
function buildCurrentStateFromUI() {
  // If we are in the lobby, update state from the form first
  if (currentState.session.phase === "lobby" && lobbyMode === "create") {
    const room = buildRoomFromLobby();
    if (room) currentState.room = room;
    currentState.player.name = playerNameInput.value.trim() || currentState.player.name;
  }
  return currentState;
}

// Restore state and re-render the correct screen.
function hydrateUIFromState(state) {
  currentState = state;

  if (state.session.phase === "lobby") showScreen("lobby");
  else if (state.session.phase === "round") showScreen("round");
  else if (state.session.phase === "pause") showScreen("pause");
  else if (state.session.phase === "results") showScreen("results");
  else if (state.session.phase === "guide") showScreen("guide");
  else showScreen("splash");

  feedback.textContent = "🔁 Loaded previous session!";
}


// Boot

// Start on the splash screen with the lobby question
showScreen("splash");
