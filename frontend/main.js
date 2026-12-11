import { BrowserProvider, Contract, id, parseEther, formatEther } from 'ethers'
import { mountBoard, playMatch, markEliminated, setNarrative } from './board.js'
import { BUILDER_CODE, sendAttributed } from './builderAttribution.js'

const HOUSES = ['Stark', 'Lannister', 'Targaryen']
const TX = (hash) => `https://sepolia.basescan.org/tx/${hash}`

const stockAbi = [
  'function mint(address to,uint256 amount)',
  'function approve(address spender,uint256 amount) returns (bool)',
  'function balanceOf(address) view returns (uint256)',
]
const poolAbi = [
  'function openPool(bytes32 poolId,uint8 kind)',
  'function placeBet(bytes32 poolId,uint8 house,uint256 amount)',
  'function settle(bytes32 poolId,uint8 winningHouse)',
  'function claim(bytes32 poolId)',
  'function poolInfo(bytes32) view returns (uint8 kind,uint8 status,uint256 total,uint256[3] stakes,uint8 winningHouse)',
  'function owner() view returns (address)',
  'function oracle() view returns (address)',
]
const deskAbi = [
  'function openTable(bytes32 tableId,address[3] seats,uint256 stakeAmount,uint256 autoLimitAmount,uint16 commissionBps,address commissionRecipient)',
  'function deposit(bytes32 tableId,uint8 seatIdx)',
  'function tableSeats(bytes32) view returns (address[3])',
  'function tableDeposited(bytes32) view returns (bool[3])',
  'function tables(bytes32) view returns (uint256 stake,uint256 autoLimit,uint16 commissionBps,address commissionRecipient,uint8 depositCount,uint8 status,address winner,uint8 reason,bytes32 boardHash,uint256 commissionAmount)',
  'function owner() view returns (address)',
]
const routerAbi = [
  'function routeFee(address to,uint256 amount,bytes32 note)',
  'function stock() view returns (address)',
]

const errEl = document.getElementById('err')
const addrEl = document.getElementById('addr')
const addrsEl = document.getElementById('addrs')
const poolInfoEl = document.getElementById('pool-info')
const deskInfoEl = document.getElementById('desk-info')
const progressEl = document.getElementById('progress')
const stepTitle = document.getElementById('step-title')
const stepDesc = document.getElementById('step-desc')
const networkLine = document.getElementById('network-line')
const btnPrimary = document.getElementById('btn-primary')
const btnFull = document.getElementById('btn-full')
const btnAdvisor = document.getElementById('btn-advisor')
const btnReplay = document.getElementById('btn-replay')
const btnConnectHero = document.getElementById('btn-connect-hero')

let addresses
let evidence
let provider, signer, stock, pool, desk, router
let me = ''
let isOwner = false
let step = 1
let poolId = id(`demo-${Date.now()}`)
let tableId = id(`table-${Date.now()}`)
let busy = false
let replayMode = false
const txLog = []

mountBoard(
  document.getElementById('board'),
  document.getElementById('board-narrative'),
  document.getElementById('board-status'),
)

function showErr(e) {
  console.error(e)
  errEl.textContent = e?.shortMessage || e?.reason || e?.message || String(e)
}

function log(line) {
  txLog.push(line)
  progressEl.textContent = txLog.slice(-14).join('\n')
}

