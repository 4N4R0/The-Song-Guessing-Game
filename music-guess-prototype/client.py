# client.py - Simple TCP client for the multiplayer guessing game

import socket
import threading
import sys

SERVER_HOST = "127.0.0.1"  # localhost by default
SERVER_PORT = 5000         # must match server.py



# NetworkClient class
class NetworkClient:
    # Encapsulates low-level socket operations, so the rest of the code uses simple methods like send_command("REGISTER|Ahn")
    def __init__(self, host, port):
        self.host = host
        self.port = port
        self.sock = None
        self.running = False

    # Create a TCP socket and connect to the server
    def connect(self):
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        self.sock.connect((self.host, self.port))
        self.running = True

        # Start a thread to read lines from the server
        t = threading.Thread(target=self._recv_loop, daemon=True)
        t.start()

    #Continuously read lines from the server and print them
    def _recv_loop(self):

        # This models "server pushes" like chat and game events
        f = self.sock.makefile("r")
        try:
            for raw_line in f:
                line = raw_line.strip()
                if line:
                    print(f"\n[SERVER] {line}")
                    print("client> ", end="", flush=True)
        except Exception as e:
            print(f"\n[WARN] Connection closed: {e}")
        finally:
            self.running = False

    #Send a single line command to the server
    def send_command(self, command_line):
        if not self.sock:
            print("[ERROR] Not connected")
            return
        #The menu code will build the string, it only add '\n' and send
        if not command_line.endswith("\n"):
            command_line += "\n"
        try:
            self.sock.sendall(command_line.encode("utf-8"))
        except OSError as e:
            print(f"[ERROR] send failed: {e}")
            self.running = False

    def close(self):
        # Close the socket 
        self.running = False
        if self.sock:
            try:
                self.sock.close()
            except OSError:
                pass
            self.sock = None



# Simple menu / UI 
def print_menu():

    # Show the main commands available to the user
    print("\n=== Multiplayer Guessing Game Client ===")
    print("1) REGISTER")
    print("2) LIST_GAMES")
    print("3) CREATE_GAME")
    print("4) JOIN_GAME")
    print("5) EXIT_GAME")
    print("6) UNREGISTER")
    print("7) CHAT")
    print("8) GUESS")
    print("9) SET_CLUE (clue + song + singer)")
    print("0) Quit client")


def main():
    # Connect to server
    client = NetworkClient(SERVER_HOST, SERVER_PORT)
    try:
        client.connect()
    except Exception as e:
        print(f"[ERROR] Could not connect to server: {e}")
        sys.exit(1)

    print(f"[INFO] Connected to {SERVER_HOST}:{SERVER_PORT}")

    # Main loop: read user input and send commands
    while client.running:
        print_menu()
        choice = input("client> ").strip()

        if choice == "1":
            name = input("Enter your player name: ").strip()
            if name:
                client.send_command(f"REGISTER|{name}")
            else:
                print("[WARN] Name cannot be empty")

        elif choice == "2":
            client.send_command("LIST_GAMES")

        elif choice == "3":
            gname = input("Enter new game name: ").strip()
            m = input("Max players (e.g., 4): ").strip()
            if not gname or not m:
                print("[WARN] Game name and max players required")
                continue
            client.send_command(f"CREATE_GAME|{gname}|{m}")

        elif choice == "4":
            gid = input("Enter game ID to join: ").strip()
            if gid:
                client.send_command(f"JOIN_GAME|{gid}")
            else:
                print("[WARN] Game ID required")

        elif choice == "5":
            client.send_command("EXIT_GAME")

        elif choice == "6":
            client.send_command("UNREGISTER")

        elif choice == "7":
            text = input("Chat message: ").strip()
            if text:
                client.send_command(f"CHAT|{text}")
            else:
                print("[WARN] Chat text required")

        elif choice == "8":
            guess = input("Your guess (e.g., a word): ").strip()
            if guess:
                client.send_command(f"GUESS|{guess}")
            else:
                print("[WARN] Guess cannot be empty")

        elif choice == "9":
            # Host (or any player) sets the current round's clue
            clue = input("Clue (word or phrase): ").strip()
            song = input("Correct song title: ").strip()
            singer = input("Correct singer/artist: ").strip()

            if not clue or not song or not singer:
                print("[WARN] All fields are required (clue, song, singer)")
                continue
            # We send all three fields to the server
            client.send_command(f"SET_CLUE|{clue}|{song}|{singer}")

        elif choice == "0":
            print("[INFO] Quitting client...")
            break

        else:
            print("[WARN] Unknown choice")

    client.close()


if __name__ == "__main__":
    main()
