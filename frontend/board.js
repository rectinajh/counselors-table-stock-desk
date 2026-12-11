/**
 * Off-chain Ice & Fire triangular chess map (visual demo).
 * Clean lattice + spaced wooden discs; scripted Stark-first elimination.
 */

const VB = { x: -24, y: -48, w: 468, h: 460 }
const FACE = 'Georgia, "Cormorant Garamond", "Times New Roman", serif'
const N = 5 // coarser lattice → clearer spacing

const HOUSES = [
  { id: 0, name: 'Stark', ink: '#1e3a4c', rim: '#8eb4c8' },
  { id: 1, name: 'Lannister', ink: '#6b140c', rim: '#d4af37' },
  { id: 2, name: 'Targaryen', ink: '#5c120c', rim: '#e07040' },
]

/** Equilateral triangle: top, BL, BR (inset so badges fit outside) */
const V = [
  { x: 210, y: 52 },
  { x: 48, y: 348 },
  { x: 372, y: 348 },
]

function bary(a, b, c) {
  return {
    x: a * V[0].x + b * V[1].x + c * V[2].x,
    y: a * V[0].y + b * V[1].y + c * V[2].y,
  }
}

function buildLattice(n) {
  const nodes = []
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= n - i; j++) {
      const k = n - i - j
      nodes.push({ id: nodes.length, i, j, k, ...bary(i / n, j / n, k / n) })
    }
  }
  return nodes
}

const LATTICE = buildLattice(N)

function at(i, j, k) {
  return LATTICE.find((p) => p.i === i && p.j === j && p.k === k)
}

function initialPieces() {
  const id = (i, j, k) => at(i, j, k).id
  // 5 pieces / house — corner K, edge Rooks, inner N, one P — no pile-up
  return new Map([
    [id(5, 0, 0), { house: 0, label: 'K' }],
    [id(4, 1, 0), { house: 0, label: 'R' }],
    [id(4, 0, 1), { house: 0, label: 'R' }],
    [id(3, 1, 1), { house: 0, label: 'N' }],
    [id(3, 2, 0), { house: 0, label: 'P' }],

    [id(0, 5, 0), { house: 1, label: 'K' }],
    [id(1, 4, 0), { house: 1, label: 'R' }],
    [id(0, 4, 1), { house: 1, label: 'R' }],
    [id(1, 3, 1), { house: 1, label: 'N' }],
    [id(2, 3, 0), { house: 1, label: 'P' }],

    [id(0, 0, 5), { house: 2, label: 'K' }],
    [id(1, 0, 4), { house: 2, label: 'R' }],
    [id(0, 1, 4), { house: 2, label: 'R' }],
    [id(1, 1, 3), { house: 2, label: 'N' }],
    [id(2, 0, 3), { house: 2, label: 'P' }],
  ])
}

let root
let narrativeEl
let pieces = initialPieces()
let statuses = ['alive', 'alive', 'alive']
let highlight = null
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

export function setNarrative(text) {
  if (narrativeEl) narrativeEl.textContent = text
}

function edgeLines() {
  const segs = []
  for (let i = 0; i <= N; i++) {
    for (let j = 0; j < N - i; j++) {
      const a = at(i, j, N - i - j)
      const b = at(i, j + 1, N - i - j - 1)
      if (a && b) segs.push([a, b])
    }
  }
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i < N - j; i++) {
      const a = at(i, j, N - i - j)
      const b = at(i + 1, j, N - i - j - 1)
      if (a && b) segs.push([a, b])
    }
  }
  for (let k = 0; k <= N; k++) {
    for (let i = 0; i < N - k; i++) {
      const j = N - k - i
      const a = at(i, j, k)
      const b = at(i + 1, j - 1, k)
      if (a && b) segs.push([a, b])
    }
  }
  return segs
}

function pieceDisc(x, y, house, label, opts = {}) {
  const h = HOUSES[house]
  const r = 12.5
  const dim = opts.dim ? ' opacity="0.22"' : ''
  const pulse = opts.check ? ' class="piece-check"' : ''
  return `
    <g transform="translate(${x},${y})"${dim}${pulse}>
      <circle cy="1.4" r="${r}" fill="#2a1a0c" opacity="0.4"/>
      <circle r="${r}" fill="url(#woodFace)"/>
      <circle r="${r - 0.8}" fill="none" stroke="#7a5a32" stroke-width="1.3"/>
      <circle r="${r - 3}" fill="none" stroke="${h.rim}" stroke-width="1.15"/>
      <text text-anchor="middle" dominant-baseline="central" y="0.4"
        fill="${h.ink}" font-size="15" font-weight="700" font-family="${FACE}">${label}</text>
    </g>
  `
}

