// Music Guess - Game Logic (Game Class Version)
//
// This file manages:
//  - Screens: splash, lobby, guide, round, pause, results
//  - Rooms: create private/public rooms, list public rooms
//  - Players: host + player auto-names
//  - Basic round flow + scoring
//  - "Play again" that keeps the room and host
//
// NOTE: This started as a single-browser prototype and will evolve, so the data structures
// are designed to be compatible with a future real multiplayer/network version.
//

// Audio & Video Manager

// This section handles:
//  - persistent background music (looped)
//  - short sound effects (click, correct, wrong)
//  - longer triggered music (victory track)
//  - triggered video (confetti on Results)
//
// Note: Most browsers block autoplay with sound until the user
// has interacted with the page at least once (e.g., clicked).
// We'll start background music when the player clicks on the
// splash buttons (Public / Private / Create Room).

// Avatars (character images)
//
// Each avatar has:
//  - id: internal key
//  - label: name for debugging / accessibility
//  - emoji: what we show in the UI
//

// Helper Functions - Players

// Auto-name players if they leave the name blank:
// first player -> "Host"
// next         -> "Player 1", "Player 2", ...


// Lobby Rendering

// Fill the lobby view based on the chosen mode:
//  - "create" => show room settings (create/private path)
//  - "joinPublic" => show public rooms table

