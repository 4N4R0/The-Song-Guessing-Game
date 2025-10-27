// A single key for the whole save payload.
// If you change structure in the future, bump this (e.g., ...v2)
const STORAGE_KEY = "musicguess.save.v1";

/**
 * Compute a lightweight, non-cryptographic hash for integrity checking.
 * This helps detect accidental corruption (e.g., partial writes).
 * NOTE: This is NOT security—just a tamper/corruption hint for demos.
 */
function simpleHash(str) {
  let h = 2166136261; // FNV-1a-ish seed
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
  }
  return "h:" + (h >>> 0).toString(16);
}

/**
 * SAVE:
 * - Build the current state (provided by game.js)
 * - Add metadata and checksum
 * - Persist to localStorage
 */
function saveGameState(stateObj) {
  const withMeta = {
    schemaVersion: 1,
    savedAt: new Date().toISOString(),
    ...stateObj
  };

  const raw = JSON.stringify(withMeta);
  const checksum = simpleHash(raw);
  const payload = { ...withMeta, checksum };

  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  // toast() is defined in game.js; if removed, replace with console.log
  if (typeof toast === "function") toast("Game saved!");
}

/**
 * LOAD:
 * - Read JSON from localStorage
 * - Verify checksum
 * - Return clean state (without the checksum property)
 */
function loadGameState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;

  try {
    const payload = JSON.parse(raw);
    const { checksum, ...rest } = payload;

    // Re-hash the stored object (minus checksum) and compare
    const ok = simpleHash(JSON.stringify(rest)) === checksum;
    if (!ok) {
      if (typeof toast === "function") toast("Save invalid. Starting new session.");
      return null;
    }
    return rest; // This is the state we feed to hydrateUIFromState()
  } catch (e) {
    console.error("Failed to parse save:", e);
    if (typeof toast === "function") toast("Save unreadable. Starting new session.");
    return null;
  }
}

/**
 * UI buttons call these simple handlers
 * They bridge the HTML buttons to the game.js functions.
 */
function handleSaveClick() {
  // buildCurrentStateFromUI() comes from game.js and returns the current state
  if (typeof buildCurrentStateFromUI !== "function") {
    console.warn("buildCurrentStateFromUI missing");
    return;
  }
  const state = buildCurrentStateFromUI();
  saveGameState(state);
}

function handleLoadClick() {
  // load JSON → hydrate UI
  const state = loadGameState();
  if (!state) return; // If invalid/missing, we already tosted a message
  if (typeof hydrateUIFromState === "function") {
    hydrateUIFromState(state);
  }
}

/**
 * OPTIONAL: Export save to a JSON file (great for grading demos)
 * - Reads the current saved state and downloads it.
 */
function exportSaveFile() {
  const state = loadGameState();
  if (!state) {
    alert("Nothing to export yet. Make a save first.");
    return;
  }
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = "musicguess-save.json";
  a.click();

  URL.revokeObjectURL(url);
}

/**
 * OPTIONAL: Import save from a JSON file
 * - Useful if you want to share saves or prove persistence
 */
function importSaveFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const state = JSON.parse(reader.result);
      // Wrap with checksum + persist
      saveGameState(state);

      // Immediately load into UI
      if (typeof hydrateUIFromState === "function") {
        hydrateUIFromState(state);
      }
      if (typeof toast === "function") toast("Imported and loaded!");
    } catch (e) {
      alert("Invalid JSON file.");
    }
  };
  reader.readAsText(file);
}
