# server.py - Simple TCP server for a multiplayer guessing game

import socket
import threading
 
# Data Structures (Server State)

# Global lock to protect shared data structures in multi-threaded environment
state_lock = threading.Lock()

# All connected players (key, value (conn, addr, game_id))
players = {}

# All active games (Key, value (name, max_players, players))
games = {}

# This auto-increments to assign new game IDs
next_game_id = 1


# Helper: send a line to a socket
def send_line(conn, line):
    # Send a line of text to the client, always ending with '\n'
    if not line.endswith("\n"):
        line += "\n"

    # We encode as UTF-8 bytes before sending over the TCP socket
    try:
        conn.sendall(line.encode("utf-8"))

    # If send fails because client is gone, we just ignore here
    except OSError:
        pass


 
# Broadcast helpers
def broadcast_to_game(game_id, line):
    # Send a line of text to every player currently in the given game, used for chat and game events
    with state_lock:
        game = games.get(game_id)
        if not game:
            return
        for pname in game["players"]:
            pinfo = players.get(pname)
            if pinfo:
                send_line(pinfo["conn"], line)


 
# Protocol Command Handlers
def handle_register(conn, addr, player_name):
    # Register a new player with the given name if not already taken
    global players
    with state_lock:
        if player_name in players:
            send_line(conn, "ERROR|Name already in use")
            return None
        players[player_name] = {"conn": conn, "addr": addr, "game_id": None}
    send_line(conn, f"OK|Registered as {player_name}")
    return player_name


def handle_unregister(player_name):
    # Unregister a player and remove them from any game they were in
    global players, games
    if not player_name:
        return
    with state_lock:
        pinfo = players.pop(player_name, None)
        if not pinfo:
            return
        game_id = pinfo["game_id"]
        if game_id is not None and game_id in games:
            game = games[game_id]
            if player_name in game["players"]:
                game["players"].remove(player_name)
            # If game is empty, delete it
            if not game["players"]:
                del games[game_id]


def handle_list_games(conn):
    # Return a summary of all active games
    with state_lock:
        if not games:
            send_line(conn, "GAMES|")  # no games
            return
        # Build a simple "id,name,cur/max;..." list
        parts = []
        for gid, g in games.items():
            part = f"{gid},{g['name']},{len(g['players'])}/{g['max_players']}"
            parts.append(part)
        joined = ";".join(parts)
    send_line(conn, f"GAMES|{joined}")


def handle_create_game(player_name, game_name, max_players):
    # Create a new game and add the creator as the first player
    global games, next_game_id, players
    with state_lock:
        if player_name not in players:
            return None, "ERROR|You must REGISTER before creating a game"

        # Create the game
        gid = next_game_id
        next_game_id += 1
        games[gid] = {
            "name": game_name,
            "max_players": max_players,
            "players": set(),

            # The current clue word/phrase and the correct song + singer
            "clue": None,
            "correct_song": None,
            "correct_singer": None
        }
        # Put creator into the game
        games[gid]["players"].add(player_name)
        players[player_name]["game_id"] = gid

    return gid, f"OK|Game {gid} created: {game_name}"


def handle_join_game(player_name, game_id):
    # Add player to an existing game, if there is room
    global games, players
    with state_lock:
        if player_name not in players:
            return "ERROR|You must REGISTER before joining a game"

        game = games.get(game_id)
        if not game:
            return "ERROR|Game does not exist"

        if len(game["players"]) >= game["max_players"]:
            return "ERROR|Game is full"

        game["players"].add(player_name)
        players[player_name]["game_id"] = game_id

    # Notify the player
    return f"OK|Joined game {game_id}"


def handle_exit_game(player_name):
    # Remove player from their current game. If the game becomes empty, delete it
    global players, games
    with state_lock:
        pinfo = players.get(player_name)
        if not pinfo:
            return "ERROR|Not registered"
        game_id = pinfo["game_id"]
        if game_id is None or game_id not in games:
            return "ERROR|You are not in a game"

        game = games[game_id]
        if player_name in game["players"]:
            game["players"].remove(player_name)
        pinfo["game_id"] = None

        if not game["players"]:
            del games[game_id]
            return "OK|Exited game, game was removed (no players left)"

    return "OK|Exited game"


def handle_chat(player_name, text):
    # Broadcast a chat message to everyone in the same game
    with state_lock:
        pinfo = players.get(player_name)
        if not pinfo:
            return "ERROR|Not registered"
        game_id = pinfo["game_id"]
        if game_id is None:
            return "ERROR|Join a game before chatting"

    # Broadcast to that game
    broadcast_to_game(game_id, f"CHAT|{player_name}|{text}")
    return "OK|Chat sent"


def handle_guess(player_name, guess):
    # Process a guess from a player

    global players, games

    # Ensure the player is registered and in a game
    with state_lock:
        pinfo = players.get(player_name)
        if not pinfo:
            return "ERROR|Not registered"

        game_id = pinfo["game_id"]
        if game_id is None:
            return "ERROR|Join a game before guessing"

        game = games.get(game_id)
        if not game:
            return "ERROR|Game not found"

        clue = game.get("clue")
        song = game.get("correct_song")
        singer = game.get("correct_singer")

    # If no clue has been set yet, guessing doesn't make sense
    if not clue or not song or not singer:
        return "ERROR|No clue set yet. Ask host to SET_CLUE first"

    # Simple case-insensitive match check
    guess_lower = guess.lower()
    song_lower = song.lower()
    singer_lower = singer.lower()

    if guess_lower in song_lower or guess_lower in singer_lower:
        result = "CORRECT"
    else:
        result = "INCORRECT"

    # Broadcast the result to everyone in the game
    broadcast_to_game(
        game_id,
        f"GAME_EVENT|{player_name} guessed \"{guess}\" → {result}"
    )

    return f"OK|Guess {result}"



