import { BrowserProvider, Contract, id, parseEther, formatEther } from 'ethers'

const HOUSES = ['Stark', 'Lannister', 'Targaryen']
const POOL_ID = id('demo-match-1')
const TABLE_ID = id('demo-table-1')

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
]
const deskAbi = [
  'function openTable(bytes32 tableId,address[3] seats,uint256 stakeAmount,uint256 autoLimitAmount,uint16 commissionBps,address commissionRecipient)',
  'function deposit(bytes32 tableId,uint8 seatIdx)',
  'function tableSeats(bytes32) view returns (address[3])',
  'function tableDeposited(bytes32) view returns (bool[3])',
]

const errEl = document.getElementById('err')
const addrEl = document.getElementById('addr')
const addrsEl = document.getElementById('addrs')
const poolInfoEl = document.getElementById('pool-info')
const deskInfoEl = document.getElementById('desk-info')

let addresses
let provider, signer, stock, pool, desk

function showErr(e) {
  console.error(e)
  errEl.textContent = e?.shortMessage || e?.reason || e?.message || String(e)
}

async function loadAddresses() {
  const res = await fetch('./addresses.json')
  addresses = await res.json()
  addrsEl.textContent = JSON.stringify(addresses, null, 2)
}

async function connect() {
  if (!window.ethereum) throw new Error('MetaMask required')
  provider = new BrowserProvider(window.ethereum)
  await provider.send('eth_requestAccounts', [])
  const net = await provider.getNetwork()
  if (Number(net.chainId) !== 84532) {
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
  signer = await provider.getSigner()
  addrEl.textContent = await signer.getAddress()
  stock = new Contract(addresses.MockStock, stockAbi, signer)
  pool = new Contract(addresses.SpectatorPool, poolAbi, signer)
  desk = new Contract(addresses.DeskEscrow, deskAbi, signer)
  await refresh()
}

async function refresh() {
  if (!pool) return
  try {
    const info = await pool.poolInfo(POOL_ID)
    const wh = Number(info.winningHouse)
    poolInfoEl.textContent = [
      `poolId: ${POOL_ID}`,
      `kind: ${info.kind} status: ${info.status}`,
      `total: ${formatEther(info.total)} mSTOCK`,
      `stakes: ${HOUSES.map((h, i) => `${h}=${formatEther(info.stakes[i])}`).join(' · ')}`,
      `winningHouse: ${wh === 255 ? '—' : HOUSES[wh]}`,
    ].join('\n')
  } catch {
    poolInfoEl.textContent = '(pool not opened yet)'
  }
  try {
    const seats = await desk.tableSeats(TABLE_ID)
    const dep = await desk.tableDeposited(TABLE_ID)
    deskInfoEl.textContent = [
      `tableId: ${TABLE_ID}`,
      `seats: ${seats.join(', ')}`,
      `deposited: ${[...dep].map(Boolean).join(', ')}`,
    ].join('\n')
  } catch {
    deskInfoEl.textContent = '(table not opened yet)'
  }
}

document.getElementById('btn-connect').onclick = () => connect().catch(showErr)

document.getElementById('btn-mint').onclick = async () => {
  try {
    const me = await signer.getAddress()
    const tx = await stock.mint(me, parseEther('1000'))
    await tx.wait()
    await refresh()
  } catch (e) { showErr(e) }
}

document.getElementById('btn-open-pool').onclick = async () => {
  try {
    const tx = await pool.openPool(POOL_ID, 0)
    await tx.wait()
    await refresh()
  } catch (e) { showErr(e) }
}

document.getElementById('btn-bet').onclick = async () => {
  try {
    const amt = parseEther(String(document.getElementById('bet-amt').value || '10'))
    const house = Number(document.getElementById('house').value)
    const a1 = await stock.approve(addresses.SpectatorPool, amt)
    await a1.wait()
    const tx = await pool.placeBet(POOL_ID, house, amt)
    await tx.wait()
    await refresh()
  } catch (e) { showErr(e) }
}

document.getElementById('btn-settle-pool').onclick = async () => {
  try {
    const tx = await pool.settle(POOL_ID, 0)
    await tx.wait()
    await refresh()
  } catch (e) { showErr(e) }
}

document.getElementById('btn-claim').onclick = async () => {
  try {
    const tx = await pool.claim(POOL_ID)
    await tx.wait()
    await refresh()
  } catch (e) { showErr(e) }
}

document.getElementById('btn-open-desk').onclick = async () => {
  try {
    const me = await signer.getAddress()
    const stake = parseEther(String(document.getElementById('desk-stake').value || '5'))
    const tx = await desk.openTable(TABLE_ID, [me, me, me], stake, parseEther('1000000'), 500, me)
    await tx.wait()
    await refresh()
  } catch (e) { showErr(e) }
}

document.getElementById('btn-deposit').onclick = async () => {
  try {
    const stake = parseEther(String(document.getElementById('desk-stake').value || '5'))
    const dep = await desk.tableDeposited(TABLE_ID)
    let seat = 0
    for (let i = 0; i < 3; i++) {
      if (!dep[i]) { seat = i; break }
    }
    const a1 = await stock.approve(addresses.DeskEscrow, stake)
    await a1.wait()
    const tx = await desk.deposit(TABLE_ID, seat)
    await tx.wait()
    await refresh()
  } catch (e) { showErr(e) }
}

loadAddresses().catch(showErr)
