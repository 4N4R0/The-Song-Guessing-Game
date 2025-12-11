client.py - Simple TCP client for the multiplayer guessing game

This file is responsible for:
- Connecting to the server over TCP
- Sending protocol commands (REGISTER, LIST_GAMES, CREATE_GAME, etc.)
- Receiving lines from the server and printing them
- Providing a simple text menu so you can test all protocol features

keep networking code in small helper functions so the "UI" code
(menu loop) doesn't directly call socket methods.


server.py - Simple TCP server for a multiplayer guessing game

This file is responsible for:
- Accepting TCP connections from clients
- Parsing text-based protocol messages (REGISTER, LIST_GAMES, etc.)
- Keeping track of:
    - connected players
    - active games (rooms)
- Broadcasting chat / game events to all players in a game

used:
- Python's built-in socket module (low-level sockets, POSIX-like API)
- The threading module so it can handle multiple clients at the same time

handle_create_game(player_name, game_name, max_players) -> Create a new game and add the creator as the first player. This corresponds to "Create Game"
handle_join_game(player_name, game_id) -> Add player to an existing game, if there is room. This corresponds to "Join Game"
handle_exit_game(player_name) -> Remove player from their current game/If the game becomes empty, delete it. This corresponds to "Exit Game"
handle_chat(player_name, text) -> Broadcast a chat message to everyone in the same game. This is part of the "Application-specific protocol" (bonus chat)

handle_guess(player_name, guess):  -> Check the guess against the stored song/singer for this game
                                   -> Broadcast whether the guess was correct or not

    This is your "Application-specific protocol" for the music game:
      - The clue, song, and singer were previously set by SET_CLUE
      - Here we only do a very simple check:
          - if guess appears inside the correct song OR correct singer (case-insensitive), we call it "correct"


def client_thread(conn, addr):
    This function runs in a separate thread for each connected client.
    It:
    - Reads lines from the client
    - Parses commands
    - Calls the appropriate handlers
    - Sends responses

    When the client disconnects, it unregister them


handle_set_clue(player_name, clue_text, song_title, singer_name) -> Where the host (or any player) sets the current round's:
                                                                        - clue (word or phrase)
                                                                        - correct song title
                                                                        - correct singer/artist

                                                                        The server:
                                                                        - stores these in the game state
                                                                        - broadcasts the CLUE (only the clue, not the answers!) so everyone sees the word/phrase before guessing.