def handle_set_clue(player_name, clue_text, song_title, singer_name):
    # Set the clue, correct song, and singer for the current round
    global players, games

    # Ensure the player is registered and in a game
    with state_lock:
        pinfo = players.get(player_name)
        if not pinfo:
            return "ERROR|Not registered"

        game_id = pinfo["game_id"]
        if game_id is None:
            return "ERROR|Join a game before setting a clue"

        game = games.get(game_id)
        if not game:
            return "ERROR|Game not found"

        # Store the correct data in the game state
        game["clue"] = clue_text
        game["correct_song"] = song_title
        game["correct_singer"] = singer_name

    # Broadcast the clue to everyone in the game
    # IMPORTANT: we only send the clue, not the answers
    broadcast_to_game(game_id, f"CLUE|{clue_text}")
    return "OK|Clue set"


# Per-client thread
def client_thread(conn, addr):
    # Handle communication with a single client
    print(f"[INFO] New connection from {addr}")
    player_name = None  # We don't know their name until they REGISTER

    try:
        # Wrap socket in file-like object to easily read lines
        f = conn.makefile("r")
        for raw_line in f:
            line = raw_line.strip()
            if not line:
                continue

            # Split protocol line into command + fields
            parts = line.split("|")
            cmd = parts[0].upper()

            # Handle commands
            if cmd == "REGISTER" and len(parts) >= 2:
                name = parts[1]
                player_name = handle_register(conn, addr, name)

            # Unregister the player
            elif cmd == "UNREGISTER":
                handle_unregister(player_name)
                send_line(conn, "OK|Unregistered")
                player_name = None

            # List active games
            elif cmd == "LIST_GAMES":
                handle_list_games(conn)

            # Create a new game
            elif cmd == "CREATE_GAME" and len(parts) >= 3:
                if not player_name:
                    send_line(conn, "ERROR|Register first")
                    continue
                game_name = parts[1]
                try:
                    max_players = int(parts[2])
                except ValueError:
                    send_line(conn, "ERROR|maxPlayers must be an integer")
                    continue
                gid, msg = handle_create_game(player_name, game_name, max_players)
                send_line(conn, msg)
                if gid is not None:
                    broadcast_to_game(gid, f"GAME_EVENT|{player_name} created the game")

            # Join an existing game
            elif cmd == "JOIN_GAME" and len(parts) >= 2:
                if not player_name:
                    send_line(conn, "ERROR|Register first")
                    continue
                try:
                    gid = int(parts[1])
                except ValueError:
                    send_line(conn, "ERROR|Game ID must be an integer")
                    continue
                msg = handle_join_game(player_name, gid)
                send_line(conn, msg)
                if msg.startswith("OK"):
                    broadcast_to_game(gid, f"GAME_EVENT|{player_name} joined the game")

            # Exit current game
            elif cmd == "EXIT_GAME":
                if not player_name:
                    send_line(conn, "ERROR|Register first")
                    continue
                msg = handle_exit_game(player_name)
                send_line(conn, msg)

            # Chat message
            elif cmd == "CHAT" and len(parts) >= 2:
                if not player_name:
                    send_line(conn, "ERROR|Register first")
                    continue
                text = parts[1]
                msg = handle_chat(player_name, text)
                if msg.startswith("ERROR"):
                    send_line(conn, msg)
                    
            # Set clue command
            elif cmd == "SET_CLUE" and len(parts) >= 4:
                if not player_name:
                    send_line(conn, "ERROR|Register first")
                    continue
                clue_text = parts[1]
                song_title = parts[2]
                singer_name = parts[3]
                msg = handle_set_clue(player_name, clue_text, song_title, singer_name)
                if msg.startswith("ERROR"):
                    send_line(conn, msg)
                else:
                    send_line(conn, msg)

            # Guess submission
            elif cmd == "GUESS" and len(parts) >= 2:
                if not player_name:
                    send_line(conn, "ERROR|Register first")
                    continue
                guess = parts[1]
                msg = handle_guess(player_name, guess)
                if msg.startswith("ERROR"):
                    send_line(conn, msg)

            # Unknown command
            else:
                send_line(conn, "ERROR|Unknown or malformed command")

    except Exception as e:
        print(f"[WARN] Exception in client thread {addr}: {e}")

    # Cleanup when client disconnects
    print(f"[INFO] Connection from {addr} closed")
    handle_unregister(player_name)
    conn.close()


 
# Main server loop
def main():
    host = "0.0.0.0"  # listen on all interfaces
    port = 5000       # you can change this if needed

    # Create a TCP socket
    server_sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    # Allow quick reuse of address after restart (not strictly required)
    server_sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    server_sock.bind((host, port))
    server_sock.listen()

    print(f"[INFO] Server listening on {host}:{port}")

    try:
        while True:
            conn, addr = server_sock.accept()
            # Start a thread for each new client
            t = threading.Thread(target=client_thread, args=(conn, addr), daemon=True)
            t.start()
    except KeyboardInterrupt:
        print("\n[INFO] Server shutting down...")
    finally:
        server_sock.close()


if __name__ == "__main__":
    main()
