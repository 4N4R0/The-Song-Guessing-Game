# The-Song-Guessing-Game
The Song Guessing Game is an online party game that mixes word guessing and music discovery. Each round, players take turns providing a word or lyric clue that is in a song, while other players race to guess it before time runs out.

#Notes that help me when implementing some features
 Music Guess - Game Logic (Game Class Version)
 This file manages:
  - Screens: splash, lobby, guide, round, pause, results
  - Rooms: create private/public rooms, list public rooms
  - Players: host + player auto-names
  - Basic round flow + scoring
  - "Play again" that keeps the room and host

 NOTE: This started as a single-browser prototype and will evolve, so the data structures
 are designed to be compatible with a future real multiplayer/network version.


 Audio & Video Manager

 This section handles:
  - persistent background music (looped)
  - short sound effects (click, correct, wrong)
  - longer triggered music (victory track)
  - triggered video (confetti on Results)

 Note: Most browsers block autoplay with sound until the user
 has interacted with the page at least once (clicked)
 We'll start background music when the player clicks on the
 splash buttons (Public / Private / Create Room)

 Avatars (character images)

 Each avatar has:
  - id: internal key
  - label: name for debugging / accessibility
  - emoji: what we show in the UI


 Helper Functions - Players

 Auto-name players if they leave the name blank:
 first player -> "Host"
 next         -> "Player 1", "Player 2", ...


 Lobby Rendering

 Fill the lobby view based on the chosen mode:
  - "create" => show room settings (create/private path)
  - "joinPublic" => show public rooms table


 Clue Submission (Penalty Rule)

 Rule: All users should choose their clues at the beginning of each round
 Each submission includes: clue text, correct song, correct singer
 If any are empty for a player, everyone else gets +20 points


 Boot

 Start on the splash screen with the lobby question:
 "Which room are looking for?" (Public / Private / Create a room)