function clearLog() {
  txLog.length = 0
  progressEl.textContent = ''
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

function flow() {
  return evidence?.demoFlow || {}
}

function stepMeta(n) {
  const owner = isOwner && !replayMode
  const base = {
    1: {
      title: '1 · Connect wallet',
      desc: 'Optional. Or use Replay verified demo — zero wallet, full Sepolia proof.',
      cta: 'Connect MetaMask',
    },
    2: {
      title: '2 · Mint demo stock',
      desc: 'Mint mSTOCK — stand-in for any Base tokenized stock used as stake currency.',
      cta: 'Mint 1000 mSTOCK',
    },
    3: {
      title: '3 · Lock desk fees',
      desc: 'Open a three-seat table and deposit the same stock. Then optionally Route advisor fee.',
      cta: 'Open desk + deposit ×3',
    },
    4: {
      title: '4 · Open spectator pool',
      desc: owner
        ? 'Open FirstEliminated market (fresh poolId each run).'
        : 'Verified on Sepolia by oracle — show evidence (cannot open new pools without owner).',
      cta: owner ? 'Open pool' : 'Show pool evidence',
    },
    5: {
      title: '5 · Place spectator bets',
      desc: owner
        ? 'Bet mSTOCK on Stark and Lannister (who falls first).'
        : 'Verified bets locked mSTOCK into the pool — show BaseScan links.',
      cta: owner ? 'Bet Stark + Lannister' : 'Show bets evidence',
    },
    6: {
      title: '6 · Play board → settle',
      desc: owner
        ? 'Replay the off-chain match, then oracle settles FirstEliminated = Stark.'
        : 'Board result settles the market — not the ticker. Replay match + verified settle tx.',
      cta: owner ? 'Play board + settle' : 'Replay board + settle evidence',
    },
    7: {
      title: '7 · Claim winnings',
      desc: owner
        ? 'Winners claim pro-rata share of the pot in mSTOCK.'
        : 'Verified claim paid spectators in mSTOCK. FirstEliminated = Stark · not price.',
      cta: owner ? 'Claim' : 'Show claim evidence',
    },
  }
  return base[n]
}

function setStep(n) {
  step = n
  document.querySelectorAll('.step').forEach((el) => {
    const s = Number(el.dataset.step)
    el.classList.toggle('is-active', s === step)
    el.classList.toggle('is-done', s < step)
  })
  const meta = stepMeta(step)
  stepTitle.textContent = meta.title
  stepDesc.textContent = meta.desc
  btnPrimary.textContent = meta.cta
  if (step === 1) {
    btnPrimary.disabled = busy
  } else if (step >= 4 && !isOwner) {
    btnPrimary.disabled = busy || !evidence
  } else {
    btnPrimary.disabled = busy || !signer
  }
  updateSideBtns()
}

function updateSideBtns() {
  btnAdvisor.disabled = busy || !signer
  btnFull.disabled = busy || !signer || !isOwner
  btnFull.title = isOwner
    ? 'Runs mint → desk → pool → bets → board settle → claim'
    : 'Needs deployer/oracle. Use Replay verified demo instead.'
  btnReplay.disabled = busy || !evidence
  if (networkLine) {
    networkLine.textContent = isOwner
      ? 'Chain 84532 · deployer/oracle connected — live full demo available'
      : 'Chain 84532 · verified txs in evidence.json · Replay needs no wallet'
  }
}

function showVerifiedPanels() {
  const f = flow()
  poolInfoEl.textContent = [
    'Verified on Sepolia (evidence.json)',
    'kind: FirstEliminated  status: Settled',
    'winningHouse: Stark (FirstEliminated)',
    `openPool: ${TX(f.openPool)}`,
    `betStark: ${TX(f.betStark)}`,
    `betLannister: ${TX(f.betLannister)}`,
    `settle: ${TX(f.settle)}`,
    `claim: ${TX(f.claim)}`,
  ].join('\n')
  deskInfoEl.textContent = [
    'Verified desk lock (same mSTOCK)',
    `openTable: ${TX(f.openTable)}`,
    ...(f.deposits || []).map((h, i) => `deposit[${i}]: ${TX(h)}`),
  ].join('\n')
}

async function loadAddresses() {
  const res = await fetch('./addresses.json')
  addresses = await res.json()
  addresses.builderCode = addresses.builderCode || BUILDER_CODE
  addrsEl.textContent = JSON.stringify(addresses, null, 2)
}

/** Contract write with ERC-8021 Builder Code suffix. */
async function sendTx(contract, method, args, label) {
  const tx = await sendAttributed(signer, contract, method, args)
  return waitTx(tx, label)
}

async function loadEvidence() {
  const res = await fetch('./evidence.json')
  evidence = await res.json()
  log('Loaded evidence.json — Replay verified demo ready')
}

async function ensureChain() {
  const net = await provider.getNetwork()
  if (Number(net.chainId) === 84532) return
  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: '0x14a34' }],
    })
  } catch {
    await window.ethereum.request({
      method: 'wallet_addEthereumChain',
      params: [{
        chainId: '0x14a34',
        chainName: 'Base Sepolia',
        nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
        rpcUrls: ['https://sepolia.base.org'],
        blockExplorerUrls: ['https://sepolia.basescan.org'],
      }],
    })
  }
  provider = new BrowserProvider(window.ethereum)
}

