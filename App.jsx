import { useEffect, useMemo, useState, useRef, useCallback } from 'react'
import { Chessboard } from 'react-chessboard'
import './App.css'

const initialPosition = {
  a8: 'bR', b8: 'bN', c8: 'bB', d8: 'bQ', e8: 'bK', f8: 'bB', g8: 'bN', h8: 'bR',
  a7: 'bP', b7: 'bP', c7: 'bP', d7: 'bP', e7: 'bP', f7: 'bP', g7: 'bP', h7: 'bP',
  a2: 'wP', b2: 'wP', c2: 'wP', d2: 'wP', e2: 'wP', f2: 'wP', g2: 'wP', h2: 'wP',
  a1: 'wR', b1: 'wN', c1: 'wB', d1: 'wQ', e1: 'wK', f1: 'wB', g1: 'wN', h1: 'wR',
}

const ALL_SQUARES = (() => {
  const files = ['a','b','c','d','e','f','g','h']
  const ranks = ['1','2','3','4','5','6','7','8']
  const res = []
  for (let r = 0; r < ranks.length; r++) {
    for (let f = 0; f < files.length; f++) {
      res.push(files[f] + ranks[r])
    }
  }
  return res
})()

const FILES = ['a','b','c','d','e','f','g','h']
const RANKS = ['1','2','3','4','5','6','7','8']
const inBounds = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8
const squareToCoord = (sq) => ({ f: FILES.indexOf(sq[0]), r: RANKS.indexOf(sq[1]) })
const coordToSquare = (f, r) => FILES[f] + RANKS[r]
const firstUciFromPv = (pv) => (pv && typeof pv === 'string') ? (pv.trim().split(/\s+/)[0] || null) : null
const derivePlayedUci = (prevPos, nextPos) => {
  const froms = []
  const tos = []
  for (const sq of ALL_SQUARES) {
    const a = prevPos[sq]
    const b = nextPos[sq]
    if (a && !b) froms.push(sq)
    else if (!a && b) tos.push(sq)
    else if (a && b && a !== b) tos.push(sq)
  }
  for (const f of froms) {
    const p = prevPos[f]
    for (const t of tos) {
      const q = nextPos[t]
      if (q && q[0] === p[0]) {
        let promo = ''
        if (p[1] === 'P' && q[1] !== 'P') promo = q[1].toLowerCase()
        return f + t + promo
      }
    }
  }
  return null
}
const isOwn = (position, sq, color) => {
  const p = position[sq]
  return !!p && p[0] === color
}
const isEnemy = (position, sq, color) => {
  const p = position[sq]
  return !!p && p[0] !== color
}
const isEmpty = (position, sq) => !position[sq]

const slidingMoves = (position, from, color, deltas) => {
  const { f, r } = squareToCoord(from)
  const moves = []
  for (const [df, dr] of deltas) {
    let nf = f + df
    let nr = r + dr
    while (inBounds(nf, nr)) {
      const nsq = coordToSquare(nf, nr)
      if (isOwn(position, nsq, color)) break
      if (isEnemy(position, nsq, color)) {
        moves.push(nsq)
        break
      }
      moves.push(nsq)
      nf += df
      nr += dr
    }
  }
  return moves
}

const getKingSquare = (position, color) => {
  for (const sq of ALL_SQUARES) {
    if (position[sq] === (color + 'K')) return sq
  }
  return null
}

const attackedBySliding = (position, square, byColor, deltas) => {
  const { f, r } = squareToCoord(square)
  for (const [df, dr] of deltas) {
    let nf = f + df
    let nr = r + dr
    while (inBounds(nf, nr)) {
      const nsq = coordToSquare(nf, nr)
      const p = position[nsq]
      if (!p) {
        nf += df
        nr += dr
        continue
      }
      if (p[0] !== byColor) break
      if (p[1] === 'B' && Math.abs(df) === 1 && Math.abs(dr) === 1) return true
      if (p[1] === 'R' && (df === 0 || dr === 0)) return true
      if (p[1] === 'Q') return true
      break
    }
  }
  return false
}

const isSquareAttacked = (position, square, byColor) => {
  const { f, r } = squareToCoord(square)
  const pawnDir = byColor === 'w' ? 1 : -1
  for (const df of [-1, 1]) {
    const nf = f + df
    const nr = r + pawnDir
    if (inBounds(nf, nr)) {
      const nsq = coordToSquare(nf, nr)
      if (position[nsq] === (byColor + 'P')) return true
    }
  }
  const knightJumps = [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]]
  for (const [df, dr] of knightJumps) {
    const nf = f + df
    const nr = r + dr
    if (!inBounds(nf, nr)) continue
    const nsq = coordToSquare(nf, nr)
    if (position[nsq] === (byColor + 'N')) return true
  }
  const kingAdj = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
  for (const [df, dr] of kingAdj) {
    const nf = f + df
    const nr = r + dr
    if (!inBounds(nf, nr)) continue
    const nsq = coordToSquare(nf, nr)
    if (position[nsq] === (byColor + 'K')) return true
  }
  if (attackedBySliding(position, square, byColor, [[1,0],[-1,0],[0,1],[0,-1]])) return true
  if (attackedBySliding(position, square, byColor, [[1,1],[1,-1],[-1,1],[-1,-1]])) return true
  return false
}