function campBadge(house, x, y) {
  const h = HOUSES[house]
  const st = statuses[house]
  const stColor = st === 'eliminated' ? '#f0a0a0' : st === 'check' ? '#e8b060' : 'rgba(232,223,208,0.7)'
  return `
    <g class="camp-badge" data-house="${house}" data-status="${st}" transform="translate(${x},${y})">
      <rect x="-40" y="-14" width="80" height="28" rx="4"
        fill="rgba(10,8,6,0.88)" stroke="${h.rim}" stroke-width="1.4"/>
      <text text-anchor="middle" y="-1" fill="${h.rim}" font-size="12" font-weight="700" font-family="${FACE}">${h.name}</text>
      <text text-anchor="middle" y="11" fill="${stColor}" font-size="10">${st}</text>
    </g>
  `
}

function render() {
  if (!root) return
  const segs = edgeLines()
  // badges well outside the wood face
  const badges = [
    [210, -22],
    [28, 378],
    [392, 378],
  ]

  root.innerHTML = `
    <svg class="board-svg" viewBox="${VB.x} ${VB.y} ${VB.w} ${VB.h}" role="img" aria-label="Three-house triangular chess board">
      <defs>
        <linearGradient id="woodBoard" x1="0.15" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stop-color="#d4b07a"/>
          <stop offset="40%" stop-color="#e8d0a0"/>
          <stop offset="100%" stop-color="#b88950"/>
        </linearGradient>
        <radialGradient id="woodFace" cx="30%" cy="26%" r="70%">
          <stop offset="0%" stop-color="#fffef8"/>
          <stop offset="50%" stop-color="#f2e4c4"/>
          <stop offset="100%" stop-color="#d8bc88"/>
        </radialGradient>
        <filter id="boardShade" x="-8%" y="-8%" width="116%" height="120%">
          <feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#000" flood-opacity="0.5"/>
        </filter>
      </defs>

      <polygon points="${V.map((p) => `${p.x},${p.y}`).join(' ')}"
        fill="url(#woodBoard)" stroke="#4a3018" stroke-width="3.5" filter="url(#boardShade)"/>
      <polygon points="${V.map((p) => `${p.x},${p.y}`).join(' ')}"
        fill="none" stroke="#f5ecd8" stroke-width="1.4" opacity="0.4"/>

      ${segs.map(([a, b]) => `
        <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"
          stroke="#5a3c1c" stroke-opacity="0.38" stroke-width="1.05"/>
      `).join('')}

      ${LATTICE.map((n) => `
        <circle cx="${n.x}" cy="${n.y}" r="2.4" fill="#3d2814" opacity="0.5"/>
      `).join('')}

      ${highlight ? (() => {
        const a = LATTICE[highlight.from]
        const b = LATTICE[highlight.to]
        return `
          <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"
            stroke="#c0392b" stroke-width="3.2" stroke-opacity="0.9" stroke-dasharray="7 5"/>
          <circle cx="${b.x}" cy="${b.y}" r="17" fill="rgba(192,57,43,0.2)" stroke="#c0392b" stroke-width="2.2"/>
        `
      })() : ''}

      ${[...pieces.entries()].map(([nid, p]) => {
        const n = LATTICE[nid]
        const elim = statuses[p.house] === 'eliminated'
        const check = statuses[p.house] === 'check' && p.label === 'K'
        return pieceDisc(n.x, n.y, p.house, p.label, { dim: elim, check })
      }).join('')}

      ${HOUSES.map((h, i) => campBadge(h.id, badges[i][0], badges[i][1])).join('')}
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
  for (const [nid, p] of [...pieces.entries()]) {
    if (p.house === houseId && p.label === 'K') pieces.delete(nid)
  }
  highlight = null
  render()
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

export async function playMatch() {
  if (playing) return { winningHouse: 0 }
  playing = true
  try {
    pieces = initialPieces()
    statuses = ['alive', 'alive', 'alive']
    highlight = null
    render()
    setNarrative('Opening — three houses on the triangle board.')
    await sleep(750)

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
    await sleep(1050)

    if (starkK != null && targR != null) {
      pieces.delete(starkK)
      const rook = pieces.get(targR)
      pieces.delete(targR)
      if (rook) pieces.set(starkK, rook)
    }
    statuses = ['eliminated', 'alive', 'alive']
    highlight = null
    render()
    setNarrative('Stark eliminated first. Market: FirstEliminated → Stark. (Board only — not the ticker.)')
    await sleep(950)

    setNarrative('Lannister and Targaryen still stand. Oracle may settle the spectator pool.')
    await sleep(350)
    return { winningHouse: 0 }
  } finally {
    playing = false
  }
}