async function connect() {
  if (!window.ethereum) throw new Error('MetaMask required')
  provider = new BrowserProvider(window.ethereum)
  await provider.send('eth_requestAccounts', [])
  await ensureChain()
  signer = await provider.getSigner()
  me = await signer.getAddress()
  addrEl.textContent = me
  stock = new Contract(addresses.MockStock, stockAbi, signer)
  pool = new Contract(addresses.SpectatorPool, poolAbi, signer)
  desk = new Contract(addresses.DeskEscrow, deskAbi, signer)
  router = new Contract(addresses.AdvisorStockRouter, routerAbi, signer)
  const owner = await pool.owner()
  const oracle = await pool.oracle()
  isOwner = me.toLowerCase() === owner.toLowerCase() || me.toLowerCase() === oracle.toLowerCase()
  replayMode = false
  log(`connected ${me.slice(0, 10)}… owner=${isOwner}`)
  await refresh()
  setStep(Math.max(step, 2))
}

async function refresh() {
  if (!pool) {
    if (evidence) showVerifiedPanels()
    else {
      poolInfoEl.textContent = '(replay or connect)'
      deskInfoEl.textContent = '(replay or connect)'
    }
    return
  }
  try {
    const info = await pool.poolInfo(poolId)
    const wh = Number(info.winningHouse)
    const status = Number(info.status)
    poolInfoEl.textContent = [
      `poolId: ${poolId}`,
      `kind: FirstEliminated  status: ${status}`,
      `total: ${formatEther(info.total)} mSTOCK`,
      `stakes: ${HOUSES.map((h, i) => `${h}=${formatEther(info.stakes[i])}`).join(' · ')}`,
      `winningHouse: ${wh === 255 ? '—' : HOUSES[wh]}`,
    ].join('\n')
    if (status === 1 && wh < 3) markEliminated(wh)
  } catch {
    poolInfoEl.textContent = `poolId: ${poolId}\n(not opened yet — use Replay for verified pool)`
  }
  try {
    const seats = await desk.tableSeats(tableId)
    const dep = await desk.tableDeposited(tableId)
    const t = await desk.tables(tableId)
    const st = Number(t.status ?? t[5])
    deskInfoEl.textContent = [
      `tableId: ${tableId}`,
      `status: ${st} (2=Locked)`,
      `deposited: ${[...dep].map(Boolean).join(', ')}`,
      `seats: ${seats.map((s) => s.slice(0, 8) + '…').join(' · ')}`,
    ].join('\n')
  } catch {
    deskInfoEl.textContent = `tableId: ${tableId}\n(not opened yet)`
  }
}

async function waitTx(tx, label) {
  log(`${label}… ${tx.hash.slice(0, 12)}…`)
  await tx.wait()
  log(`✓ ${label}  ${TX(tx.hash)}`)
  return tx.hash
}

async function doMint() {
  await sendTx(stock, 'mint', [me, parseEther('1000')], 'mint')
  setStep(3)
}