const applyMove = (position, from, to, promoteTo, epTarget) => {
  const next = { ...position }
  const piece = next[from]
  if (!piece) return next
  if (piece[1] === 'P' && epTarget && to === epTarget && !position[to]) {
    const file = to[0]
    const rank = Number(to[1])
    const behind = piece[0] === 'w' ? (rank - 1) : (rank + 1)
    const behindSq = file + String(behind)
    if (next[behindSq] && next[behindSq][1] === 'P' && next[behindSq][0] !== piece[0]) {
      delete next[behindSq]
    }
  }
  delete next[from]
  next[to] = piece
  if (piece[1] === 'P' && promoteTo) {
    const color = piece[0]
    next[to] = color + promoteTo
  }
  if (piece[1] === 'K') {
    if (from === 'e1' && to === 'g1') {
      if (next['h1'] === 'wR') {
        delete next['h1']
        next['f1'] = 'wR'
      }
    } else if (from === 'e1' && to === 'c1') {
      if (next['a1'] === 'wR') {
        delete next['a1']
        next['d1'] = 'wR'
      }
    } else if (from === 'e8' && to === 'g8') {
      if (next['h8'] === 'bR') {
        delete next['h8']
        next['f8'] = 'bR'
      }
    } else if (from === 'e8' && to === 'c8') {
      if (next['a8'] === 'bR') {
        delete next['a8']
        next['d8'] = 'bR'
      }
    }
  }
  return next
}

const isInCheck = (position, color) => {
  const ksq = getKingSquare(position, color)
  if (!ksq) return false
  const enemy = color === 'w' ? 'b' : 'w'
  return isSquareAttacked(position, ksq, enemy)
}

const computeCastlingUpdate = (castling, piece, from, next) => {
  const updated = { ...castling }
  if (piece === 'wK') {
    updated.wK = false
    updated.wQ = false
  }
  if (piece === 'bK') {
    updated.bK = false
    updated.bQ = false
  }
  if (piece === 'wR') {
    if (from === 'h1') updated.wK = false
    if (from === 'a1') updated.wQ = false
  }
  if (piece === 'bR') {
    if (from === 'h8') updated.bK = false
    if (from === 'a8') updated.bQ = false
  }
  if (updated.wK && next['h1'] !== 'wR') updated.wK = false
  if (updated.wQ && next['a1'] !== 'wR') updated.wQ = false
  if (updated.bK && next['h8'] !== 'bR') updated.bK = false
  if (updated.bQ && next['a8'] !== 'bR') updated.bQ = false
  return updated
}

