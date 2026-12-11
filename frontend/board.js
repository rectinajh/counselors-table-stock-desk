/**
 * Off-chain Ice & Fire board — Counselor's Table circular Sanren map
 * (BoardFace SVG: Stark / Lannister / Targaryen — not Wei/Shu/Wu).
 */

import setup from './sanren-pieces.json'

const HOUSES = ['Stark', 'Lannister', 'Targaryen']
const SEAT_INK = ['#c22a2f', '#1e2422', '#1f8a4c']
const FACE = 'Georgia, "Times New Roman", "Noto Serif", serif'
const PIECE_R = setup.pieceR * 1.08

/** Tight crop around the rim + house labels (no white square padding). */
const VB = (() => {
  const [x, y, w, h] = setup.vb
  const l = 0.07
  const r = 0.07
  const t = 0.05
  const b = 0.06
  return [x + w * l, y + h * t, w * (1 - l - r), h * (1 - t - b)]
})()

let root
let narrativeEl
let statusEl
let pieces
let statuses = ['alive', 'alive', 'alive']
let highlight = null
let playing = false

function cloneSetup() {
  return setup.pieces.map((p) => ({ ...p }))
}

export function mountBoard(container, narrative, statusRow) {
  root = container
  narrativeEl = narrative
  statusEl = statusRow || null
  pieces = cloneSetup()
  statuses = ['alive', 'alive', 'alive']
  highlight = null
  render()
  renderStatus()
  setNarrative('Board off-chain · circular three-house chess (Stark · Lannister · Targaryen). Settlement never follows stock price.')
}

export function setNarrative(text) {
  if (narrativeEl) narrativeEl.textContent = text
}

function renderStatus() {
  if (!statusEl) return
  statusEl.innerHTML = HOUSES.map((name, seat) => {
    const st = statuses[seat]
    const ink = SEAT_INK[seat]
    return `<span class="house-chip" data-status="${st}" style="--ink:${ink}"><b>${name}</b> ${st}</span>`
  }).join('')
}

function pieceGroup(p) {
  const ink = SEAT_INK[p.seat] || '#1a1a1a'
  const elim = statuses[p.seat] === 'eliminated'
  const check = statuses[p.seat] === 'check' && p.label === 'K'
  const r = PIECE_R
  return `
    <g transform="translate(${p.x} ${p.y})" ${elim ? 'opacity="0.2"' : ''} ${check ? 'class="piece-check"' : ''}>
      <circle cy="${r * 0.28}" r="${r * 0.98}" fill="#3d2814" opacity="0.45"/>
      <circle r="${r}" fill="url(#woodFace)"/>
      <circle r="${r - 1}" fill="none" stroke="#8a6a3e" stroke-width="1.8"/>
      <circle r="${r - 5.5}" fill="none" stroke="${ink}" stroke-width="1.15" opacity="0.5"/>
      <text text-anchor="middle" dominant-baseline="central" y="0.5"
        fill="${ink}" font-size="${r * 1.12}" font-weight="700" font-family="${FACE}">${p.label}</text>
      ${p.badge ? `<text x="${r * 0.48}" y="${r * 0.5}" text-anchor="middle" dominant-baseline="central"
        fill="${ink}" font-size="${r * 0.36}" font-weight="700" font-family="${FACE}"
        stroke="#efe4c8" stroke-width="${r * 0.09}" paint-order="stroke fill">${p.badge}</text>` : ''}
    </g>
  `
}

function render() {
  if (!root) return
  const [vx, vy, vw, vh] = VB
  // BoardFace native coords: circle centered at 0, rim ~610.7; SVG file viewBox -720..720
  const face = 720
  root.innerHTML = `
    <svg class="board-svg" viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Ice and Fire circular three-house board">
      <defs>
        <radialGradient id="woodFace" cx="32%" cy="26%" r="70%">
          <stop offset="0%" stop-color="#fffdf6"/>
          <stop offset="55%" stop-color="#f0e0c0"/>
          <stop offset="100%" stop-color="#d4b480"/>
        </radialGradient>
        <clipPath id="boardClip">
          <circle cx="0" cy="0" r="620"/>
        </clipPath>
      </defs>
      <circle cx="0" cy="0" r="622" fill="#14110e"/>
      <image href="./board/icefire-circle.svg"
        x="${-face}" y="${-face}" width="${face * 2}" height="${face * 2}"
        preserveAspectRatio="xMidYMid meet" clip-path="url(#boardClip)"/>
      ${highlight ? `
        <line x1="${highlight.x1}" y1="${highlight.y1}" x2="${highlight.x2}" y2="${highlight.y2}"
          stroke="#c0392b" stroke-width="8" stroke-opacity="0.88" stroke-dasharray="18 12"/>
        <circle cx="${highlight.x2}" cy="${highlight.y2}" r="${PIECE_R + 12}"
          fill="rgba(192,57,43,0.16)" stroke="#c0392b" stroke-width="5"/>
      ` : ''}
      <g clip-path="url(#boardClip)">
        ${pieces.map(pieceGroup).join('')}
      </g>
    </svg>
  `
  renderStatus()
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

export async function playMatch() {
  if (playing) return { winningHouse: 0 }
  playing = true
  try {
    pieces = cloneSetup()
    statuses = ['alive', 'alive', 'alive']
    highlight = null
    render()
    setNarrative('Opening — Stark, Lannister, and Targaryen on the circular board.')
    await sleep(750)

    const starkK = pieces.find((p) => p.seat === 0 && p.label === 'K')
    const targR = pieces.find((p) => p.seat === 2 && p.label === 'R')
    statuses = ['check', 'alive', 'alive']
    if (starkK && targR) {
      highlight = { x1: targR.x, y1: targR.y, x2: starkK.x, y2: starkK.y }
    }
    render()
    setNarrative('Stark king under fire — check across Trident / Wall / Bay.')
    await sleep(1050)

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
    await sleep(950)

    setNarrative('Lannister and Targaryen still stand. Oracle may settle the spectator pool.')
    await sleep(350)
    return { winningHouse: 0 }
  } finally {
    playing = false
  }
}