async function doDesk() {
  tableId = id(`table-${Date.now()}`)
  const stake = parseEther('5')
  await sendTx(
    desk,
    'openTable',
    [tableId, [me, me, me], stake, parseEther('1000000'), 500, me],
    'openTable',
  )
  await sendTx(stock, 'approve', [addresses.DeskEscrow, parseEther('20')], 'approve desk')
  for (let i = 0; i < 3; i++) {
    await sendTx(desk, 'deposit', [tableId, i], `deposit seat ${i}`)
  }
  await refresh()
  setStep(4)
  log('Desk locked in same mSTOCK. Optional: Route advisor fee.')
}

async function doAdvisorRoute() {
  if (!router || !stock) throw new Error('Connect wallet first')
  const amount = parseEther('1')
  const note = id('advisor-fee-demo')
  await sendTx(stock, 'approve', [addresses.AdvisorStockRouter, amount], 'approve advisor router')
  await sendTx(router, 'routeFee', [me, amount, note], 'routeFee (advisor → stock)')
  log('AdvisorStockRouter: thin fee route — not the Agentic pitch.')
}

async function doOpenPool() {
  poolId = id(`demo-${Date.now()}`)
  await sendTx(pool, 'openPool', [poolId, 0], 'openPool FirstEliminated')
  await refresh()
  setStep(5)
}

async function doBets() {
  const amtStark = parseEther('10')
  const amtLan = parseEther('5')
  await sendTx(stock, 'approve', [addresses.SpectatorPool, amtStark + amtLan], 'approve pool')
  await sendTx(pool, 'placeBet', [poolId, 0, amtStark], 'bet Stark 10')
  await sendTx(pool, 'placeBet', [poolId, 1, amtLan], 'bet Lannister 5')
  await refresh()
  setStep(6)
}

async function doBoardAndSettle() {
  setNarrative('Playing off-chain match…')
  const { winningHouse } = await playMatch()
  await sendTx(pool, 'settle', [poolId, winningHouse], `settle FirstEliminated=${HOUSES[winningHouse]}`)
  markEliminated(winningHouse)
  await refresh()
  setStep(7)
}

async function doClaim() {
  await sendTx(pool, 'claim', [poolId], 'claim')
  await refresh()
  setNarrative('Claimed. Same stock token paid spectators — board decided the market, not price.')
  log('Demo complete.')
}

function showEvidenceStep(n) {
  const f = flow()
  showVerifiedPanels()
  if (n === 4) {
    log(`✓ openPool (verified)  ${TX(f.openPool)}`)
    log('FirstEliminated market — oracle-owned open, already on Sepolia.')
  } else if (n === 5) {
    log(`✓ approvePool  ${TX(f.approvePool)}`)
    log(`✓ betStark 10 mSTOCK  ${TX(f.betStark)}`)
    log(`✓ betLannister 5 mSTOCK  ${TX(f.betLannister)}`)
  } else if (n === 7) {
    log(`✓ claim  ${TX(f.claim)}`)
    log('FirstEliminated = Stark · paid in mSTOCK · not price.')
    log('Verified loop complete · ./evidence.json')
    setNarrative('Claimed on-chain. Same stock token paid spectators — board decided the market, not price.')
  }
}

async function showBoardSettleEvidence() {
  const f = flow()
  setNarrative('Playing off-chain match… board decides settlement.')
  const { winningHouse } = await playMatch()
  markEliminated(winningHouse)
  log(`✓ settle FirstEliminated=${HOUSES[winningHouse]}  ${TX(f.settle)}`)
  log('Settlement follows the board — never the ticker.')
  setNarrative(`FirstEliminated = ${HOUSES[winningHouse]} · paid in mSTOCK · not price.`)
  showVerifiedPanels()
}

async function runEvidenceStep(n) {
  if (n === 4 || n === 5 || n === 7) {
    showEvidenceStep(n)
    if (n < 7) setStep(n + 1)
  } else if (n === 6) {
    await showBoardSettleEvidence()
    setStep(7)
  }
}

