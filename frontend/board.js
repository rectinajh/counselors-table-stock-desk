/**
 * Off-chain Ice & Fire board — same circular Sanren face as Counselor's Table (Celo).
 * Art + node coords from the three-house chess map; scripted Stark-first elim for demo.
 */

import setup from './sanren-pieces.json'

const HOUSES = ['Stark', 'Lannister', 'Targaryen']
const SEAT_INK = ['#c22a2f', '#1e2422', '#1f8a4c']
const FACE = 'Georgia, "Times New Roman", "Noto Serif", serif'
const VB = setup.vb // [x,y,w,h]
const PIECE_R = setup.pieceR * 1.05

let root
let narrativeEl
let pieces // [{node,seat,label,badge,x,y}]
let statuses = ['alive', 'alive', 'alive']
let highlight = null // {x1,y1,x2,y2}
let playing = false

function cloneSetup() {
  return setup.pieces.map((p) => ({ ...p }))
}

export function mountBoard(container, narrative) {
  root = container
  narrativeEl = narrative
  pieces = cloneSetup()
  statuses = ['alive', 'alive', 'alive']
  highlight = null
  render()
  setNarrative('Board off-chain · Counselor\'s Table circular three-house chess. Settlement never follows stock price.')
}

export function setNarrative(text) {
  if (narrativeEl) narrativeEl.textContent = text
}

function pieceGroup(p) {
  const ink = SEAT_INK[p.seat] || '#1a1a1a'
  const elim = statuses[p.seat] === 'eliminated'
  const check = statuses[p.seat] === 'check' && p.label === 'K'
  const r = PIECE_R
  return `
    <g transform="translate(${p.x} ${p.y})" ${elim ? 'opacity="0.22"' : ''} ${check ? 'class="piece-check"' : ''}>
      <circle cy="${r * 0.28}" r="${r * 0.98}" fill="#3d2814" opacity="0.5"/>
      <circle r="${r}" fill="url(#woodFace)"/>
      <circle r="${r - 1.2}" fill="none" stroke="#8a6a3e" stroke-width="2"/>
      <circle r="${r - 6}" fill="none" stroke="${ink}" stroke-width="1.2" opacity="0.55"/>
      <text text-anchor="middle" dominant-baseline="central" y="0.6"
        fill="${ink}" font-size="${r * 1.15}" font-weight="700" font-family="${FACE}">${p.label}</text>
      ${p.badge ? `<text x="${r * 0.46}" y="${r * 0.52}" text-anchor="middle" dominant-baseline="central"
        fill="${ink}" font-size="${r * 0.38}" font-weight="700" font-family="${FACE}"
        stroke="#efe4c8" stroke-width="${r * 0.1}" paint-order="stroke fill">${p.badge}</text>` : ''}
    </g>
  `
}

function statusChips() {
  // sit just outside the rim in viewBox space
  const spots = [
    { x: 0, y: VB[1] + 36, seat: 0 },
    { x: VB[0] + 110, y: VB[1] + VB[3] - 48, seat: 1 },
    { x: VB[0] + VB[2] - 110, y: VB[1] + VB[3] - 48, seat: 2 },
  ]
  return spots.map(({ x, y, seat }) => {
    const st = statuses[seat]
    const color = st === 'eliminated' ? '#c0392b' : SEAT_INK[seat]
    return `
      <g transform="translate(${x},${y})">
        <rect x="-54" y="-14" width="108" height="28" rx="4"
          fill="rgba(12,10,8,0.82)" stroke="${color}" stroke-width="1.6"/>
        <text text-anchor="middle" y="-1" fill="${color}" font-size="13" font-weight="700" font-family="${FACE}">${HOUSES[seat]}</text>
        <text text-anchor="middle" y="11" fill="${st === 'eliminated' ? '#f0a0a0' : 'rgba(232,223,208,0.75)'}" font-size="10">${st}</text>
      </g>`
  }).join('')
}

function render() {
  if (!root) return
  const [vx, vy, vw, vh] = VB
  root.innerHTML = `
    <svg class="board-svg" viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Counselor's Table circular three-house board">
      <defs>
        <radialGradient id="woodFace" cx="32%" cy="26%" r="70%">
          <stop offset="0%" stop-color="#fffdf6"/>
          <stop offset="55%" stop-color="#f0e0c0"/>
          <stop offset="100%" stop-color="#d4b480"/>
        </radialGradient>
      </defs>
      <image href="./board/straight-circle-empty.webp"
        x="${-610.7}" y="${-610.7}" width="${1221.4}" height="${1221.4}"
        preserveAspectRatio="xMidYMid meet"/>
      ${highlight ? `
        <line x1="${highlight.x1}" y1="${highlight.y1}" x2="${highlight.x2}" y2="${highlight.y2}"
          stroke="#c0392b" stroke-width="8" stroke-opacity="0.85" stroke-dasharray="18 12"/>
        <circle cx="${highlight.x2}" cy="${highlight.y2}" r="${PIECE_R + 10}"
          fill="rgba(192,57,43,0.18)" stroke="#c0392b" stroke-width="5"/>
      ` : ''}
      ${pieces.map(pieceGroup).join('')}
      ${statusChips()}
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
  pieces = pieces.filter((p) => !(p.seat === houseId && p.label === 'K'))
  highlight = null
  render()
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

/** Scripted: Targaryen rook threatens Stark king → Stark first eliminated. */
export async function playMatch() {
  if (playing) return { winningHouse: 0 }
  playing = true
  try {
    pieces = cloneSetup()
    statuses = ['alive', 'alive', 'alive']
    highlight = null
    render()
    setNarrative('Opening — Stark, Lannister, Targaryen on the circular board.')
    await sleep(800)

    const starkK = pieces.find((p) => p.seat === 0 && p.label === 'K')
    const targR = pieces.find((p) => p.seat === 2 && p.label === 'R')
    statuses = ['check', 'alive', 'alive']
    if (starkK && targR) {
      highlight = { x1: targR.x, y1: targR.y, x2: starkK.x, y2: starkK.y }
    }
    render()
    setNarrative('Stark king under fire — check across the rivers.')
    await sleep(1100)

    if (starkK && targR) {
      pieces = pieces.filter((p) => p.node !== starkK.node)
      const rook = pieces.find((p) => p.node === targR.node)
      if (rook) {
        rook.x = starkK.x
        rook.y = starkK.y
        rook.node = starkK.node
      }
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
