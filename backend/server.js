const http = require('http')
const { spawn } = require('child_process')

const PORT = 5000

const sendJson = (res, status, data) => {
  const body = JSON.stringify(data)
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  })
  res.end(body)
}

const server = http.createServer((req, res) => {
  const start = Date.now()
  console.log(`[REQ] ${req.method} ${req.url}`)
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    })
    console.log('[REQ] Preflight handled')
    return res.end()
  }
  if (req.method === 'POST' && req.url === '/ai/move') {
    let data = ''
    req.on('data', chunk => { data += chunk })
    req.on('end', () => {
      try {
        const payload = JSON.parse(data || '{}')
        const fen = payload.fen
        const side = payload.side || 'b'
        const depth = String(payload.depth || 12)
        console.log('[AI] Payload received', { len: data.length, side, depth })
        console.log('[AI] FEN:', fen)
        if (!fen) {
          return sendJson(res, 400, { error: 'Missing fen' })
        }
        const py = spawn('python', [
          __dirname + '\\stockfish_bridge.py',
          fen,
          side,
          depth
        ], { stdio: ['ignore', 'pipe', 'pipe'] })
        console.log('[AI] Spawned Python bridge')
        let out = ''
        let err = ''
        py.stdout.on('data', d => { 
          const s = d.toString()
          out += s 
          if (s.trim()) console.log('[AI][stdout]', s.trim())
        })
        py.stderr.on('data', d => { 
          const s = d.toString()
          err += s 
          if (s.trim()) console.error('[AI][stderr]', s.trim())
        })
        py.on('close', code => {
          console.log('[AI] Bridge closed', { code, ms: Date.now() - start })
          if (code !== 0) {
            return sendJson(res, 500, { error: 'Engine error', detail: err.trim() })
          }
          try {
            const result = JSON.parse(out)
            console.log('[AI] Result parsed', result)
            return sendJson(res, 200, result)
          } catch (e) {
            return sendJson(res, 500, { error: 'Invalid bridge output', detail: out.trim() })
          }
        })
      } catch (e) {
        console.error('[AI] JSON parse error', e)
        return sendJson(res, 400, { error: 'Invalid JSON' })
      }
    })
    return
  }
  if (req.method === 'POST' && req.url === '/ai/pipeline') {
    let data = ''
    req.on('data', chunk => { data += chunk })
    req.on('end', () => {
      try {
        const payload = JSON.parse(data || '{}')
        const fen = payload.fen
        if (!fen) return sendJson(res, 400, { error: 'Missing fen' })
        
        const py = spawn('python', [
          __dirname + '\\chess_pipeline.py',
          fen
        ], { stdio: ['ignore', 'pipe', 'pipe'] })
        
        let out = '', err = ''
        py.stdout.on('data', d => { out += d.toString() })
        py.stderr.on('data', d => { err += d.toString() })
        py.on('close', code => {
          if (code !== 0) return sendJson(res, 500, { error: 'Pipeline error', detail: err.trim() })
          try {
            return sendJson(res, 200, JSON.parse(out))
          } catch (e) {
            return sendJson(res, 500, { error: 'Invalid pipeline output', detail: out.trim() })
          }
        })
      } catch (e) {
        return sendJson(res, 400, { error: 'Invalid JSON' })
      }
    })
    return
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' })
  res.end('Not found')
})

server.listen(PORT, () => {
  console.log(`AI backend listening on http://localhost:${PORT}`)
})
