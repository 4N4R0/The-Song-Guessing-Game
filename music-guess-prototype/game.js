// Music Guess - Core Game Logic

// List of all rooms created in this browser
let rooms = [];

 
// Current game state
let currentState = {
  // Information about the local player (this browser tab)
  player: {
    id: null,           // numeric index in room.players
    name: "",           
    avatar: "cassette", 
  },

  // Snapshot of the room this player is in
  room: {
    roomId: null,       // unique room id like "POP-7F3B9C"
    roomName: "",       // display name like "Room Neon Pop
    isPrivate: false,   // true if private room / requires password
    password: null,     // password for private rooms
    maxPlayers: 4,      // max number of players allowed
    category: "Pop",    // music category: Pop, 80s, Latin
    roundsPlanned: 3,   // how many rounds the room will play
    hostId: null,       // numeric id of host in players array
    players: [],        // list of {id, name, avatar}
  },

  // Which screen/phase the UI is currently showing
  session: {
    phase: "splash",    // "splash" | "lobby" | "guide" | "clueEntry" | "waiting" | "round" | "review" | "pause" | "results"
  },

  // Progress data across the game/room
  progress: {
    currentRound: 1,            // current round number
    currentClueIndex: 0,        // current clue index in this round
    currentRoundClues: [],      // list of clues for the current round
    guessesByClue: {},          // map: clueIndex -> [ guesses ]
    scores: [],                 // scoreboard: [{ player, points }]
  },
};

// Lobby mode decides which view is inside lobbyScreen
// "create"       => host creating a new room
// "joinPublic"   => player joining a public room
// "joinPrivate"  => player joining an existing private room
let lobbyMode = "create";

// Which public room row is currently selected in the table
let selectedPublicRoomId = null;


 
// Helper constants & functions
 

// List of adjectives used for random room names
const ROOM_ADJECTIVES = [
  "Neon", "Retro", "Electric", "Cosmic", "Disco", "Turbo",
  "Funky", "Groovy", "Vibrant", "Luminous", "Dynamic",
  "Radiant", "Sonic", "Harmonic", "Melodic", "Rhythmic",
  "Epic", "Chill", "Lively", "Vivid"
];

// Avatar definitions (character images represented by emoji)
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
  { id: "musicNote",   label: "Music Note",      emoji: "🎵" },
];

// Convert category into a short code like "POP" or "E80"
function shortCategoryCode(category) {
  if (!category) return "GEN";
  const c = category.toLowerCase();
  if (c.includes("pop"))   return "POP";
  if (c.includes("80"))    return "E80";
  if (c.includes("latin")) return "LAT";
  return category.slice(0, 3).toUpperCase();
}

