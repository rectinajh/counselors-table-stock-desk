/** Off-chain Ice & Fire triangle board map + scripted elimination replay. */

const HOUSES = [
  { id: 0, name: 'Stark', short: 'S', color: '#7a9bb0' },
  { id: 1, name: 'Lannister', short: 'L', color: '#c9a227' },
  { id: 2, name: 'Targaryen', short: 'T', color: '#c45c26' },
]

/** Equilateral-ish triangle camps: top Stark, bottom-left Lannister, bottom-right Targaryen */
const CAMPS = [
  { cx: 200, cy: 72 },
  { cx: 78, cy: 248 },
  { cx: 322, cy: 248 },
]

let root
let narrativeEl
let playing = false

export function mountBoard(container, narrative) {
  root = container
  narrativeEl = narrative
  root.innerHTML = `
    <svg class="board-svg" viewBox="0 0 400 320" role="img" aria-label="Three-house Ice and Fire board">
      <defs>
        <linearGradient id="tableFill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#1a2830"/>
          <stop offset="50%" stop-color="#241810"/>
          <stop offset="100%" stop-color="#1c1418"/>
        </linearGradient>
        <filter id="softGlow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="3" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>
      <polygon class="table-face" points="200,28 48,292 352,292" fill="url(#tableFill)" stroke="rgba(232,223,208,0.28)" stroke-width="2"/>
      <line x1="200" y1="28" x2="200" y2="200" stroke="rgba(232,223,208,0.12)" stroke-width="1"/>
      <line x1="48" y1="292" x2="200" y2="200" stroke="rgba(232,223,208,0.12)" stroke-width="1"/>
      <line x1="352" y1="292" x2="200" y2="200" stroke="rgba(232,223,208,0.12)" stroke-width="1"/>
      <circle cx="200" cy="200" r="10" fill="rgba(232,223,208,0.08)" stroke="rgba(232,223,208,0.2)"/>
      ${HOUSES.map((h, i) => campGroup(h, CAMPS[i])).join('')}
    </svg>
  `
  setStatuses(['alive', 'alive', 'alive'])
  setNarrative('Board off-chain · three houses at one table. Settlement never follows stock price.')
}

function campGroup(h, pos) {
  const pawns = [
    { dx: -22, dy: 18 },
    { dx: 22, dy: 18 },
    { dx: 0, dy: 36 },
  ]
  return `
    <g class="camp" data-house="${h.id}" transform="translate(${pos.cx},${pos.cy})">
      <circle class="camp-ring" r="42" fill="none" stroke="${h.color}" stroke-opacity="0.35" stroke-width="2"/>
      <circle class="king" r="16" fill="${h.color}" filter="url(#softGlow)"/>
      <text class="king-letter" text-anchor="middle" dominant-baseline="central" fill="#1a1510" font-size="14" font-weight="700">${h.short}</text>
      ${pawns.map((p, idx) => `
        <circle class="pawn" data-pawn="${idx}" cx="${p.dx}" cy="${p.dy}" r="6" fill="${h.color}" fill-opacity="0.75"/>
      `).join('')}
      <text class="camp-label" y="-52" text-anchor="middle" fill="${h.color}" font-size="13" font-weight="600">${h.name}</text>
      <text class="camp-status" y="58" text-anchor="middle" fill="rgba(232,223,208,0.7)" font-size="11">alive</text>
    </g>
  `
}

export function setNarrative(text) {
  if (narrativeEl) narrativeEl.textContent = text
}

export function setStatuses(statuses) {
  // statuses: 'alive' | 'check' | 'eliminated'
  HOUSES.forEach((h, i) => {
    const g = root?.querySelector(`.camp[data-house="${h.id}"]`)
    if (!g) return
    g.dataset.status = statuses[i]
    const st = g.querySelector('.camp-status')
    if (st) st.textContent = statuses[i]
    g.classList.toggle('is-check', statuses[i] === 'check')
    g.classList.toggle('is-eliminated', statuses[i] === 'eliminated')
  })
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

/** Scripted 4-beat replay: Stark falls first (FirstEliminated). */
export async function playMatch({ onBeat } = {}) {
  if (playing) return { winningHouse: 0 }
  playing = true
  try {
    setStatuses(['alive', 'alive', 'alive'])
    setNarrative('Opening — Stark, Lannister, and Targaryen face the triangle.')
    onBeat?.(0)
    await sleep(900)

    setStatuses(['check', 'alive', 'alive'])
    setNarrative('Stark king under fire — check on the ice flank.')
    onBeat?.(1)
    await sleep(1100)

    setStatuses(['eliminated', 'alive', 'alive'])
    setNarrative('Stark eliminated first. Market: FirstEliminated → Stark. (Board only — not the ticker.)')
    onBeat?.(2)
    await sleep(1000)

    setStatuses(['eliminated', 'alive', 'alive'])
    setNarrative('Lannister and Targaryen still stand. Oracle may settle the spectator pool.')
    onBeat?.(3)
    await sleep(400)
    return { winningHouse: 0 }
  } finally {
    playing = false
  }
}

export function markEliminated(houseId) {
  const statuses = ['alive', 'alive', 'alive']
  statuses[houseId] = 'eliminated'
  setStatuses(statuses)
}
