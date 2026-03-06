import sys
import json
import subprocess
import os

# Path to Stockfish executable
STOCKFISH_PATH = r"c:\Users\Administrator\Documents\KAIZEN\stockfish\stockfish-windows-x86-64-avx2.exe"

def read_until(proc, token):
    while True:
        line = proc.stdout.readline()
        if line == '':
            break
        if token in line:
            return line
    return ''

def main():
    if not os.path.exists(STOCKFISH_PATH):
        print(json.dumps({"error": "Stockfish not found", "path": STOCKFISH_PATH}))
        sys.exit(1)
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Missing fen"}))
        sys.exit(1)
    fen = sys.argv[1]
    side = sys.argv[2] if len(sys.argv) > 2 else 'b'
    depth = sys.argv[3] if len(sys.argv) > 3 else '12'
    try:
        proc = subprocess.Popen(
            [STOCKFISH_PATH],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            universal_newlines=True
        )
        sys.stderr.write("bridge: started stockfish\n")
        proc.stdin.write('uci\n')
        proc.stdin.flush()
        sys.stderr.write("bridge: sent uci\n")
        read_until(proc, 'uciok')
        sys.stderr.write("bridge: got uciok\n")
        proc.stdin.write('isready\n')
        proc.stdin.flush()
        sys.stderr.write("bridge: sent isready\n")
        read_until(proc, 'readyok')
        sys.stderr.write("bridge: got readyok\n")
        proc.stdin.write('ucinewgame\n')
        proc.stdin.flush()
        sys.stderr.write("bridge: new game\n")
        proc.stdin.write(f'position fen {fen}\n')
        proc.stdin.flush()
        sys.stderr.write(f"bridge: set position {fen}\n")
        proc.stdin.write(f'go depth {depth}\n')
        proc.stdin.flush()
        sys.stderr.write(f"bridge: go depth {depth}\n")
        best = ''
        while True:
            line = proc.stdout.readline()
            if line == '':
                break
            if line.startswith('bestmove'):
                parts = line.strip().split()
                if len(parts) >= 2:
                    best = parts[1]
                break
        proc.stdin.write('quit\n')
        proc.stdin.flush()
        sys.stderr.write("bridge: quit\n")
        if not best:
            print(json.dumps({"error": "no_bestmove"}))
            sys.exit(1)
        print(json.dumps({"move": best, "side": side}))
        sys.exit(0)
    except Exception as e:
        print(json.dumps({"error": "exception", "detail": str(e)}))
        sys.exit(1)

if __name__ == '__main__':
    main()