// Generate a random hex string of given length (used in room IDs)
function randomHex(len) {
  let out = "";
  const chars = "0123456789ABCDEF";
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

// Pick a random adjective from ROOM_ADJECTIVES
function pickRandomAdjective() {
  return ROOM_ADJECTIVES[Math.floor(Math.random() * ROOM_ADJECTIVES.length)];
}

// Example room id: "POP-7F3B9C"
function generateRoomId(category) {
  const code = shortCategoryCode(category);
  const hex  = randomHex(6);
  return `${code}-${hex}`;
}

// Example room name: "Room Neon Pop #4821"
function generateRoomName(category) {
  const adj = pickRandomAdjective();
  const num = Math.floor(1000 + Math.random() * 9000);
  return `Room ${adj} ${category} #${num}`;
}

// Find emoji for an avatar id; fallback note if not found
function emojiForAvatar(id) {
  const found = AVATARS.find(a => a.id === id);
  return found ? found.emoji : "🎵";
}

// Auto-name players when they leave the name empty
function getAutoPlayerName(room) {
  const players = room.players || [];
  if (players.length === 0) return "Host";
  return `Player ${players.length}`;
}

// Ensure local player is inside currentState.room.players
// Returns the player's numeric id (index in room.players array)
function ensureCurrentPlayerInRoom() {
  const r = currentState.room;
  if (!r.players) r.players = [];

  // Try to find existing player by name
  let existing = r.players.find(p => p.name === currentState.player.name);
  if (existing) {
    // Update avatar if player changed it
    existing.avatar = currentState.player.avatar;
    currentState.player.id = existing.id;
    return existing.id;
  }

  // If not found, create a new player entry
  const newId = r.players.length;
  const newPlayer = {
    id: newId,
    name: currentState.player.name,
    avatar: currentState.player.avatar,
  };
  r.players.push(newPlayer);

  // If this is first player in the room, make them host
  if (r.hostId === null || r.hostId === undefined) {
    r.hostId = newId;
  }

  currentState.player.id = newId;
  return newId;
}

// Find a room in global rooms[] by its roomId
function findRoomById(roomId) {
  return rooms.find(r => r.roomId === roomId) || null;
}

// Insert or update currentState.room into global rooms[]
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

 
// DOM references
 

// Screen containers
const screens = {
  splash:    document.getElementById("splashScreen"),
  guide:     document.getElementById("guideScreen"),
  lobby:     document.getElementById("lobbyScreen"),
  clueEntry: document.getElementById("clueEntryScreen"),
  waiting:   document.getElementById("waitingScreen"),
  round:     document.getElementById("roundScreen"),
  review:    document.getElementById("reviewScreen"),
  pause:     document.getElementById("pauseScreen"),
  results:   document.getElementById("resultsScreen"),
};

// Avatar selection container
const avatarChoices = document.getElementById("avatarChoices");

// Splash screen buttons
const splashPublicBtn     = document.getElementById("splashPublicBtn");
const splashPrivateBtn    = document.getElementById("splashPrivateBtn");
const splashCreateRoomBtn = document.getElementById("splashCreateRoomBtn");

// Lobby inputs and blocks
const playerNameInput      = document.getElementById("playerName");
const roomNameInput        = document.getElementById("roomNameInput");
const roomPrivacySelect    = document.getElementById("roomPrivacySelect");
const roomPasswordInput    = document.getElementById("roomPasswordInput");
const roomMaxPlayersSelect = document.getElementById("roomMaxPlayersSelect");
const roomCategorySelect   = document.getElementById("roomCategorySelect");
const roomRoundsSelect     = document.getElementById("roomRoundsSelect");
const roomSettingsBlock    = document.getElementById("roomSettingsBlock");
const publicRoomsBlock     = document.getElementById("publicRoomsBlock");
const publicRoomsTable     = document.getElementById("publicRoomsTable");
const lobbyError           = document.getElementById("lobbyError");

// Rows show/hide depending on lobby mode
const privacyRow    = document.getElementById("privacyRow");
const maxPlayersRow = document.getElementById("maxPlayersRow");
const categoryRow   = document.getElementById("categoryRow");
const roundsRow     = document.getElementById("roundsRow");
const passwordRow   = document.getElementById("passwordRow");

// Lobby buttons
const startGameBtn  = document.getElementById("startGameBtn");
const openGuideBtn  = document.getElementById("openGuideBtn");
const gotoLobbyBtn  = document.getElementById("gotoLobbyBtn");   // from guide back to splash

// Round screen elements
const clueDisplay    = document.getElementById("clueDisplay");
const roomInfo       = document.getElementById("roomInfo");
const guessSongInput = document.getElementById("guessSongInput");
const guessSingerInput = document.getElementById("guessSingerInput");
const feedback       = document.getElementById("feedback");
const scoreboard     = document.getElementById("scoreboard");

// Pause & results
const pauseBtn        = document.getElementById("pauseBtn");
const resumeBtn       = document.getElementById("resumeBtn");
const quitToLobbyBtn  = document.getElementById("quitToLobbyBtn");
const resultsRoomInfo = document.getElementById("resultsRoomInfo");
const resultsBoard    = document.getElementById("resultsBoard");
const resultsLobbyBtn = document.getElementById("resultsLobbyBtn");
const playAgainBtn    = document.getElementById("playAgainBtn");

// “Lobby” button inside round screen (note: HTML uses same id as lobby)
const roundLobbyBtn = document.getElementById("roundLobbyBtn");

// Clue entry elements
const clueRoundLabel  = document.getElementById("clueRoundLabel");
const cluePlayerLabel = document.getElementById("cluePlayerLabel");
const clueTextInput   = document.getElementById("clueTextInput");
const clueSongInput   = document.getElementById("clueSongInput");
const clueSingerInput = document.getElementById("clueSingerInput");
const clueFeedback    = document.getElementById("clueFeedback");
const submitClueBtn   = document.getElementById("submitClueBtn");
const clueLobbyBtn    = document.getElementById("clueLobbyBtn");

// Waiting screen elements
const waitingPlayersContainer = document.getElementById("waitingPlayersContainer");
const waitingHint             = document.getElementById("waitingHint");
const waitingStartBtn         = document.getElementById("waitingStartBtn");
const debugAddP2Btn           = document.getElementById("debugAddP2Btn");

// Review screen elements
const reviewClueLabel        = document.getElementById("reviewClueLabel");
const reviewGuessesContainer = document.getElementById("reviewGuessesContainer");
const reviewRoleHint         = document.getElementById("reviewRoleHint");
const reviewNextClueBtn      = document.getElementById("reviewNextClueBtn");
const reviewLobbyBtn         = document.getElementById("reviewLobbyBtn");

// Audio elements
const bgMusicEl      = document.getElementById("bgMusic");
const sfxClickEl     = document.getElementById("sfxClick");
const sfxCorrectEl   = document.getElementById("sfxCorrect");
const sfxWrongEl     = document.getElementById("sfxWrong");
const musicVictoryEl = document.getElementById("musicVictory");

// Video elements
const videoOverlayEl  = document.getElementById("videoOverlay");
const confettiVideoEl = document.getElementById("confettiVideo");

// Toast (small popup message)
const toastEl = document.getElementById("toast");

 
// Audio / Video helpers
 

// Track whether background music started once already
let bgMusicStarted = false;

// Start or resume looping background music
function startBackgroundMusic() {
  if (!bgMusicEl) return;
  bgMusicEl.volume = 0.25;
  const playPromise = bgMusicEl.play();
  if (playPromise !== undefined) {
    playPromise
      .then(() => {
        bgMusicStarted = true;
      })
      .catch(err => {
        console.warn("Background music play blocked:", err);
      });
  }
}

// Pause background music
function stopBackgroundMusic() {
  if (!bgMusicEl) return;
  bgMusicEl.pause();
}

// Play short SFX by type: "click" | "correct" | "wrong"
function playSfx(type) {
  let el = null;
  if (type === "click")   el = sfxClickEl;
  if (type === "correct") el = sfxCorrectEl;
  if (type === "wrong")   el = sfxWrongEl;
  if (!el) return;
  el.currentTime = 0;
  el.play().catch(err => {
    console.warn("SFX play blocked:", err);
  });
}

// Play long “victory” track for results screen
function playVictoryMusic() {
  stopBackgroundMusic();
  if (!musicVictoryEl) return;
  musicVictoryEl.volume = 0.4;
  musicVictoryEl.currentTime = 0;
  musicVictoryEl.play().catch(err => {
    console.warn("Victory music play blocked:", err);
  });
}

// Stop victory music
function stopVictoryMusic() {
  if (!musicVictoryEl) return;
  musicVictoryEl.pause();
}

// Show confetti video overlay
function showConfettiVideo() {
  if (!videoOverlayEl || !confettiVideoEl) return;
  videoOverlayEl.classList.remove("hidden");
  confettiVideoEl.currentTime = 0;
  confettiVideoEl.play().catch(err => {
    console.warn("Video play blocked:", err);
  });
  confettiVideoEl.onended = () => {
    videoOverlayEl.classList.add("hidden");
  };
}

// Hide confetti overlay
function hideConfettiVideo() {
  if (!videoOverlayEl || !confettiVideoEl) return;
  confettiVideoEl.pause();
  confettiVideoEl.currentTime = 0;
  videoOverlayEl.classList.add("hidden");
}

 
// UI helpers
 

// Simple toast message
function toast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.remove("hidden");
  setTimeout(() => toastEl.classList.add("hidden"), 1400);
}

