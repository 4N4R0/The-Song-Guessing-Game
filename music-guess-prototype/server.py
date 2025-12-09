"""
server.py - Simple TCP server for a multiplayer guessing game.

This file is responsible for:
- Accepting TCP connections from clients
- Parsing text-based protocol messages (REGISTER, LIST_GAMES, etc.)
- Keeping track of:
    - connected players
    - active games (rooms)
- Broadcasting chat / game events to all players in a game

We use:
- Python's built-in socket module (low-level sockets, POSIX-like API)
- The threading module so we can handle multiple clients at the same time
"""

import socket
import threading

 
# Data Structures (Server State)

# Global lock to protect shared data structures in multi-threaded environment
state_lock = threading.Lock()

# All connected players.
# Key: player_name (string)
# Value: {
#   "conn": socket object,
#   "addr": (ip, port),
#   "game_id": int or None
# }
players = {}

# All active games.
# Key: game_id (int)
# Value: {
#   "name": string,
#   "max_players": int,
#   "players": set of player_name,
# }
games = {}

# This will auto-increment to assign new game IDs
next_game_id = 1


 
# Helper: send a line to a socket

def send_line(conn, line):
    """
    Send a line of text to the client, always ending with '\n'.
    We encode as UTF-8 bytes before sending over the TCP socket.
    """
    if not line.endswith("\n"):
        line += "\n"
    try:
        conn.sendall(line.encode("utf-8"))
    except OSError:
        # If send fails because client is gone, we just ignore here.
        pass


 
# Broadcast helpers

def broadcast_to_game(game_id, line):
    """
    Send a line of text to every player currently in the given game.
    Used for chat and game events.
    """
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
    """
    REGISTER|name
    - If name is free, create a player entry.
    - If name already in use, send ERROR.

    This corresponds to "Register" in the assignment.
    """
    global players
    with state_lock:
        if player_name in players:
            send_line(conn, "ERROR|Name already in use")
            return None
        players[player_name] = {"conn": conn, "addr": addr, "game_id": None}
    send_line(conn, f"OK|Registered as {player_name}")
    return player_name


def handle_unregister(player_name):
    """
    UNREGISTER
    - Remove this player from players[].
    - Also remove them from any game they were in.

    This corresponds to "Unregister" in the assignment.
    """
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
    """
    LIST_GAMES
    - Return a summary of all active games.

    This corresponds to "List Games" in the assignment.
    """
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
    """
    CREATE_GAME|gameName|maxPlayers
    - Create a new game and add the creator as the first player.

    This corresponds to "Create Game".
    """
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
            "players": set()
        }
        # Put creator into the game
        games[gid]["players"].add(player_name)
        players[player_name]["game_id"] = gid

    return gid, f"OK|Game {gid} created: {game_name}"


def handle_join_game(player_name, game_id):
    """
    JOIN_GAME|gameId
    - Add player to an existing game, if there is room.

    This corresponds to "Join Game".
    """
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
    """
    EXIT_GAME
    - Remove player from their current game.
    - If the game becomes empty, delete it.

    This corresponds to "Exit Game".
    """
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
    """
    CHAT|text
    - Broadcast a chat message to everyone in the same game.

    This is part of the "Application-specific protocol" (bonus chat).
    """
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
    """
    GUESS|word
    - For now, we won't implement real scoring logic.
    - We just broadcast that the player made a guess.

    This is your "Application-specific protocol" for the game itself.
    In a full game, server would:
      - Track the secret word / song per game
      - Check if guess is correct
      - Update scores and broadcast results
    Here, we keep it simple but structurally correct.
    """
    with state_lock:
        pinfo = players.get(player_name)
        if not pinfo:
            return "ERROR|Not registered"
        game_id = pinfo["game_id"]
        if game_id is None:
            return "ERROR|Join a game before guessing"

    broadcast_to_game(game_id, f"GAME_EVENT|{player_name} guessed: {guess}")
    return "OK|Guess received"


 
# Per-client thread

def client_thread(conn, addr):
    """
    This function runs in a separate thread for each connected client.
    It:
    - Reads lines from the client
    - Parses commands
    - Calls the appropriate handlers
    - Sends responses

    When the client disconnects, we unregister them.
    """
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

            if cmd == "REGISTER" and len(parts) >= 2:
                name = parts[1]
                player_name = handle_register(conn, addr, name)

            elif cmd == "UNREGISTER":
                handle_unregister(player_name)
                send_line(conn, "OK|Unregistered")
                player_name = None

            elif cmd == "LIST_GAMES":
                handle_list_games(conn)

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

            elif cmd == "EXIT_GAME":
                if not player_name:
                    send_line(conn, "ERROR|Register first")
                    continue
                msg = handle_exit_game(player_name)
                send_line(conn, msg)

            elif cmd == "CHAT" and len(parts) >= 2:
                if not player_name:
                    send_line(conn, "ERROR|Register first")
                    continue
                text = parts[1]
                msg = handle_chat(player_name, text)
                if msg.startswith("ERROR"):
                    send_line(conn, msg)

            elif cmd == "GUESS" and len(parts) >= 2:
                if not player_name:
                    send_line(conn, "ERROR|Register first")
                    continue
                guess = parts[1]
                msg = handle_guess(player_name, guess)
                if msg.startswith("ERROR"):
                    send_line(conn, msg)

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