const getLegalMoves = (position, from, rights, epTarget) => {
  const piece = position[from]
  if (!piece) return []
  const color = piece[0]
  const type = piece[1]
  const { f, r } = squareToCoord(from)
  const moves = []
  if (type === 'P') {
    const dir = color === 'w' ? 1 : -1
    const oneR = r + dir
    if (inBounds(f, oneR)) {
      const oneSq = coordToSquare(f, oneR)
      if (isEmpty(position, oneSq)) moves.push(oneSq)
    }
    const startRank = color === 'w' ? 1 : 6
    const twoR = r + dir * 2
    if (r === startRank && inBounds(f, twoR)) {
      const oneSq = coordToSquare(f, r + dir)
      const twoSq = coordToSquare(f, twoR)
      if (isEmpty(position, oneSq) && isEmpty(position, twoSq)) moves.push(twoSq)
    }
    for (const df of [-1, 1]) {
      const cf = f + df
      const cr = r + dir
      if (inBounds(cf, cr)) {
        const csq = coordToSquare(cf, cr)
        if (isEnemy(position, csq, color)) {
          moves.push(csq)
        } else if (epTarget && csq === epTarget) {
          const behindR = color === 'w' ? (cr - 1) : (cr + 1)
          if (inBounds(cf, behindR)) {
            const behindSq = coordToSquare(cf, behindR)
            const enemyPawn = color === 'w' ? 'bP' : 'wP'
            if (position[behindSq] === enemyPawn) {
              moves.push(csq)
            }
          }
        }
      }
    }
  } else if (type === 'N') {
    const jumps = [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]]
    for (const [df, dr] of jumps) {
      const nf = f + df
      const nr = r + dr
      if (!inBounds(nf, nr)) continue
      const nsq = coordToSquare(nf, nr)
      if (!isOwn(position, nsq, color)) moves.push(nsq)
    }
  } else if (type === 'K') {
    const adj = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
    for (const [df, dr] of adj) {
      const nf = f + df
      const nr = r + dr
      if (!inBounds(nf, nr)) continue
      const nsq = coordToSquare(nf, nr)
      if (!isOwn(position, nsq, color)) moves.push(nsq)
    }
    const enemy = color === 'w' ? 'b' : 'w'
    if (!isInCheck(position, color)) {
      if (color === 'w' && from === 'e1') {
        if (rights?.wK && position['h1'] === 'wR' && isEmpty(position, 'f1') && isEmpty(position, 'g1')) {
          if (!isSquareAttacked(position, 'e1', enemy) && !isSquareAttacked(position, 'f1', enemy) && !isSquareAttacked(position, 'g1', enemy)) {
            moves.push('g1')
          }
        }
        if (rights?.wQ && position['a1'] === 'wR' && isEmpty(position, 'd1') && isEmpty(position, 'c1') && isEmpty(position, 'b1')) {
          if (!isSquareAttacked(position, 'e1', enemy) && !isSquareAttacked(position, 'd1', enemy) && !isSquareAttacked(position, 'c1', enemy)) {
            moves.push('c1')
          }
        }
      }
      if (color === 'b' && from === 'e8') {
        if (rights?.bK && position['h8'] === 'bR' && isEmpty(position, 'f8') && isEmpty(position, 'g8')) {
          if (!isSquareAttacked(position, 'e8', enemy) && !isSquareAttacked(position, 'f8', enemy) && !isSquareAttacked(position, 'g8', enemy)) {
            moves.push('g8')
          }
        }
        if (rights?.bQ && position['a8'] === 'bR' && isEmpty(position, 'd8') && isEmpty(position, 'c8') && isEmpty(position, 'b8')) {
          if (!isSquareAttacked(position, 'e8', enemy) && !isSquareAttacked(position, 'd8', enemy) && !isSquareAttacked(position, 'c8', enemy)) {
            moves.push('c8')
          }
        }
      }
    }
  } else if (type === 'B') {
    moves.push(...slidingMoves(position, from, color, [[1,1],[1,-1],[-1,1],[-1,-1]]))
  } else if (type === 'R') {
    moves.push(...slidingMoves(position, from, color, [[1,0],[-1,0],[0,1],[0,-1]]))
  } else if (type === 'Q') {
    moves.push(...slidingMoves(position, from, color, [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]))
  }
  const final = []
  for (const to of moves) {
    const next = applyMove(position, from, to, undefined, epTarget)
    if (!isInCheck(next, color)) {
      if (type !== 'K' || !isSquareAttacked(position, to, color === 'w' ? 'b' : 'w')) {
        final.push(to)
      }
    }
  }
  return final
}