// Render avatar choices in the lobby
function renderAvatarChoices() {
  // Clear old buttons
  avatarChoices.innerHTML = "";

  // Create one button per avatar
  AVATARS.forEach(avatar => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "avatar-choice";
    btn.textContent = avatar.emoji;
    btn.title = avatar.label;

    // If this avatar is selected, highlight border
    if (currentState.player.avatar === avatar.id) {
      btn.style.outline = "2px solid #00ff88";
    }

    // On click, set avatar and re-render to update highlight
    btn.addEventListener("click", () => {
      currentState.player.avatar = avatar.id;
      renderAvatarChoices();
    });
    
    avatarChoices.appendChild(btn);
  });
}

 
// Screen management
 

function showScreen(which) {
  // Hide all screens
  Object.values(screens).forEach(s => s.classList.add("hidden"));

  // Show only the requested one
  if (which === "splash")    screens.splash.classList.remove("hidden");
  if (which === "guide")     screens.guide.classList.remove("hidden");
  if (which === "lobby")     screens.lobby.classList.remove("hidden");
  if (which === "clueEntry") screens.clueEntry.classList.remove("hidden");
  if (which === "waiting")   screens.waiting.classList.remove("hidden");
  if (which === "round")     screens.round.classList.remove("hidden");
  if (which === "review")    screens.review.classList.remove("hidden");
  if (which === "pause")     screens.pause.classList.remove("hidden");
  if (which === "results")   screens.results.classList.remove("hidden");

  // Remember current phase (for save/load)
  currentState.session.phase = which;

  // When entering lobby, render it
  if (which === "lobby") {
    stopVictoryMusic();
    hideConfettiVideo();
    renderLobby();
  }

  // When entering clue entry, render labels & clear inputs
  if (which === "clueEntry") {
    renderClueEntryUI();
  }

  // When entering waiting, render players
  if (which === "waiting") {
    renderWaitingScreen();
  }

  // When entering guess screen, render current clue & scoreboard
  if (which === "round") {
    startBackgroundMusic();
    renderGuessUIForCurrentClue();
    renderScoreboard();
  }

  // When entering review, render guesses for current clue
  if (which === "review") {
    renderReviewForCurrentClue();
  }

  // When entering results
  if (which === "results") {
    stopBackgroundMusic();
    renderResults();
    playVictoryMusic();
    showConfettiVideo();
  }

  // When entering splash, make sure victory stuff is off
  if (which === "splash") {
    stopVictoryMusic();
    hideConfettiVideo();
  }
}

 
// Lobby rendering & room logic
 

