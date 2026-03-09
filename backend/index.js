const express = require('express');
const cors = require('cors');
const { execFile } = require('child_process');
const path = require('path');
const { spawn } = require('child_process');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use((req, res, next) => {
  const start = Date.now();
  const meta = { ip: req.ip, method: req.method, url: req.originalUrl, query: req.query, length: parseInt(req.headers['content-length'] || '0', 10) };
  console.log('[REQ]', meta);
  res.on('finish', () => {
    console.log('[RES]', { status: res.statusCode, ms: Date.now() - start, url: req.originalUrl });
  });
  next();
});

app.get('/api/hello', (req, res) => {
  res.json({ message: 'Hello from Node.js backend!' });
});

let workingPython = 'python';

function runPythonBridge(args) {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(__dirname, '..', 'python', 'stockfish_bridge.py');
    const run = (cmd, cmdArgs) => {
      execFile(cmd, cmdArgs, { timeout: 60000 }, (error, stdout, stderr) => {
        if (error) {
          console.error('[PY]', 'exec error', error.message);
          reject(error);
          return;
        }
        try {
          const data = JSON.parse(stdout.trim());
          workingPython = cmd; // Cache working command
          console.log('[PY]', 'result', data);
          resolve(data);
        } catch (e) {
          console.error('[PY]', 'invalid json');
          reject(new Error('Invalid JSON from Python'));
        }
      });
    };
    
    // Use cached working python command first
    execFile(workingPython, [scriptPath, ...args], { timeout: 60000 }, (error, stdout) => {
      if (error) {
        const fallback = workingPython === 'python' ? 'py' : 'python';
        const fallbackArgs = workingPython === 'python' ? ['-3', scriptPath, ...args] : [scriptPath, ...args];
        run(fallback, fallbackArgs);
        return;
      }
      try {
        const data = JSON.parse(stdout.trim());
        resolve(data);
      } catch {
        const fallback = workingPython === 'python' ? 'py' : 'python';
        const fallbackArgs = workingPython === 'python' ? ['-3', scriptPath, ...args] : [scriptPath, ...args];
        run(fallback, fallbackArgs);
      }
    });
  });
}

function runEngineDirect({ fen, depth, movetime, multipv, searchmoves }) {
  return new Promise((resolve, reject) => {
    const exePath = path.join(__dirname, '..', 'stockfish', 'stockfish-windows-x86-64-avx2.exe');
    const proc = spawn(exePath);
    const lines = [];
    let settled = false;
    const cleanup = (reason) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { proc.kill(); } catch {}
      if (reason instanceof Error) reject(reason);
      else resolve(reason);
    };
    const timerMs = movetime ? Math.max(2000, parseInt(movetime, 10) + 2000) : Math.max(12000, (parseInt(depth || 16, 10) * 800));
    const timer = setTimeout(() => {
      cleanup(new Error('Engine timeout'));
    }, timerMs);
    proc.stdout.on('data', (data) => {
      const chunk = data.toString().split(/\r?\n/).filter(Boolean);
      lines.push(...chunk);
      chunk.forEach((l) => l && console.log('[SF]', l));
      if (chunk.some((l) => l.startsWith('bestmove'))) {
        try {
          const result = parseEngineLines(lines);
           console.log('[SF]', 'parsed', result);
          cleanup(result);
        } catch (e) {
          cleanup(e);
        }
      }
    });
    proc.on('error', (err) => cleanup(err));
    proc.on('close', (code) => {
      if (settled) return;
      if (code !== 0) {
        cleanup(new Error(`Engine exited with code ${code}`));
      }
    });
    const send = (cmd) => proc.stdin.write(cmd + '\n');
    let setupCmds = 'uci\nisready\nucinewgame\n';
    if (parseInt(multipv || 0, 10) > 1) {
      setupCmds += `setoption name MultiPV value ${parseInt(multipv, 10)}\n`;
    }
    if (String(fen).trim().toLowerCase() === 'startpos') setupCmds += 'position startpos\n';
    else setupCmds += `position fen ${fen}\n`;
    
    let goCmd = 'go';
    if (movetime) goCmd += ` movetime ${parseInt(movetime, 10)}`;
    else goCmd += ` depth ${parseInt(depth || 17, 10)}`;
    
    if (searchmoves) {
      goCmd += ` searchmoves ${searchmoves}`;
    }
    
    send(setupCmds + goCmd);
  });
}