function App() {
  const [position, setPosition] = useState(initialPosition)
  const [selected, setSelected] = useState(null)
  const [targets, setTargets] = useState([])
  const [turn, setTurn] = useState('w')
  const [castling, setCastling] = useState({ wK: true, wQ: true, bK: true, bQ: true })
  const [history, setHistory] = useState([])
  const [timeline, setTimeline] = useState([{ position: initialPosition, turn: 'w', castling: { wK: true, wQ: true, bK: true, bQ: true } }])
  const [navIndex, setNavIndex] = useState(0)
  const [whiteAI, setWhiteAI] = useState(false)
  const [blackAI, setBlackAI] = useState(false)
  const [orientation, setOrientation] = useState('white')
  const [analysis, setAnalysis] = useState([])
  const [enPassantTarget, setEnPassantTarget] = useState(null)
  const [gameOver, setGameOver] = useState(false)
  const [gameResult, setGameResult] = useState(null)
  const [halfmoveClock, setHalfmoveClock] = useState(0)
  const [fullmoveNumber, setFullmoveNumber] = useState(1)
  const [repetition, setRepetition] = useState({})
  
  const [boardWidth, setBoardWidth] = useState(560)
  const boardContainerRef = useRef(null)
  const canvasRef = useRef(null)

  useEffect(() => {
    const updateSize = () => {
      if (boardContainerRef.current) {
        const height = boardContainerRef.current.clientHeight
        setBoardWidth(height)
      }
    }
    updateSize()
    window.addEventListener('resize', updateSize)
    return () => window.removeEventListener('resize', updateSize)
  }, [])

  useEffect(() => {
    const entry = timeline[navIndex]
    if (entry) {
      setPosition(entry.position)
      setTurn(entry.turn)
      setCastling(entry.castling)
      setEnPassantTarget(entry.enPassantTarget)
    }
  }, [navIndex, timeline])

  const positionToFEN = useCallback((pos, t, cr, hm, fm, epSq) => {
    const ranks = []
    const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
    for (let r = 8; r >= 1; r--) {
      let empty = 0
      let line = ''
      for (let f = 0; f < 8; f++) {
        const sq = files[f] + r
        const p = pos[sq]
        if (!p) {
          empty++
        } else {
          if (empty > 0) {
            line += String(empty)
            empty = 0
          }
          const type = p[1]
          const letter = ({ P: 'P', N: 'N', B: 'B', R: 'R', Q: 'Q', K: 'K' })[type]
          line += p[0] === 'w' ? letter : letter.toLowerCase()
        }
      }
      if (empty > 0) line += String(empty)
      ranks.push(line)
    }
    const board = ranks.join('/')
    const turnStr = t === 'w' ? 'w' : 'b'
    let castlingStr = ''
    if (cr.wK) castlingStr += 'K'
    if (cr.wQ) castlingStr += 'Q'
    if (cr.bK) castlingStr += 'k'
    if (cr.bQ) castlingStr += 'q'
    if (!castlingStr) castlingStr = '-'
    const ep = epSq || '-'
    const half = hm ?? halfmoveClock
    const full = fm ?? fullmoveNumber
    return `${board} ${turnStr} ${castlingStr} ${ep} ${half} ${full}`
  }, [halfmoveClock, fullmoveNumber])

  const analyzePosition = useCallback(async (pos, t, cr, ep, idx) => {
    try {
      const fen = positionToFEN(pos, t, cr, undefined, undefined, ep)
      const res = await fetch('http://localhost:5000/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fen, multipv: 3 })
      })
      const data = await res.json()
      setAnalysis(a => {
        const next = [...a]
        next[idx] = data
        return next
      })
    } catch (e) {
      console.log('Analysis error', e)
    }
  }, [positionToFEN])

  const aiInFlight = useRef(false)
  const lastAiMs = useRef(0)
  const movePiece = useCallback((from, to, promoteTo) => {
    if (gameOver) return
    const piece = position[from]
    if (!piece) return
    
    const captured = position[to]
    const epCapture = piece[1] === 'P' && !captured && enPassantTarget === to
    const nextPos = applyMove(position, from, to, promoteTo, enPassantTarget)
    const nextCastling = computeCastlingUpdate(castling, piece, from, nextPos)
    
    let san = ''
    if (piece[1] === 'K' && Math.abs(FILES.indexOf(from[0]) - FILES.indexOf(to[0])) === 2) {
      san = to[0] === 'g' ? 'O-O' : 'O-O-O'
    } else {
      const pLetter = piece[1] === 'P' ? '' : piece[1]
      const captureMark = (captured || epCapture) ? 'x' : ''
      san = `${pLetter}${captureMark}${to}`
    }

    const nextTurn = turn === 'w' ? 'b' : 'w'
    let nextEP = null
    if (piece[1] === 'P' && Math.abs(Number(from[1]) - Number(to[1])) === 2) {
      nextEP = from[0] + (piece[0] === 'w' ? '3' : '6')
    }

    setPosition(nextPos)
    setCastling(nextCastling)
    setTurn(nextTurn)
    setEnPassantTarget(nextEP)
    setHistory(h => [...h.slice(0, navIndex), { san, color: turn }])
    setTimeline(tl => [...tl.slice(0, navIndex + 1), { position: nextPos, turn: nextTurn, castling: nextCastling, enPassantTarget: nextEP }])
    setNavIndex(idx => idx + 1)
    
    setAnalysis(a => a.slice(0, navIndex + 1))
    analyzePosition(nextPos, nextTurn, nextCastling, nextEP, navIndex + 1)
  }, [gameOver, position, enPassantTarget, castling, turn, navIndex, analyzePosition])

  const requestAIMove = useCallback(async () => {
    if (navIndex !== timeline.length - 1) return
    if (gameOver) return
    if (aiInFlight.current) return
    aiInFlight.current = true
    const now = Date.now()
    const gap = now - lastAiMs.current
    const waitMs = gap >= 1000 ? 0 : (1000 - gap)
    if (waitMs > 0) {
      await new Promise(r => setTimeout(r, waitMs))
    }
    try {
      const fen = positionToFEN(position, turn, castling, undefined, undefined, enPassantTarget)
      const res = await fetch('http://localhost:5000/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fen })
      })
      const data = await res.json()
      const mv = data?.move || data?.bestmove
      if (mv && typeof mv === 'string' && mv.length >= 4) {
        const from = mv.slice(0, 2)
        const to = mv.slice(2, 4)
        const promoChar = mv.length >= 5 ? mv[4].toUpperCase() : undefined
        if (navIndex === timeline.length - 1) {
          const legal = getLegalMoves(position, from, castling, enPassantTarget)
          if (legal.includes(to)) {
            lastAiMs.current = Date.now()
            return { from, to, promoChar }
          }
        }
      }
    } catch (e) {
      console.log('AI request error', e)
    } finally {
      aiInFlight.current = false
    }
    return null
  }, [position, turn, castling, enPassantTarget, navIndex, timeline.length, gameOver, positionToFEN, movePiece])

  useEffect(() => {
    if (navIndex !== timeline.length - 1 || gameOver) return
    if ((turn === 'w' && whiteAI) || (turn === 'b' && blackAI)) {
      const handleAI = async () => {
        const move = await requestAIMove()
        if (move) {
          movePiece(move.from, move.to, move.promoChar)
        }
      }
      handleAI()
    }
  }, [whiteAI, blackAI, turn, navIndex, timeline.length, requestAIMove, gameOver, movePiece])

  const onSquareClick = (square) => {
    if (selected) {
      if (targets.includes(square)) {
        movePiece(selected, square)
      }
      setSelected(null)
      setTargets([])
    } else {
      const piece = position[square]
      if (piece && piece[0] === turn) {
        const legal = getLegalMoves(position, square, castling, enPassantTarget)
        setSelected(square)
        setTargets(legal)
      }
    }
  }

  const onPieceDrop = useCallback((sourceSquare, targetSquare, piece) => {
    if (piece[0] !== turn) return false
    const legal = getLegalMoves(position, sourceSquare, castling, enPassantTarget)
    if (legal.includes(targetSquare)) {
      movePiece(sourceSquare, targetSquare)
      return true
    }
    return false
  }, [turn, position, castling, enPassantTarget, movePiece])

  const resetBoard = () => {
    setPosition(initialPosition)
    setTurn('w')
    setCastling({ wK: true, wQ: true, bK: true, bQ: true })
    setHistory([])
    setTimeline([{ position: initialPosition, turn: 'w', castling: { wK: true, wQ: true, bK: true, bQ: true } }])
    setNavIndex(0)
    setEnPassantTarget(null)
    setGameOver(false)
  }

  const lastKnownEval = useRef({ percent: 50, display: { text: "0.0", side: 'w' } });

  const currentTurn = timeline[navIndex]?.turn || turn;

  const { percent: evalPercent, display: displayScore } = useMemo(() => {
    const cur = analysis[navIndex];
    if (!cur || !cur.score) {
      return lastKnownEval.current;
    }

    const s = cur.score;
    const turnOfAnalysis = currentTurn;

    // Convert to White's perspective (v is in pawns)
    let v = s.type === 'cp' ? (s.value / 100) : s.value;
    if (turnOfAnalysis === 'b') v = -v;

    let percent;
    if (s.type === 'mate') {
      percent = v > 0 ? 99.5 : 0.5;
    } else {
      // Piecewise linear mapping based on user's definition
      if (v > 10) percent = 99.5;
      else if (v >= 4) percent = 90 + ((v - 4) / 6) * 9;
      else if (v >= 0) percent = 50 + (v / 4) * 40;
      else if (v >= -4) percent = 10 + ((v + 4) / 4) * 40;
      else if (v >= -10) percent = 1 + ((v + 10) / 6) * 9;
      else percent = 0.5;
    }

    const side = v >= 0 ? 'w' : 'b';
    const text = s.type === 'mate' ? `M${Math.abs(s.value)}` : (Math.floor(Math.abs(v) * 10) / 10).toFixed(1);
    const display = { text, side };

    const result = { percent, display };
    lastKnownEval.current = result;
    return result;
  }, [analysis, navIndex, currentTurn]);

  return (
    <div className="flex flex-col h-screen bg-slate-100 font-sans overflow-hidden p-4 lg:p-6">
      <Header />
      <main className="max-w-[1600px] mx-auto w-full flex gap-6 flex-1 min-h-0">
        <LeftSidebar 
          history={history} 
          navIndex={navIndex} 
          setNavIndex={setNavIndex} 
          timeline={timeline} 
          resetBoard={resetBoard} 
        />
        <section className="flex-1 flex flex-col items-center justify-center min-w-0">
          <GameControls 
            turn={turn} 
            whiteAI={whiteAI} 
            setWhiteAI={setWhiteAI} 
            blackAI={blackAI} 
            setBlackAI={setBlackAI} 
            orientation={orientation} 
            setOrientation={setOrientation} 
          />
          <div className="board-and-eval" ref={boardContainerRef}>
            <EvaluationBar 
              percent={evalPercent} 
              display={displayScore} 
              orientation={orientation} 
            />
            <div className="chessboard-wrapper">
              <Chessboard
                id="MainBoard"
                boardWidth={boardWidth}
                position={position}
                onPieceDrop={onPieceDrop}
                onSquareClick={onSquareClick}
                boardOrientation={orientation}
                customDarkSquareStyle={{ backgroundColor: '#769656' }}
                customLightSquareStyle={{ backgroundColor: '#eeeed2' }}
                customSquareStyles={{
                  ...targets.reduce((acc, sq) => ({ ...acc, [sq]: { background: 'rgba(255, 255, 0, 0.4)' } }), {}),
                  ...(selected && { [selected]: { background: 'rgba(255, 255, 0, 0.4)' } })
                }}
              />
            </div>
          </div>
          <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mt-6">
            Click to select and move. Drag a piece anywhere. Right-click twice to draw an arrow.
          </p>
        </section>
        <RightSidebar 
          analysis={analysis} 
          navIndex={navIndex} 
          position={position} 
          turn={currentTurn} 
          castling={castling} 
          enPassantTarget={enPassantTarget} 
          timeline={timeline}
        />
      </main>
    </div>
  );
}