async function runReplay() {
  if (!evidence) throw new Error('evidence.json not loaded')
  replayMode = true
  isOwner = false
  document.body.classList.add('is-replaying')
  clearLog()
  errEl.textContent = ''
  log('Replay verified demo — Base Sepolia evidence (no wallet)')
  log(`Track: ${evidence.track}`)
  log(evidence.notes || 'Board settles the market — never stock price.')

  try {
    setStep(1)
    await sleep(400)
    log('1 · Connect skipped — using verified oracle txs')

    setStep(2)
    await sleep(350)
    log('2 · Mint — MockStock stands in for Base tokenized equity')

    setStep(3)
    await sleep(350)
    const f = flow()
    log(`✓ openTable  ${TX(f.openTable)}`)
    for (let i = 0; i < (f.deposits || []).length; i++) {
      log(`✓ deposit seat ${i}  ${TX(f.deposits[i])}`)
    }
    log('Same mSTOCK locks desk fees.')

    setStep(4)
    await sleep(400)
    showEvidenceStep(4)

    setStep(5)
    await sleep(400)
    showEvidenceStep(5)

    setStep(6)
    await showBoardSettleEvidence()

    setStep(7)
    await sleep(300)
    showEvidenceStep(7)
    showVerifiedPanels()
  } finally {
    document.body.classList.remove('is-replaying')
  }
}

async function runStep() {
  if (busy) return
  busy = true
  errEl.textContent = ''
  updateSideBtns()
  btnPrimary.disabled = true
  try {
    if (step === 1) await connect()
    else if (step === 2) await doMint()
    else if (step === 3) await doDesk()
    else if (step >= 4 && step <= 7) {
      if (isOwner && !replayMode) {
        if (step === 4) await doOpenPool()
        else if (step === 5) await doBets()
        else if (step === 6) await doBoardAndSettle()
        else if (step === 7) await doClaim()
      } else {
        await runEvidenceStep(step)
      }
    }
  } catch (e) {
    showErr(e)
  } finally {
    busy = false
    setStep(step)
  }
}

async function runFullDemo() {
  if (busy || !isOwner) return
  busy = true
  errEl.textContent = ''
  replayMode = false
  btnPrimary.disabled = true
  updateSideBtns()
  try {
    if (!signer) await connect()
    setStep(2)
    await doMint()
    await doDesk()
    await doOpenPool()
    await doBets()
    await doBoardAndSettle()
    await doClaim()
  } catch (e) {
    showErr(e)
  } finally {
    busy = false
    setStep(step)
  }
}

btnPrimary.onclick = () => runStep()
btnFull.onclick = () => runFullDemo()
btnAdvisor.onclick = async () => {
  if (busy || !signer) return
  busy = true
  errEl.textContent = ''
  updateSideBtns()
  try {
    await doAdvisorRoute()
  } catch (e) {
    showErr(e)
  } finally {
    busy = false
    setStep(step)
  }
}
btnReplay.onclick = async () => {
  if (busy) return
  busy = true
  errEl.textContent = ''
  updateSideBtns()
  btnPrimary.disabled = true
  try {
    await runReplay()
  } catch (e) {
    showErr(e)
  } finally {
    busy = false
    setStep(step)
  }
}
btnConnectHero.onclick = () => {
  setStep(1)
  runStep()
}
function wirePlayBoard(el) {
  if (!el) return
  el.onclick = () => {
    playMatch().catch(showErr)
  }
}
wirePlayBoard(document.getElementById('btn-play-board'))
wirePlayBoard(document.getElementById('btn-play-board-hero'))

document.querySelectorAll('.step').forEach((el) => {
  el.onclick = () => {
    if (busy) return
    setStep(Number(el.dataset.step))
  }
})

Promise.all([loadAddresses(), loadEvidence()])
  .then(() => {
    showVerifiedPanels()
    setStep(1)
  })
  .catch(showErr)