function parseEngineLines(lines) {
  let bestmove = null;
  let ponder = null;
  let score = null;
  let outDepth = null;
  let pv = null;
  const multi = {}; // multipv index -> {score, depth, pv}
  for (const line of lines) {
    if (line.startsWith('bestmove')) {
      const parts = line.split(/\s+/);
      bestmove = parts[1];
      ponder = parts[3] && parts[2] === 'ponder' ? parts[3] : null;
    } else if (line.startsWith('info ')) {
      const parts = line.split(/\s+/);
      const mpIdx = parts.indexOf('multipv');
      const hasMulti = mpIdx !== -1 && mpIdx + 1 < parts.length;
      const mp = hasMulti ? parseInt(parts[mpIdx + 1], 10) : 1;
      const dIdx = parts.indexOf('depth');
      const dVal = dIdx !== -1 && dIdx + 1 < parts.length ? parseInt(parts[dIdx + 1], 10) : undefined;
      if (dVal !== undefined) outDepth = dVal;
      const sIdx = parts.indexOf('score');
      if (sIdx !== -1 && sIdx + 2 < parts.length) {
        const t = parts[sIdx + 1];
        const v = parts[sIdx + 2];
        const sc = t === 'cp'
          ? { type: 'cp', value: parseInt(v, 10) }
          : (t === 'mate' ? { type: 'mate', value: parseInt(v, 10) } : null);
        if (sc) {
          if (hasMulti) {
            multi[mp] = multi[mp] || {};
            multi[mp].score = sc;
          } else {
            score = sc;
          }
        }
      }
      const pvIdx = parts.indexOf('pv');
      if (pvIdx !== -1 && pvIdx + 1 < parts.length) {
        const pvStr = parts.slice(pvIdx + 1).join(' ');
        if (hasMulti) {
          multi[mp] = multi[mp] || {};
          multi[mp].pv = pvStr;
          if (dVal !== undefined) multi[mp].depth = dVal;
        } else {
          pv = pvStr;
        }
      }
    }
  }
  const linesOut = Object.keys(multi)
    .map(k => ({ multipv: parseInt(k, 10), ...multi[k] }))
    .sort((a, b) => a.multipv - b.multipv);
  // Keep top line compatibility
  if (linesOut.length > 0 && !score) score = linesOut[0].score || null;
  if (linesOut.length > 0 && !pv) pv = linesOut[0].pv || null;
  return { bestmove, ponder, score, depth: outDepth, pv, lines: linesOut };
}

app.post('/api/analyze', async (req, res) => {
  const { fen, depth, movetime, multipv, played_move } = req.body || {};
  if (!fen) {
    res.status(400).json({ error: 'fen is required' });
    return;
  }
  console.log('[ANALYZE]', { fen, depth, movetime, multipv, played_move });
  
  try {
    let result;
    if (parseInt(multipv || 0, 10) > 1) {
      result = await runEngineDirect({ fen, depth, movetime, multipv: parseInt(multipv, 10) });
    } else {
      const args = ['--fen', fen];
      if (depth) args.push('--depth', String(depth));
      if (movetime) args.push('--movetime', String(movetime));
      try {
        result = await runPythonBridge(args);
      } catch (e) {
        console.warn('[ANALYZE] Python bridge failed, falling back to native engine:', e.message);
        result = await runEngineDirect({ fen, depth, movetime });
      }
    }

    // If played_move is provided and NOT the best move, and not in the lines, fetch its specific eval
    if (played_move && result.bestmove !== played_move) {
      const alreadyInLines = result.lines && result.lines.some(l => l.pv.startsWith(played_move));
      if (!alreadyInLines) {
        console.log('[ANALYZE] Fetching specific eval for played move:', played_move);
        const playedMoveResult = await runEngineDirect({ fen, depth: depth || 16, searchmoves: played_move });
        result.playedMoveEval = playedMoveResult.score;
      }
    }

    console.log('[ANALYZE][OK]', result);
    res.json(result);
  } catch (e) {
    console.error('[ANALYZE][ERR]', e.message);
    res.status(500).json({ error: e.message });
  }
});

app.post('/ai/pipeline', async (req, res) => {
  const { fen } = req.body || {};
  if (!fen) {
    return res.status(400).json({ error: 'fen is required' });
  }

  const scriptPath = path.join(__dirname, 'chess_pipeline.py');
  
  const run = (cmd, cmdArgs) => {
    return new Promise((resolve, reject) => {
      execFile(cmd, cmdArgs, { timeout: 30000 }, (error, stdout, stderr) => {
        if (error) {
          console.error('[PIPELINE]', 'exec error', error.message, stderr);
          reject(error);
          return;
        }
        try {
          const data = JSON.parse(stdout.trim());
          resolve(data);
        } catch (e) {
          console.error('[PIPELINE]', 'invalid json', stdout);
          reject(new Error('Invalid JSON from Pipeline'));
        }
      });
    });
  };

  try {
    let result;
    try {
      result = await run(workingPython, [scriptPath, fen]);
    } catch (e) {
      const fallback = workingPython === 'python' ? 'py' : 'python';
      const fallbackArgs = workingPython === 'python' ? ['-3', scriptPath, fen] : [scriptPath, fen];
      result = await run(fallback, fallbackArgs);
    }
    res.json(result);
  } catch (e) {
    console.error('[PIPELINE][ERR]', e.message);
    res.status(500).json({ error: 'Pipeline failed', detail: e.message });
  }
});

app.listen(PORT, () => {
  console.log(`Backend running at http://localhost:${PORT}`);
});

if (process.env.RUN_SELFTEST === '1') {
  runEngineDirect({ fen: 'startpos', depth: 8 })
    .then((r) => console.log(JSON.stringify(r)))
    .catch((e) => console.error(e.message));
}