function Header() {
  return (
    <header className="max-w-[1600px] mx-auto w-full mb-4 flex justify-between items-center shrink-0">
      <div className="flex items-center gap-4">
        <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-indigo-200">
          <i className="fas fa-chess-knight text-xl"></i>
        </div>
        <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest hidden sm:block">Grandmaster View</p>
      </div>
      <div className="flex gap-2">
        <button className="bg-white border border-slate-200 px-4 py-2 rounded-xl text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50">PGN Database</button>
        <button className="bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700">Export Analysis</button>
      </div>
    </header>
  );
}

function LeftSidebar({ history, navIndex, setNavIndex, timeline, resetBoard }) {
  const movePairs = useMemo(() => {
    const res = []
    for (let i = 0; i < history.length; i += 2) {
      res.push({
        num: Math.floor(i / 2) + 1,
        w: history[i]?.san,
        b: history[i + 1]?.san
      })
    }
    return res
  }, [history])

  return (
    <aside className="w-64 flex flex-col gap-4 shrink-0">
      <div className="bg-white border border-slate-200 rounded-2xl flex-1 flex flex-col overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
          <h2 className="font-bold text-[10px] uppercase tracking-widest text-slate-400">Move History</h2>
          <i className="fas fa-clipboard-list text-slate-400 text-xs"></i>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-1 custom-scrollbar">
          {movePairs.map((pair, i) => (
            <div key={i} className="grid grid-cols-[25px_1fr_1fr] gap-2 items-center text-sm">
              <span className="text-[10px] text-slate-300 font-bold">{pair.num}.</span>
              <div className={`move-pill ${navIndex === i * 2 + 1 ? 'active' : 'hover:bg-slate-50'}`} onClick={() => setNavIndex(i * 2 + 1)}>{pair.w}</div>
              {pair.b && <div className={`move-pill ${navIndex === i * 2 + 2 ? 'active' : 'hover:bg-slate-50'}`} onClick={() => setNavIndex(i * 2 + 2)}>{pair.b}</div>}
            </div>
          ))}
        </div>
        <div className="p-4 border-t border-slate-100 grid grid-cols-4 gap-1">
          <button className="p-2 text-slate-400 hover:text-indigo-600" onClick={() => setNavIndex(0)}><i className="fas fa-fast-backward"></i></button>
          <button className="p-2 text-slate-400 hover:text-indigo-600" onClick={() => setNavIndex(Math.max(0, navIndex - 1))}><i className="fas fa-chevron-left"></i></button>
          <button className="p-2 text-slate-400 hover:text-indigo-600" onClick={() => setNavIndex(Math.min(timeline.length - 1, navIndex + 1))}><i className="fas fa-chevron-right"></i></button>
          <button className="p-2 text-slate-400 hover:text-indigo-600" onClick={() => setNavIndex(timeline.length - 1)}><i className="fas fa-fast-forward"></i></button>
        </div>
      </div>
      <button className="bg-slate-900 text-white py-3 rounded-xl text-xs font-bold hover:bg-black transition shadow-lg" onClick={resetBoard}>Reset Game</button>
    </aside>
  );
}

