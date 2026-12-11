/**
 * Off-chain Ice & Fire triangular chess map (visual demo — not a full rules engine).
 * Lattice + wooden piece discs with house ink; scripted Stark-first elimination.
 */

const W = 420
const H = 400
const FACE = 'Georgia, "Cormorant Garamond", "Times New Roman", serif'

const HOUSES = [
  { id: 0, name: 'Stark', ink: '#2a4a62', rim: '#7a9bb0' },
  { id: 1, name: 'Lannister', ink: '#7a1810', rim: '#c9a227' },
  { id: 2, name: 'Targaryen', ink: '#6b1a12', rim: '#c45c26' },
]

/** Equilateral triangle vertices: top, BL, BR */
const V = [
  { x: 210, y: 36 },
  { x: 36, y: 360 },
  { x: 384, y: 360 },
]

/** Barycentric → canvas */
function bary(a, b, c) {
  return {
    x: a * V[0].x + b * V[1].x + c * V[2].x,
    y: a * V[0].y + b * V[1].y + c * V[2].y,
  }
}

/** Build triangular lattice nodes (rows 0..N). */
function buildLattice(n = 6) {
  const nodes = []
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= n - i; j++) {
      const k = n - i - j
      const a = i / n
      const b = j / n
      const c = k / n
      nodes.push({ id: nodes.length, i, j, k, ...bary(a, b, c) })
    }
  }
  return nodes
}

const LATTICE = buildLattice(6)

/** Starting pieces: nodeId → { house, label } */
function initialPieces() {
  // Corner camps on n=6 lattice:
  // Stark (top): high i — nodes near V0
  // Lannister (BL): high j
  // Targaryen (BR): high k
  const find = (i, j, k) => LATTICE.find((n) => n.i === i && n.j === j && n.k === k).id
  return new Map([
    // Stark camp
    [find(6, 0, 0), { house: 0, label: 'K' }],
    [find(5, 1, 0), { house: 0, label: 'R' }],
    [find(5, 0, 1), { house: 0, label: 'R' }],
    [find(4, 1, 1), { house: 0, label: 'N' }],
    [find(4, 2, 0), { house: 0, label: 'P' }],
    [find(4, 0, 2), { house: 0, label: 'P' }],
    // Lannister
    [find(0, 6, 0), { house: 1, label: 'K' }],
    [find(1, 5, 0), { house: 1, label: 'R' }],
    [find(0, 5, 1), { house: 1, label: 'R' }],
    [find(1, 4, 1), { house: 1, label: 'N' }],
    [find(2, 4, 0), { house: 1, label: 'P' }],
    [find(0, 4, 2), { house: 1, label: 'P' }],
    // Targaryen
    [find(0, 0, 6), { house: 2, label: 'K' }],
    [find(1, 0, 5), { house: 2, label: 'R' }],
    [find(0, 1, 5), { house: 2, label: 'R' }],
    [find(1, 1, 4), { house: 2, label: 'N' }],
    [find(2, 0, 4), { house: 2, label: 'P' }],
    [find(0, 2, 4), { house: 2, label: 'P' }],
  ])
}

let root
let narrativeEl
let pieces = initialPieces()
let statuses = ['alive', 'alive', 'alive']
let highlight = null // { from, to } node ids
let playing = false

export function mountBoard(container, narrative) {
  root = container
  narrativeEl = narrative
  pieces = initialPieces()
  statuses = ['alive', 'alive', 'alive']
  highlight = null
  render()
  setNarrative('Board off-chain · three-house triangle chess. Settlement never follows stock price.')
}

function setNarrative(text) {
  if (narrativeEl) narrativeEl.textContent = text
}

function edgeLines() {
  // Draw lines along constant i, j, or k
  const n = 6
  const segs = []
  const at = (i, j, k) => LATTICE.find((p) => p.i === i && p.j === j && p.k === k)
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j < n - i; j++) {
      const a = at(i, j, n - i - j)
      const b = at(i, j + 1, n - i - j - 1)
      if (a && b) segs.push([a, b])
    }
  }
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i < n - j; i++) {
      const a = at(i, j, n - i - j)
      const b = at(i + 1, j, n - i - j - 1)
      if (a && b) segs.push([a, b])
    }
  }
  for (let k = 0; k <= n; k++) {
    for (let i = 0; i < n - k; i++) {
      const j = n - k - i
      const a = at(i, j, k)
      const b = at(i + 1, j - 1, k)
      if (a && b) segs.push([a, b])
    }
  }
  return segs
}

function pieceDisc(x, y, house, label, opts = {}) {
  const h = HOUSES[house]
  const r = opts.r ?? 14
  const dim = opts.dim ? ' opacity="0.28"' : ''
  const check = opts.check ? ` class="piece-check"` : ''
  return `
    <g transform="translate(${x},${y})"${dim}${check}>
      <circle cy="1.6" r="${r}" fill="#3d2814" opacity="0.45"/>
      <circle r="${r}" fill="url(#woodFace)"/>
      <circle r="${r - 1}" fill="none" stroke="#8a6a3e" stroke-width="1.4"/>
      <circle r="${r - 3.2}" fill="none" stroke="${h.rim}" stroke-width="1.1" opacity="0.85"/>
      <text text-anchor="middle" dominant-baseline="central" y="0.5"
        fill="${h.ink}" font-size="${r * 1.15}" font-weight="700" font-family="${FACE}">${label}</text>
    </g>
  `
}