// Populate lobby view based on lobbyMode
function renderLobby() {
  // Clear error message
  lobbyError.textContent = "";

  // Always show avatars
  renderAvatarChoices();

  // Switch UI between create / joinPrivate / joinPublic
  if (lobbyMode === "create") {
    // Show room settings, hide public rooms table
    roomSettingsBlock.style.display = "block";
    publicRoomsBlock.style.display  = "none";

    // Fill fields from state
    populateLobbyFromState();

    // Show all settings rows
    privacyRow.style.display    = "block";
    maxPlayersRow.style.display = "block";
    categoryRow.style.display   = "block";
    roundsRow.style.display     = "block";

    // Show or hide password row based on privacy
    const isPrivate = roomPrivacySelect.value === "private";
    passwordRow.style.display = isPrivate ? "block" : "none";

  } else if (lobbyMode === "joinPrivate") {
    // Join private room: only show name + room + password
    roomSettingsBlock.style.display = "block";
    publicRoomsBlock.style.display  = "none";

    playerNameInput.value = currentState.player.name || "";
    roomNameInput.value   = "";
    roomPasswordInput.value = "";

    roomPrivacySelect.value = "private";

    privacyRow.style.display    = "none";
    maxPlayersRow.style.display = "none";
    categoryRow.style.display   = "none";
    roundsRow.style.display     = "none";
    passwordRow.style.display   = "block";

  } else if (lobbyMode === "joinPublic") {
    // Join public room: show table of rooms, hide settings
    roomSettingsBlock.style.display = "none";
    publicRoomsBlock.style.display  = "block";

    renderPublicRoomsTable();
  }
}

// Fill the room settings inputs from currentState
function populateLobbyFromState() {
  const p = currentState.player;
  const r = currentState.room;

  playerNameInput.value      = p.name || "";
  roomNameInput.value        = r.roomName || "";
  roomPrivacySelect.value    = r.isPrivate ? "private" : "public";
  roomPasswordInput.value    = r.password || "";
  roomMaxPlayersSelect.value = String(r.maxPlayers || 4);
  roomCategorySelect.value   = r.category || "Pop";
  roomRoundsSelect.value     = String(r.roundsPlanned || 3);

  const isPrivate = roomPrivacySelect.value === "private";
  passwordRow.style.display = isPrivate ? "block" : "none";
}

// Render table of public rooms (only those with players)
function renderPublicRoomsTable() {
  const tbody = publicRoomsTable.querySelector("tbody");
  tbody.innerHTML = "";

  const publicRooms = rooms.filter(r => !r.isPrivate && r.players && r.players.length > 0);
  selectedPublicRoomId = null;

  if (publicRooms.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 2;
    td.textContent = "No public rooms with players yet.";
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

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

    tr.addEventListener("click", () => {
      selectedPublicRoomId = room.roomId;
      // highlight selection
      [...tbody.querySelectorAll("tr")].forEach(row => row.style.fontWeight = "normal");
      tr.style.fontWeight = "bold";
    });
  });
}

// Build a room object from lobby form (for create)
function buildRoomFromLobby() {
  const rawName    = roomNameInput.value.trim();
  const privacy    = roomPrivacySelect.value;
  const isPrivate  = privacy === "private";
  const pw         = roomPasswordInput.value.trim();
  const maxPlayers = parseInt(roomMaxPlayersSelect.value, 10);
  const category   = roomCategorySelect.value;
  const rounds     = parseInt(roomRoundsSelect.value, 10);

  lobbyError.textContent = "";

  // Validate private password
  if (isPrivate && !pw) {
    playSfx("wrong");
    lobbyError.textContent = "Private rooms require a password.";
    return null;
  }

  // Validate rounds
  if (![3, 5, 10, 15].includes(rounds)) {
    playSfx("wrong");
    lobbyError.textContent = "Rounds must be 3, 5, 10, or 15.";
    return null;
  }

  // Generate default room name/id
  const roomName = rawName || generateRoomName(category);
  const roomId   = generateRoomId(category);

  return {
    roomId,
    roomName,
    isPrivate,
    password: isPrivate ? pw : null,
    maxPlayers,
    category,
    roundsPlanned: rounds,
    hostId: null,
    players: [],
  };
}

