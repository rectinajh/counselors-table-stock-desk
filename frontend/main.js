import { BrowserProvider, Contract, id, parseEther, formatEther } from 'ethers'
import { mountBoard, playMatch, markEliminated, setNarrative } from './board.js'

const HOUSES = ['Stark', 'Lannister', 'Targaryen']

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

const STEPS = {
  1: {
    title: '1 · Connect wallet',
    desc: 'Switch to Base Sepolia and connect MetaMask.',
    cta: 'Connect MetaMask',
  },
  2: {
    title: '2 · Mint demo stock',
    desc: 'Mint mSTOCK — one tokenized stock as stake currency for pool and desk.',
    cta: 'Mint 1000 mSTOCK',
  },
  3: {
    title: '3 · Lock desk fees',
    desc: 'Open a three-seat table and deposit the same stock for all seats (solo demo).',
    cta: 'Open desk + deposit ×3',
  },
  4: {
    title: '4 · Open spectator pool',
    desc: 'Open FirstEliminated market (fresh poolId each run). Owner wallet required.',
    cta: 'Open pool',
  },
  5: {
    title: '5 · Place spectator bets',
    desc: 'Bet mSTOCK on Stark and Lannister (who falls first).',
    cta: 'Bet Stark + Lannister',
  },
  6: {
    title: '6 · Play board → settle',
    desc: 'Replay the off-chain match, then oracle settles FirstEliminated = Stark.',
    cta: 'Play board + settle',
  },
  7: {
    title: '7 · Claim winnings',
    desc: 'Winners claim pro-rata share of the pot in mSTOCK.',
    cta: 'Claim',
  },
}

const errEl = document.getElementById('err')
const addrEl = document.getElementById('addr')
const addrsEl = document.getElementById('addrs')
const poolInfoEl = document.getElementById('pool-info')
const deskInfoEl = document.getElementById('desk-info')
const progressEl = document.getElementById('progress')
const stepTitle = document.getElementById('step-title')
const stepDesc = document.getElementById('step-desc')
const btnPrimary = document.getElementById('btn-primary')
const btnFull = document.getElementById('btn-full')

let addresses
let provider, signer, stock, pool, desk
let me = ''
let isOwner = false
let step = 1
let poolId = id(`demo-${Date.now()}`)
let tableId = id(`table-${Date.now()}`)
let busy = false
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
  progressEl.textContent = txLog.slice(-12).join('\n')
}

function setStep(n) {
  step = n
  document.querySelectorAll('.step').forEach((el) => {
    const s = Number(el.dataset.step)
    el.classList.toggle('is-active', s === step)
    el.classList.toggle('is-done', s < step)
  })
  const meta = STEPS[step]
  stepTitle.textContent = meta.title
  stepDesc.textContent = meta.desc
  btnPrimary.textContent = meta.cta
  btnPrimary.disabled = busy || (step > 1 && !signer)
  updateFullBtn()
}

function updateFullBtn() {
  btnFull.disabled = busy || !signer || !isOwner
  btnFull.title = isOwner
    ? 'Runs mint → desk → pool → bets → board settle → claim'
    : 'Connect the deployer/oracle wallet to run the full on-chain demo'
}

async function loadAddresses() {
  const res = await fetch('./addresses.json')
  addresses = await res.json()
  addrsEl.textContent = JSON.stringify(addresses, null, 2)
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
  const owner = await pool.owner()
  const oracle = await pool.oracle()
  isOwner = me.toLowerCase() === owner.toLowerCase() || me.toLowerCase() === oracle.toLowerCase()
  log(`connected ${me.slice(0, 10)}… owner=${isOwner}`)
  await refresh()
  setStep(Math.max(step, 2))
}

async function refresh() {
  if (!pool) {
    poolInfoEl.textContent = '(connect wallet)'
    deskInfoEl.textContent = '(connect wallet)'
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
    poolInfoEl.textContent = `poolId: ${poolId}\n(not opened yet)`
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
  log(`✓ ${label}  https://sepolia.basescan.org/tx/${tx.hash}`)
  return tx.hash
}

async function doMint() {
  const tx = await stock.mint(me, parseEther('1000'))
  await waitTx(tx, 'mint')
  setStep(3)
}

async function doDesk() {
  tableId = id(`table-${Date.now()}`)
  const stake = parseEther('5')
  const txOpen = await desk.openTable(tableId, [me, me, me], stake, parseEther('1000000'), 500, me)
  await waitTx(txOpen, 'openTable')
  const a1 = await stock.approve(addresses.DeskEscrow, parseEther('20'))
  await waitTx(a1, 'approve desk')
  for (let i = 0; i < 3; i++) {
    const tx = await desk.deposit(tableId, i)
    await waitTx(tx, `deposit seat ${i}`)
  }
  await refresh()
  setStep(4)
}

async function doOpenPool() {
  poolId = id(`demo-${Date.now()}`)
  const tx = await pool.openPool(poolId, 0)
  await waitTx(tx, 'openPool FirstEliminated')
  await refresh()
  setStep(5)
}

async function doBets() {
  const amtStark = parseEther('10')
  const amtLan = parseEther('5')
  const a1 = await stock.approve(addresses.SpectatorPool, amtStark + amtLan)
  await waitTx(a1, 'approve pool')
  const t1 = await pool.placeBet(poolId, 0, amtStark)
  await waitTx(t1, 'bet Stark 10')
  const t2 = await pool.placeBet(poolId, 1, amtLan)
  await waitTx(t2, 'bet Lannister 5')
  await refresh()
  setStep(6)
}

async function doBoardAndSettle() {
  setNarrative('Playing off-chain match…')
  const { winningHouse } = await playMatch()
  const tx = await pool.settle(poolId, winningHouse)
  await waitTx(tx, `settle FirstEliminated=${HOUSES[winningHouse]}`)
  markEliminated(winningHouse)
  await refresh()
  setStep(7)
}

async function doClaim() {
  const tx = await pool.claim(poolId)
  await waitTx(tx, 'claim')
  await refresh()
  setNarrative('Claimed. Same stock token paid spectators — board decided the market, not price.')
  log('Demo complete.')
}

async function runStep() {
  if (busy) return
  busy = true
  errEl.textContent = ''
  updateFullBtn()
  btnPrimary.disabled = true
  try {
    if (step === 1) await connect()
    else if (step === 2) await doMint()
    else if (step === 3) await doDesk()
    else if (step === 4) await doOpenPool()
    else if (step === 5) await doBets()
    else if (step === 6) await doBoardAndSettle()
    else if (step === 7) await doClaim()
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
  btnPrimary.disabled = true
  updateFullBtn()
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
document.getElementById('btn-play-board').onclick = () => {
  playMatch().catch(showErr)
}

document.querySelectorAll('.step').forEach((el) => {
  el.onclick = () => {
    if (busy) return
    setStep(Number(el.dataset.step))
  }
})

loadAddresses()
  .then(() => setStep(1))
  .catch(showErr)