function campBadge(house, pos) {
  const h = HOUSES[house]
  const st = statuses[house]
  return `
    <g class="camp-badge" data-house="${house}" data-status="${st}" transform="translate(${pos.x},${pos.y})">
      <rect x="-36" y="-11" width="72" height="22" rx="3"
        fill="rgba(12,10,8,0.72)" stroke="${h.rim}" stroke-width="1.2"/>
      <text text-anchor="middle" y="4" fill="${h.rim}" font-size="11" font-weight="600" font-family="${FACE}">${h.name}</text>
      <text text-anchor="middle" y="18" fill="${st === 'eliminated' ? '#f0a0a0' : 'rgba(232,223,208,0.65)'}" font-size="9">${st}</text>
    </g>
  `
}

function render() {
  if (!root) return
  const segs = edgeLines()
  const badgePos = [
    { x: 210, y: 18 },
    { x: 52, y: 378 },
    { x: 368, y: 378 },
  ]

  root.innerHTML = `
    <svg class="board-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Three-house triangular chess board">
      <defs>
        <linearGradient id="woodBoard" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#c9a66e"/>
          <stop offset="45%" stop-color="#e4c898"/>
          <stop offset="100%" stop-color="#a67c45"/>
        </linearGradient>
        <radialGradient id="woodFace" cx="32%" cy="28%" r="72%">
          <stop offset="0%" stop-color="#fffdf6"/>
          <stop offset="55%" stop-color="#f0e0c0"/>
          <stop offset="100%" stop-color="#d4b480"/>
        </radialGradient>
        <filter id="boardShade" x="-5%" y="-5%" width="110%" height="115%">
          <feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#000" flood-opacity="0.45"/>
        </filter>
      </defs>

      <polygon points="${V.map((p) => `${p.x},${p.y}`).join(' ')}"
        fill="url(#woodBoard)" stroke="#5a3c1c" stroke-width="3" filter="url(#boardShade)"/>
      <polygon points="${V.map((p) => `${p.x},${p.y}`).join(' ')}"
        fill="none" stroke="#efe4c8" stroke-width="1.2" opacity="0.35"/>

      ${segs.map(([a, b]) => `
        <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"
          stroke="#5c4020" stroke-opacity="0.45" stroke-width="1"/>
      `).join('')}

      ${LATTICE.map((n) => `
        <circle cx="${n.x}" cy="${n.y}" r="2.2" fill="#4a3218" opacity="0.55"/>
      `).join('')}

      ${highlight ? (() => {
        const a = LATTICE[highlight.from]
        const b = LATTICE[highlight.to]
        return `
          <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"
            stroke="#c0392b" stroke-width="3" stroke-opacity="0.85" stroke-dasharray="6 4"/>
          <circle cx="${b.x}" cy="${b.y}" r="18" fill="rgba(192,57,43,0.22)" stroke="#c0392b" stroke-width="2"/>
        `
      })() : ''}

      ${[...pieces.entries()].map(([nid, p]) => {
        const n = LATTICE[nid]
        const elim = statuses[p.house] === 'eliminated'
        const check = statuses[p.house] === 'check' && p.label === 'K'
        return pieceDisc(n.x, n.y, p.house, p.label, { dim: elim, check })
      }).join('')}

      ${HOUSES.map((h) => campBadge(h.id, badgePos[h.id])).join('')}
    </svg>
  `
}

export function setStatuses(next) {
  statuses = next
  render()
}

export function markEliminated(houseId) {
  statuses = ['alive', 'alive', 'alive']
  statuses[houseId] = 'eliminated'
  // remove that house's king if still present
  for (const [nid, p] of [...pieces.entries()]) {
    if (p.house === houseId && p.label === 'K') pieces.delete(nid)
  }
  highlight = null
  render()
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

/** Scripted replay: Targaryen rook takes Stark king → FirstEliminated = Stark. */
export async function playMatch() {
  if (playing) return { winningHouse: 0 }
  playing = true
  try {
    pieces = initialPieces()
    statuses = ['alive', 'alive', 'alive']
    highlight = null
    render()
    setNarrative('Opening — three houses on the triangle board.')
    await sleep(800)

    // Find Stark K and a Targaryen R for the attack line
    let starkK = null
    let targR = null
    for (const [nid, p] of pieces) {
      if (p.house === 0 && p.label === 'K') starkK = nid
      if (p.house === 2 && p.label === 'R' && targR == null) targR = nid
    }

    statuses = ['check', 'alive', 'alive']
    highlight = starkK != null && targR != null ? { from: targR, to: starkK } : null
    render()
    setNarrative('Stark king under fire — check along the fire flank.')
    await sleep(1100)

    if (starkK != null && targR != null) {
      pieces.delete(starkK)
      // move rook onto king's square
      const rook = pieces.get(targR)
      pieces.delete(targR)
      if (rook) pieces.set(starkK, rook)
    }
    statuses = ['eliminated', 'alive', 'alive']
    highlight = null
    render()
    setNarrative('Stark eliminated first. Market: FirstEliminated → Stark. (Board only — not the ticker.)')
    await sleep(1000)

    setNarrative('Lannister and Targaryen still stand. Oracle may settle the spectator pool.')
    await sleep(400)
    return { winningHouse: 0 }
  } finally {
    playing = false
  }
}

export { setNarrative }