// Start game from the lobby (create / join public / join private)
function startGame() {
  playSfx("click");

  // Use typed name or temporary placeholder
  let name = playerNameInput.value.trim() || "Temp";

  if (lobbyMode === "create") {
    // Host creates a new room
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
    // Player joins an existing private room
    const enteredRoomName = roomNameInput.value.trim();
    const enteredPassword = roomPasswordInput.value.trim();

    if (!enteredRoomName || !enteredPassword) {
      playSfx("wrong");
      lobbyError.textContent = "Room name and password are required.";
      return;
    }

    const matchingRoom = rooms.find(r =>
      r.isPrivate &&
      r.roomName === enteredRoomName &&
      r.password === enteredPassword
    );

    if (!matchingRoom) {
      playSfx("wrong");
      lobbyError.textContent = "No matching private room. Check name/password.";
      return;
    }

    currentState.room = structuredClone(matchingRoom);

    if (name === "Temp") {
      name = getAutoPlayerName(currentState.room);
    }
    currentState.player.name = name;

    ensureCurrentPlayerInRoom();
    if (currentState.room.players.length > currentState.room.maxPlayers) {
      playSfx("wrong");
      lobbyError.textContent = "This room is already full.";
      return;
    }

  } else if (lobbyMode === "joinPublic") {
    // Join a public room from the table
    if (!selectedPublicRoomId) {
      playSfx("wrong");
      lobbyError.textContent = "Please select a public room first.";
      return;
    }

    const roomToJoin = findRoomById(selectedPublicRoomId);
    if (!roomToJoin) {
      playSfx("wrong");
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
      playSfx("wrong");
      lobbyError.textContent = "This room is already full.";
      return;
    }
  }

  // Initialize progress for a fresh game
  currentState.progress.currentRound      = 1;
  currentState.progress.currentClueIndex  = 0;
  currentState.progress.currentRoundClues = [];
  currentState.progress.guessesByClue     = {};
  currentState.progress.scores            = [];

  // Save/refresh this room into global list
  upsertCurrentRoomIntoRooms();

  // Move to clue entry screen for the host / player
  showScreen("clueEntry");
}

 
// Clue Entry
 

// Render clue entry labels and clear inputs
function renderClueEntryUI() {
  clueRoundLabel.textContent  = `Round ${currentState.progress.currentRound}`;
  cluePlayerLabel.textContent = `Player: ${currentState.player.name || "Player"}`;
  clueTextInput.value         = "";
  clueSongInput.value         = "";
  clueSingerInput.value       = "";
  clueFeedback.textContent    = "";
}

// Handle "Save my clue"
function handleClueSubmit() {
  const roundNumber = currentState.progress.currentRound;

  const clue   = clueTextInput.value.trim();
  const song   = clueSongInput.value.trim();
  const singer = clueSingerInput.value.trim();

  if (!clue || !song || !singer) {
    clueFeedback.textContent = "Please fill clue, song, and singer.";
    return;
  }

  const playerId = ensureCurrentPlayerInRoom();

  // Save the clue into currentRoundClues[]
  if (!currentState.progress.currentRoundClues) {
    currentState.progress.currentRoundClues = [];
  }

  currentState.progress.currentRoundClues.push({
    round: roundNumber,
    playerId,
    clueText: clue,
    correctSong: song,
    correctSinger: singer,
  });

  clueTextInput.value   = "";
  clueSongInput.value   = "";
  clueSingerInput.value = "";

  clueFeedback.textContent = "✅ Your clue was saved for this round!";

  // After brief delay, go to waiting
  setTimeout(() => {
    showScreen("waiting");
  }, 800);
}

 
// Waiting Screen & Start Guessing
 

// Debug: add fake Player 2 and their clue
function debugAddFakePlayerAndClue() {
  const room = currentState.room;

  if (!room.players) {
    room.players = [];
  }

  let p2 = room.players.find(p => p.name === "Player 2");
  if (!p2) {
    p2 = {
      id: room.players.length,
      name: "Player 2",
      avatar: "microphone",
    };
    room.players.push(p2);
  }

  if (!currentState.progress.currentRoundClues) {
    currentState.progress.currentRoundClues = [];
  }

  const roundNum = currentState.progress.currentRound;
  const hasP2Clue = currentState.progress.currentRoundClues.some(
    c => c.playerId === p2.id && c.round === roundNum
  );

  if (!hasP2Clue) {
    currentState.progress.currentRoundClues.push({
      round: roundNum,
      playerId: p2.id,
      clueText: "Sun",
      correctSong: "Here Comes the Sun",
      correctSinger: "The Beatles",
    });
  }

  console.log("DEBUG: fake P2 + clue", room.players, currentState.progress.currentRoundClues);
}

