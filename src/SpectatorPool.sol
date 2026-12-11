// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20Minimal} from "./IERC20Minimal.sol";

/// @notice Spectators lock one tokenized-stock ERC-20 betting Ice & Fire houses.
/// Houses: Stark=0, Lannister=1, Targaryen=2.
/// Markets: FirstEliminated (who falls first) or LastStanding (who lasts).
/// Settlement follows the off-chain board oracle — never stock price.
contract SpectatorPool {
    enum MarketKind {
        FirstEliminated,
        LastStanding
    }

    enum Status {
        Open,
        Settled,
        Cancelled
    }

    // Stark=0, Lannister=1, Targaryen=2
    uint8 public constant HOUSE_COUNT = 3;

    struct Pool {
        MarketKind kind;
        Status status;
        uint256 total;
        uint256[3] stakes; // per house
        uint8 winningHouse; // set on settle; 255 if cancelled/refund
        mapping(address => uint256[3]) bets;
        address[] bettors;
        mapping(address => bool) seenBettor;
    }

    IERC20Minimal public immutable stock;
    address public owner;
    address public oracle;

    mapping(bytes32 => Pool) private _pools;

    event PoolOpened(bytes32 indexed poolId, MarketKind kind);
    event Bet(bytes32 indexed poolId, address indexed bettor, uint8 house, uint256 amount);
    event Settled(bytes32 indexed poolId, uint8 winningHouse, uint256 total);
    event Cancelled(bytes32 indexed poolId);
    event Claimed(bytes32 indexed poolId, address indexed bettor, uint256 payout);
    event OracleUpdated(address indexed oracle);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    error NotOwner();
    error NotOracle();
    error BadStatus();
    error BadHouse();
    error BadAmount();
    error TransferFailed();
    error NothingToClaim();
    error PoolExists();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyOracle() {
        if (msg.sender != oracle) revert NotOracle();
        _;
    }

    constructor(address stock_, address oracle_) {
        require(stock_ != address(0), "stock");
        stock = IERC20Minimal(stock_);
        owner = msg.sender;
        oracle = oracle_;
    }

    function setOracle(address oracle_) external onlyOwner {
        oracle = oracle_;
        emit OracleUpdated(oracle_);
    }

    function transferOwnership(address newOwner) external onlyOwner {
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }

    function openPool(bytes32 poolId, MarketKind kind) external onlyOwner {
        Pool storage p = _pools[poolId];
        if (p.status != Status.Open || p.total != 0 || p.bettors.length != 0) {
            // fresh pool: status Open + zero total is default; reject if already used
            if (p.total != 0 || p.bettors.length != 0 || p.status == Status.Settled || p.status == Status.Cancelled) {
                revert PoolExists();
            }
        }
        // mark as opened by setting kind (and keep Open)
        p.kind = kind;
        p.status = Status.Open;
        p.winningHouse = 255;
        emit PoolOpened(poolId, kind);
    }

    function placeBet(bytes32 poolId, uint8 house, uint256 amount) external {
        Pool storage p = _pools[poolId];
        if (p.status != Status.Open) revert BadStatus();
        if (house >= HOUSE_COUNT) revert BadHouse();
        if (amount == 0) revert BadAmount();

        if (!stock.transferFrom(msg.sender, address(this), amount)) revert TransferFailed();

        if (!p.seenBettor[msg.sender]) {
            p.seenBettor[msg.sender] = true;
            p.bettors.push(msg.sender);
        }
        p.bets[msg.sender][house] += amount;
        p.stakes[house] += amount;
        p.total += amount;

        emit Bet(poolId, msg.sender, house, amount);
    }

    /// @notice Oracle settles from board result. winningHouse is the house that
    /// matches the market (first eliminated OR last standing).
    function settle(bytes32 poolId, uint8 winningHouse) external onlyOracle {
        Pool storage p = _pools[poolId];
        if (p.status != Status.Open) revert BadStatus();
        if (winningHouse >= HOUSE_COUNT) revert BadHouse();
        p.status = Status.Settled;
        p.winningHouse = winningHouse;
        emit Settled(poolId, winningHouse, p.total);
    }

    function cancel(bytes32 poolId) external onlyOwner {
        Pool storage p = _pools[poolId];
        if (p.status != Status.Open) revert BadStatus();
        p.status = Status.Cancelled;
        p.winningHouse = 255;
        emit Cancelled(poolId);
    }

    function claim(bytes32 poolId) external {
        Pool storage p = _pools[poolId];
        uint256 payout;
        if (p.status == Status.Settled) {
            uint256 myWin = p.bets[msg.sender][p.winningHouse];
            if (myWin == 0) revert NothingToClaim();
            uint256 winStake = p.stakes[p.winningHouse];
            // pro-rata share of entire pot
            payout = (p.total * myWin) / winStake;
            // zero out to prevent double claim
            p.bets[msg.sender][p.winningHouse] = 0;
        } else if (p.status == Status.Cancelled) {
            uint256 refund;
            for (uint8 h = 0; h < HOUSE_COUNT; h++) {
                refund += p.bets[msg.sender][h];
                p.bets[msg.sender][h] = 0;
            }
            if (refund == 0) revert NothingToClaim();
            payout = refund;
        } else {
            revert BadStatus();
        }

        if (!stock.transfer(msg.sender, payout)) revert TransferFailed();
        emit Claimed(poolId, msg.sender, payout);
    }

    function poolInfo(bytes32 poolId)
        external
        view
        returns (MarketKind kind, Status status, uint256 total, uint256[3] memory stakes, uint8 winningHouse)
    {
        Pool storage p = _pools[poolId];
        return (p.kind, p.status, p.total, p.stakes, p.winningHouse);
    }

    function betOf(bytes32 poolId, address bettor) external view returns (uint256[3] memory) {
        return _pools[poolId].bets[bettor];
    }

    function bettorCount(bytes32 poolId) external view returns (uint256) {
        return _pools[poolId].bettors.length;
    }
}