function GameControls({ turn, whiteAI, setWhiteAI, blackAI, setBlackAI, orientation, setOrientation }) {
  return (
    <div className="flex items-center gap-6 mb-6 shrink-0">
      <div className="flex items-center gap-3 bg-white p-2 px-4 rounded-xl border border-slate-200 shadow-sm">
        <span className="bg-slate-900 text-white px-2 py-0.5 rounded text-[10px] font-black uppercase">AI</span>
        <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600 cursor-pointer">
          <input type="checkbox" checked={whiteAI} onChange={e => setWhiteAI(e.target.checked)} className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" /> White AI
        </label>
        <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600 cursor-pointer">
          <input type="checkbox" checked={blackAI} onChange={e => setBlackAI(e.target.checked)} className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" /> Black AI
        </label>
      </div>
      <button className="bg-slate-900 text-white px-4 py-2 rounded-lg text-xs font-bold hover:bg-slate-800 shadow-md transition" onClick={() => setOrientation(o => o === 'white' ? 'black' : 'white')}>
        Flip Board
      </button>
      <div className="flex items-center gap-2 text-[11px] font-bold px-4 py-2 bg-white border border-slate-200 rounded-lg shadow-sm">
        <span className="text-slate-400 uppercase tracking-tighter">Turn:</span>
        <span className="text-slate-900 uppercase">{turn === 'w' ? 'White' : 'Black'}</span>
      </div>
    </div>
  );
}