// Render the waiting screen
function renderWaitingScreen() {
  waitingPlayersContainer.innerHTML = "";

  const room        = currentState.room;
  const localId     = currentState.player.id;
  const localIsHost = (room.hostId === localId);

  if (!room.players || room.players.length === 0) {
    waitingPlayersContainer.innerHTML = "<p>No players in the room yet.</p>";
  } else {
    room.players.forEach(p => {
      const div = document.createElement("div");
      const avatarEmoji = emojiForAvatar(p.avatar);
      div.textContent = `${avatarEmoji} ${p.name} — clue submitted`;
      waitingPlayersContainer.appendChild(div);
    });
  }

  if (localIsHost) {
    waitingHint.textContent =
      "You are the host. When everyone has submitted, click 'Start Guessing' to begin.";
    waitingStartBtn.style.display = "inline-block";
    waitingStartBtn.disabled      = false;
  } else {
    waitingHint.textContent = "Waiting for the host to start the guessing round...";
    waitingStartBtn.style.display = "none";
  }
}

 
// Guessing & scoring
 

// Add points to a specific player by name
function addPointsToPlayer(playerName, pts) {
  const s = currentState.progress.scores;
  let row = s.find(x => x.player === playerName);
  if (!row) {
    row = { player: playerName, points: 0 };
    s.push(row);
  }
  row.points += pts;
}

// Render scoreboard based on scores[]
function renderScoreboard() {
  const s = currentState.progress.scores.slice().sort((a, b) => b.points - a.points);

  function avatarForPlayerName(name) {
    const p = currentState.room.players.find(p => p.name === name);
    return p ? emojiForAvatar(p.avatar) : "🎵";
  }

  scoreboard.innerHTML = s.length
    ? s.map(x => {
        const avatarEmoji = avatarForPlayerName(x.player);
        return `<p>${avatarEmoji} ${x.player}: ${x.points} pts</p>`;
      }).join("")
    : "<p>No scores yet.</p>";
}

// Render guess UI for current clue
function renderGuessUIForCurrentClue() {
  const clues     = currentState.progress.currentRoundClues;
  const clueIndex = currentState.progress.currentClueIndex;
  const room      = currentState.room;

  if (!clues || clues.length === 0) {
    clueDisplay.textContent = "CLUE: (no clues yet)";
    roomInfo.textContent    = "";
    return;
  }

  const clueObj = clues[clueIndex];

  clueDisplay.textContent = `CLUE: ${clueObj.clueText}`;
  roomInfo.textContent =
    `${room.roomName} · Round ${currentState.progress.currentRound} · ` +
    `Clue ${clueIndex + 1} of ${clues.length}`;

  feedback.textContent      = "";
  guessSongInput.value      = "";
  guessSingerInput.value    = "";
}

// Handle guess submission for current clue
function handleGuessSubmit() {
  const clues = currentState.progress.currentRoundClues;
  const clueIndex = currentState.progress.currentClueIndex;

  // Validate presence of clues
  if (!clues || clues.length === 0) {
    feedback.textContent = "No clues available yet.";
    return;
  }

  const clueObj = clues[clueIndex];

  const songGuess   = guessSongInput.value.trim();
  const singerGuess = guessSingerInput.value.trim();

  // Validate inputs
  if (!songGuess || !singerGuess) {
    feedback.textContent = "Please enter both song and singer/band.";
    return;
  }

  const playerId   = ensureCurrentPlayerInRoom();
  const playerName = currentState.player.name || "Player";

  // Record the guess
  if (!currentState.progress.guessesByClue) {
    currentState.progress.guessesByClue = {};
  }
  // Ensure array exists for this clue index
  if (!currentState.progress.guessesByClue[clueIndex]) {
    currentState.progress.guessesByClue[clueIndex] = [];
  }

  currentState.progress.guessesByClue[clueIndex].push({
    playerId,
    playerName,
    songGuess,
    singerGuess,
    bonusAwarded: 0,
  });

  guessSongInput.value   = "";
  guessSingerInput.value = "";

  const correctSong   = clueObj.correctSong.toLowerCase();
  const correctSinger = clueObj.correctSinger.toLowerCase();
  const songMatch     = songGuess.toLowerCase()   === correctSong;
  const singerMatch   = singerGuess.toLowerCase() === correctSinger;

  if (songMatch && singerMatch) {
    feedback.textContent = "✅ Perfect match! +50 points";
    playSfx("correct");
    addPointsToPlayer(playerName, 50);
  } else if (songMatch || singerMatch) {
    feedback.textContent = "💡 Partially correct! +20 points";
    playSfx("correct");
    addPointsToPlayer(playerName, 20);
  } else {
    feedback.textContent = "❌ Not correct this time.";
    playSfx("wrong");
    addPointsToPlayer(playerName, 0);
  }

  renderScoreboard();

  setTimeout(() => {
    showScreen("review");
  }, 1000);
}

 
// Review & next clue / results
 
