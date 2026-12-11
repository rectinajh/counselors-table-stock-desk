# Counselor's Table — Stock Desk (Base)

**Base Stocks Maxxing 2026** · Track: **Programmable Stock Markets**

Ice & Fire three-house chess (**Stark / Lannister / Targaryen**) stays **off-chain**. On-chain we lock **one** tokenized-stock ERC-20 for:

1. **SpectatorPool** — bet who falls first (`FirstEliminated`) or who lasts (`LastStanding`)
2. **DeskEscrow** — same stock as table fees / seat stakes
3. **AdvisorStockRouter** — thin counselor-fee → stock route (not the Agentic pitch)

Settlement follows the **board result only** — never stock price moves. Unlike TICKR-style “stocks as teams by ticker,” houses are match participants; the stock token is just stake currency (swap in any Base tokenized stock later).

## Demo video

<video src="https://rectinajh.github.io/counselors-table-stock-desk/demo.mp4" controls playsinline preload="metadata" width="100%" poster="https://rectinajh.github.io/counselors-table-stock-desk/demo-poster.jpg">
  <a href="https://rectinajh.github.io/counselors-table-stock-desk/demo.html">Play demo video</a>
</video>

**[▶ Play on GitHub Pages](https://rectinajh.github.io/counselors-table-stock-desk/demo.html)** · [Download MP4](https://rectinajh.github.io/counselors-table-stock-desk/demo.mp4)

## Demo

- Live UI: https://rectinajh.github.io/counselors-table-stock-desk/
- **Judge path:** open the page → **Replay verified demo** (no deployer wallet). Optional: connect any wallet to mint / lock desk / route advisor fee.
- Evidence: [`docs/evidence.json`](docs/evidence.json)
- Network: **Base Sepolia** (`84532`)
- Builder Code: `bc_cn1394js`

| Contract | Address |
|----------|---------|
| MockStock | [`0x9Cbe0de60e325347bfCE7517410B8728eA78b3cA`](https://sepolia.basescan.org/address/0x9Cbe0de60e325347bfCE7517410B8728eA78b3cA) |
| SpectatorPool | [`0x07215B977D8636A273b0Cb3eCc5915329A3534f0`](https://sepolia.basescan.org/address/0x07215B977D8636A273b0Cb3eCc5915329A3534f0) |
| DeskEscrow | [`0x844CC7FB86732287896a184A0eCeeEB035C08758`](https://sepolia.basescan.org/address/0x844CC7FB86732287896a184A0eCeeEB035C08758) |
| AdvisorStockRouter | [`0x2E8F7858e2e29ffA49D40fCd112DD67b5dD088cB`](https://sepolia.basescan.org/address/0x2E8F7858e2e29ffA49D40fCd112DD67b5dD088cB) |

## Dev

```bash
forge test
forge script script/Deploy.s.sol:Deploy --rpc-url $BASE_SEPOLIA_RPC --broadcast --private-key $PK

cd frontend && npm i && npm run build
# Sync dist → docs/ for GitHub Pages (workflow uploads docs/)
```

## Houses

| Id | House |
|----|-------|
| 0 | Stark |
| 1 | Lannister |
| 2 | Targaryen |

## License

MIT