function EvaluationBar({ percent, display, orientation }) {
  const { text, side } = display || { text: "0.0", side: 'w' };
  const isFlipped = orientation === 'black';

  // Determine which side of the bar is "White" and which is "Black"
  // Default (orientation: white): Bottom is White, Top is Black
  // Flipped (orientation: black): Top is White, Bottom is Black

  // Show score on the side of the advantage (side is always from White's perspective)
  const showTop = isFlipped ? (side === 'w') : (side === 'b');
  const showBottom = isFlipped ? (side === 'b') : (side === 'w');

  return (
    <div className="eval-bar-bg">
      <span className="eval-label" style={{ visibility: showTop ? 'visible' : 'hidden' }}>
        {text}
      </span>
      <div 
        className="eval-bar-fill" 
        style={{ 
          height: `${percent}%`,
          position: 'absolute',
          [isFlipped ? 'top' : 'bottom']: 0,
          [isFlipped ? 'bottom' : 'top']: 'auto',
          background: '#ffffff',
          transition: 'height 0.6s cubic-bezier(0.4, 0, 0.2, 1)'
        }} 
      ></div>
      <span className="eval-label" style={{ visibility: showBottom ? 'visible' : 'hidden' }}>
        {text}
      </span>
    </div>
  );
}

function RightSidebar({ analysis, navIndex, turn, timeline }) {
  const lastData = useRef({ analysis: null, turn: 'w' });
  if (analysis[navIndex]) {
    lastData.current = { analysis: analysis[navIndex], turn };
  }
  const cur = lastData.current.analysis;
  const analysisTurn = lastData.current.turn;

  const { scoreText, advantage } = useMemo(() => {
    if (!cur || !cur.score) {
      return { scoreText: '+0.00', advantage: { text: 'Equal', color: 'text-slate-500' } };
    }
    const s = cur.score;
    
    // Use the turn associated with the analysis itself to flip perspective
    let v = s.type === 'cp' ? (s.value / 100) : s.value;
    if (analysisTurn === 'b') v = -v;

    const scoreText = s.type === 'cp' 
        ? `${v >= 0 ? '+' : ''}${v.toFixed(2)}`
        : `#${v}`;
    
    let advantage;
    if (s.type === 'mate') {
        advantage = { text: 'Forced Mate', color: v > 0 ? 'text-emerald-500' : 'text-red-500' };
    } else if (Math.abs(v) < 0.2) {
        advantage = { text: 'Equal', color: 'text-slate-500' };
    } else if (v >= 0.2) {
        advantage = { text: 'White Adv.', color: 'text-emerald-500' };
    } else {
        advantage = { text: 'Black Adv.', color: 'text-red-500' };
    }

    return { scoreText, advantage };
  }, [cur, analysisTurn]);

  return (
    <aside className="w-80 flex flex-col gap-4 shrink-0">
      <div className="bg-white border border-slate-200 rounded-2xl flex-1 flex flex-col overflow-hidden shadow-sm">
        <div className="p-4 bg-slate-900 text-white flex justify-between items-center shrink-0">
          <h2 className="font-bold text-[10px] tracking-widest uppercase flex items-center gap-2">
            <i className="fas fa-microchip"></i> Stockfish 16.1
          </h2>
          <span className="text-[9px] font-bold opacity-70">Depth {cur?.depth || 24}</span>
        </div>
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4 custom-scrollbar">
          <div className="flex items-baseline justify-between border-b border-slate-100 pb-3">
            <span className="text-4xl font-black text-slate-900 tracking-tight">{scoreText}</span>
            <span className={`text-[10px] font-bold ${advantage.color} uppercase`}>{advantage.text}</span>
          </div>
          <div className="space-y-2">
            {cur?.lines?.map((line, i) => {
              // Also normalize individual line scores to White's perspective using the analysis turn
              let lv = line.score.type === 'cp' ? (line.score.value / 100) : line.score.value;
              if (analysisTurn === 'b') lv = -lv;
              const formattedScore = line.score.type === 'cp' 
                ? `${lv >= 0 ? '+' : ''}${lv.toFixed(2)}`
                : `#${lv}`;

              return (
                <div key={i} className="p-3 rounded-xl bg-indigo-50 border border-indigo-100 flex justify-between items-center group cursor-pointer hover:bg-indigo-100 transition">
                  <span className="text-[10px] font-black text-indigo-600 bg-white px-2 py-0.5 rounded shadow-sm">
                    {formattedScore}
                  </span>
                  <span className="text-[10px] font-mono text-indigo-900/60 truncate ml-3">{line.pv}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="p-4 border-t border-slate-100 bg-slate-50/50 shrink-0">
          <EvaluationGraph analysis={analysis} timeline={timeline} navIndex={navIndex} />
        </div>
      </div>
    </aside>
  );
}

function EvaluationGraph({ analysis, timeline, navIndex }) {
  const getPercent = (data, t) => {
    if (!data || !data.score) return 50;
    const s = data.score;
    let v = s.type === 'cp' ? (s.value / 100) : s.value;
    if (t === 'b') v = -v;
    if (s.type === 'mate') return v > 0 ? 99.5 : 0.5;
    if (v > 10) return 99.5;
    if (v >= 4) return 90 + ((v - 4) / 6) * 9;
    if (v >= 0) return 50 + (v / 4) * 40;
    if (v >= -4) return 10 + ((v + 4) / 4) * 40;
    if (v >= -10) return 1 + ((v + 10) / 6) * 9;
    return 0.5;
  };

  const points = useMemo(() => {
    return analysis.map((data, i) => {
      const t = timeline[i]?.turn;
      const p = getPercent(data, t);
      
      // Store raw score for tooltip
      let v = 0;
      if (data && data.score) {
        v = data.score.type === 'cp' ? (data.score.value / 100) : data.score.value;
        if (t === 'b') v = -v;
      }
      const scoreText = data?.score?.type === 'mate' ? `M${Math.abs(v)}` : (v >= 0 ? '+' : '') + Math.abs(v).toFixed(2);

      return { p, scoreText };
    });
  }, [analysis, timeline]);

  if (points.length < 2) {
    return (
      <div className="h-24 flex items-center justify-center text-[10px] font-bold text-slate-300 uppercase tracking-widest border-2 border-dashed border-slate-200 rounded-xl">
        Waiting for more moves...
      </div>
    );
  }

  const width = 280;
  const height = 80;
  const drawWidth = width;
  const drawHeight = height;
  
  const step = drawWidth / (points.length - 1);
  
  const dLine = points.map((pt, i) => {
    const x = i * step;
    const y = drawHeight - (pt.p / 100) * drawHeight;
    return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
  }).join(' ');

  const markerX = navIndex * step;
  const currentPt = points[navIndex] || points[points.length - 1];
  const markerY = drawHeight - (currentPt.p / 100) * drawHeight;

  return (
    <div className="space-y-2">
      <div className="flex justify-between items-center text-[9px] font-black uppercase text-slate-400 tracking-tighter">
        <span className="flex items-center gap-1.5"><i className="fas fa-chart-bar text-indigo-400"></i> Evaluation History</span>
        <span>{points.length} Moves</span>
      </div>
      <div className="relative bg-[#262421] rounded-lg overflow-hidden border border-slate-800 shadow-xl group">
        <svg width={width} height={height} className="overflow-visible">
          {/* White Advantage Area (fills from bottom) */}
          <path 
            d={`${dLine} L ${width} ${height} L 0 ${height} Z`} 
            fill="#ffffff" 
            opacity="1"
          />
          
          {/* Zero line */}
          <line x1="0" y1={height/2} x2={width} y2={height/2} stroke="#999" strokeWidth="1" opacity="0.5" />

          {/* NavIndex Marker */}
          <line x1={markerX} y1="0" x2={markerX} y2={height} stroke="#6366f1" strokeWidth="1.5" />
          
          {/* Current Eval Tooltip */}
          <g transform={`translate(${Math.min(width - 45, Math.max(5, markerX - 20))}, ${Math.max(10, markerY - 30)})`}>
            <rect width="40" height="20" rx="4" fill="white" stroke="#ccc" strokeWidth="1" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.2))" />
            <text x="20" y="14" textAnchor="middle" fontSize="9" fontWeight="bold" fill="#333">{currentPt.scoreText}</text>
            <path d="M 16 20 L 20 25 L 24 20" fill="white" stroke="#ccc" strokeWidth="1" />
          </g>
        </svg>
      </div>
    </div>
  );
}

export default App;