// Render review of guesses for current clue
function renderReviewForCurrentClue() {
  const clues     = currentState.progress.currentRoundClues;
  const guessesBy = currentState.progress.guessesByClue;
  const clueIndex = currentState.progress.currentClueIndex;
  const playerId  = currentState.player.id;

  if (!clues || clues.length === 0) {
    reviewClueLabel.textContent = "No clues to review.";
    reviewGuessesContainer.innerHTML = "";
    reviewRoleHint.textContent = "";
    return;
  }

  const clueObj = clues[clueIndex];
  reviewClueLabel.textContent = `Clue: ${clueObj.clueText} (Correct: ${clueObj.correctSong} – ${clueObj.correctSinger})`;

  const guesses = (guessesBy && guessesBy[clueIndex]) ? guessesBy[clueIndex] : [];
  reviewGuessesContainer.innerHTML = "";

  // Render each guess for the current clue
  guesses.forEach(g => {
    const row = document.createElement("div");
    row.className = "review-guess-row";

    const playerObj   = currentState.room.players.find(p => p.id === g.playerId);
    const avatarEmoji = playerObj ? emojiForAvatar(playerObj.avatar) : "🎵";

    const text = document.createElement("span");
    text.textContent = `${avatarEmoji} ${g.playerName}: "${g.songGuess}" by "${g.singerGuess}"`;
    row.appendChild(text);

    // Show bonus button if current player wrote the clue
    if (clueObj.playerId === playerId) {
      const bonusBtn = document.createElement("button");
      bonusBtn.textContent = "+20 bonus";
      bonusBtn.addEventListener("click", () => {
        addPointsToPlayer(g.playerName, 20);
        g.bonusAwarded += 20;
        bonusBtn.disabled = true;
        bonusBtn.textContent = "Bonus given";
        renderScoreboard();
      });
      row.appendChild(bonusBtn);
    } else {
      const voteHint = document.createElement("span");
      voteHint.textContent = " (In full game: vote ✅ / ❌)";
      row.appendChild(voteHint);
    }

    reviewGuessesContainer.appendChild(row);
  });

  // Show role-specific hint
  if (clueObj.playerId === playerId) {
    reviewRoleHint.textContent =
      "You wrote this clue. You can award +20 bonus points for smart/funny answers.";
  } else {
    reviewRoleHint.textContent =
      "In the full multiplayer version, you would vote ✅ or ❌ on these guesses.";
  }
}

// Move to the next clue in this round or finish the game
function goToNextClueInRound() {
  const clues = currentState.progress.currentRoundClues;
  let index   = currentState.progress.currentClueIndex;

  if (!clues || clues.length === 0) {
    showScreen("results");
    return;
  }

  if (index + 1 < clues.length) {
    currentState.progress.currentClueIndex++;
    showScreen("round");
  } else {
    // End of clues for this prototype → go to results
    showScreen("results");
  }
}

 
// Results & reset
 
// Render results screen
function renderResults() {
  const r = currentState.room;
  resultsRoomInfo.textContent =
    `${r.roomName} · ${r.category} · ${r.roundsPlanned} rounds`;

  const s = currentState.progress.scores.slice().sort((a, b) => b.points - a.points);

  // Helper to get avatar emoji for player name
  function avatarForPlayerName(name) {
    const p = currentState.room.players.find(p => p.name === name);
    return p ? emojiForAvatar(p.avatar) : "🎵";
  }

  resultsBoard.innerHTML = s.length
    ? s.map((x, i) => {
        const avatarEmoji = avatarForPlayerName(x.player);
        return `<p>${i + 1}. ${avatarEmoji} ${x.player} — ${x.points} pts</p>`;
      }).join("")
    : "<p>No scores yet.</p>";
}

// Reset state to "no room" and splash
function resetGameState() {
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
    players: [],
  };
  currentState.progress = {
    currentRound: 1,
    currentClueIndex: 0,
    currentRoundClues: [],
    guessesByClue: {},
    scores: [],
  };
  currentState.player.id = null;
}

// Play again in same room (keep players & room settings)
function restartGameInSameRoom() {
  stopVictoryMusic();
  hideConfettiVideo();

  currentState.progress.currentRound      = 1;
  currentState.progress.currentClueIndex  = 0;
  currentState.progress.currentRoundClues = [];
  currentState.progress.guessesByClue     = {};
  currentState.progress.scores            = [];

  upsertCurrentRoomIntoRooms();

  showScreen("clueEntry");
}

 
// Save / Load hooks (for saveLoad.js)
 

// Build state object for saving (saveLoad.js will call this)
function buildCurrentStateFromUI() {
  if (currentState.session.phase === "lobby" && lobbyMode === "create") {
    const room = buildRoomFromLobby();
    if (room) currentState.room = room;
    currentState.player.name = playerNameInput.value.trim() || currentState.player.name;
  }
  return currentState;
}

// Restore state object and re-render
function hydrateUIFromState(state) {
  currentState = state;

  if (state.session.phase === "lobby")    showScreen("lobby");
  else if (state.session.phase === "round")   showScreen("round");
  else if (state.session.phase === "pause")   showScreen("pause");
  else if (state.session.phase === "results") showScreen("results");
  else if (state.session.phase === "guide")   showScreen("guide");
  else if (state.session.phase === "clueEntry") showScreen("clueEntry");
  else if (state.session.phase === "waiting") showScreen("waiting");
  else showScreen("splash");

  toast("🔁 Loaded previous session!");
}

 
// Event listeners
 

// Splash button: join public
splashPublicBtn.addEventListener("click", () => {
  playSfx("click");
  startBackgroundMusic();
  lobbyMode = "joinPublic";
  showScreen("lobby");
});

// Splash button: join private
splashPrivateBtn.addEventListener("click", () => {
  playSfx("click");
  startBackgroundMusic();
  lobbyMode = "joinPrivate";
  showScreen("lobby");
});

// Splash button: create room
splashCreateRoomBtn.addEventListener("click", () => {
  playSfx("click");
  startBackgroundMusic();
  lobbyMode = "create";
  roomPrivacySelect.value = "public";
  passwordRow.style.display = "none";
  showScreen("lobby");
});

// Privacy dropdown: show/hide password row
roomPrivacySelect.addEventListener("change", () => {
  const isPrivate = roomPrivacySelect.value === "private";
  passwordRow.style.display = isPrivate ? "block" : "none";
  if (!isPrivate) roomPasswordInput.value = "";
});

// Lobby buttons
startGameBtn.addEventListener("click", startGame);
openGuideBtn.addEventListener("click", () => {
  playSfx("click");
  showScreen("guide");
});

// From guide back to splash
gotoLobbyBtn.addEventListener("click", () => {
  playSfx("click");
  resetGameState();
  showScreen("splash");
});

// Pause, resume, quit
pauseBtn.addEventListener("click", () => showScreen("pause"));
resumeBtn.addEventListener("click", () => showScreen("round"));
quitToLobbyBtn.addEventListener("click", () => {
  playSfx("click");
  resetGameState();
  showScreen("splash");
});

// Round screen "Lobby" button (same behavior)
roundLobbyBtn.addEventListener("click", () => {
  playSfx("click");
  resetGameState();
  showScreen("splash");
});

// Results screen buttons
resultsLobbyBtn.addEventListener("click", () => {
  playSfx("click");
  resetGameState();
  showScreen("splash");
});
playAgainBtn.addEventListener("click", restartGameInSameRoom);

// Clue entry: save + lobby
submitClueBtn.addEventListener("click", handleClueSubmit);
clueLobbyBtn.addEventListener("click", () => {
  resetGameState();
  showScreen("splash");
});

// Guess screen: submit guess
submitGuessBtn.addEventListener("click", handleGuessSubmit);

// Review screen: next clue + lobby
reviewNextClueBtn.addEventListener("click", goToNextClueInRound);
reviewLobbyBtn.addEventListener("click", () => {
  resetGameState();
  showScreen("splash");
});

// Waiting screen: host starts guessing
waitingStartBtn.addEventListener("click", () => {
  console.log("✅ waitingStartBtn clicked");
  currentState.progress.currentClueIndex = 0;
  showScreen("round");
});

// Waiting screen: debug add Player 2 + clue
debugAddP2Btn.addEventListener("click", () => {
  debugAddFakePlayerAndClue();
  renderWaitingScreen();
});

// Keyboard shortcut: ENTER to resume from pause
window.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && currentState.session.phase === "pause") {
    showScreen("round");
  }
});
 
// Boot - start at splash
 
showScreen("splash");
