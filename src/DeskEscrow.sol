// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20Minimal} from "./IERC20Minimal.sol";

/// @notice Three-seat table escrow for Counselor's Table on Base.
/// Board stays off-chain; locks the same tokenized-stock ERC-20 as SpectatorPool.
/// Houses / seats: Stark=0, Lannister=1, Targaryen=2.
contract DeskEscrow {
    enum Status {
        Open,
        Locked,
        PendingApproval,
        Settled,
        Cancelled
    }

    enum Reason {
        Endgame,
        Elim,
        Resign
    }

    struct Table {
        address[3] seats;
        uint256 stake;
        uint256 autoLimit;
        uint16 commissionBps;
        address commissionRecipient;
        bool[3] deposited;
        bool[3] resigned;
        uint8 depositCount;
        Status status;
        address winner;
        bool[3] eliminated;
        Reason reason;
        bytes32 boardHash;
        uint256[3] payouts;
        uint256 commissionAmount;
    }

    IERC20Minimal public immutable stock;
    address public owner;
    address public oracle;

    mapping(bytes32 => Table) public tables;

    bytes32 public constant SETTLE_TYPEHASH = keccak256(
        "Settle(bytes32 tableId,bytes32 boardHash,address winner,bool elim0,bool elim1,bool elim2,uint8 reason,uint256 deadline)"
    );
    bytes32 private immutable _DOMAIN_SEPARATOR;

    event TableOpened(
        bytes32 indexed tableId, address[3] seats, uint256 stake, uint256 autoLimit, uint16 commissionBps
    );
    event Deposited(bytes32 indexed tableId, uint8 seatIdx, address payer, uint256 amount);
    event Resigned(bytes32 indexed tableId, uint8 seatIdx);
    event ApprovalRequired(bytes32 indexed tableId, uint256 pot, uint256 autoLimit);
    event Approved(bytes32 indexed tableId, address by);
    event Settled(
        bytes32 indexed tableId, address winner, uint8 reason, uint256 commissionAmount, uint256[3] payouts
    );
    event OracleUpdated(address indexed oracle);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    error NotOwner();
    error BadStatus();
    error BadSeat();
    error AlreadyDeposited();
    error TransferFailed();
    error BadSignature();
    error Expired();
    error NothingPending();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(address stock_, address oracle_) {
        require(stock_ != address(0), "stock");
        stock = IERC20Minimal(stock_);
        owner = msg.sender;
        oracle = oracle_;
        _DOMAIN_SEPARATOR = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256(bytes("DeskEscrow")),
                keccak256(bytes("1")),
                block.chainid,
                address(this)
            )
        );
    }

    function domainSeparator() external view returns (bytes32) {
        return _DOMAIN_SEPARATOR;
    }

    function setOracle(address oracle_) external onlyOwner {
        oracle = oracle_;
        emit OracleUpdated(oracle_);
    }

    function transferOwnership(address newOwner) external onlyOwner {
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }

    function openTable(
        bytes32 tableId,
        address[3] calldata seats,
        uint256 stakeAmount,
        uint256 autoLimitAmount,
        uint16 commissionBps,
        address commissionRecipient
    ) external onlyOwner {
        Table storage t = tables[tableId];
        if (t.status == Status.Locked || t.status == Status.PendingApproval) revert BadStatus();
        require(stakeAmount > 0, "stake");
        require(commissionBps <= 2_000, "bps");
        require(seats[0] != address(0) && seats[1] != address(0) && seats[2] != address(0), "seats");

        t.seats = seats;
        t.stake = stakeAmount;
        t.autoLimit = autoLimitAmount;
        t.commissionBps = commissionBps;
        t.commissionRecipient = commissionRecipient;
        delete t.deposited;
        delete t.resigned;
        t.depositCount = 0;
        t.status = Status.Open;
        t.winner = address(0);
        delete t.eliminated;
        t.boardHash = bytes32(0);
        delete t.payouts;
        t.commissionAmount = 0;

        emit TableOpened(tableId, seats, stakeAmount, autoLimitAmount, commissionBps);
    }

    function deposit(bytes32 tableId, uint8 seatIdx) external {
        Table storage t = tables[tableId];
        if (t.status != Status.Open) revert BadStatus();
        if (seatIdx > 2) revert BadSeat();
        if (msg.sender != t.seats[seatIdx]) revert BadSeat();
        if (t.deposited[seatIdx]) revert AlreadyDeposited();

        if (!stock.transferFrom(msg.sender, address(this), t.stake)) revert TransferFailed();

        t.deposited[seatIdx] = true;
        t.depositCount += 1;
        emit Deposited(tableId, seatIdx, msg.sender, t.stake);

        if (t.depositCount == 3) {
            t.status = Status.Locked;
        }
    }

    function resign(bytes32 tableId, uint8 seatIdx) external {
        Table storage t = tables[tableId];
        if (t.status != Status.Locked && t.status != Status.Open) revert BadStatus();
        if (seatIdx > 2) revert BadSeat();
        if (msg.sender != t.seats[seatIdx]) revert BadSeat();
        t.resigned[seatIdx] = true;
        emit Resigned(tableId, seatIdx);
    }

    function settle(
        bytes32 tableId,
        bytes32 boardHash,
        address winner,
        bool[3] calldata eliminated,
        Reason reason,
        uint256 deadline,
        bytes calldata sig
    ) external {
        Table storage t = tables[tableId];
        if (t.status != Status.Locked) revert BadStatus();
        if (block.timestamp > deadline) revert Expired();

        bytes32 structHash = keccak256(
            abi.encode(
                SETTLE_TYPEHASH,
                tableId,
                boardHash,
                winner,
                eliminated[0],
                eliminated[1],
                eliminated[2],
                uint8(reason),
                deadline
            )
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", _DOMAIN_SEPARATOR, structHash));
        if (_recover(digest, sig) != oracle) revert BadSignature();

        _computeAndMaybePay(tableId, t, boardHash, winner, eliminated, reason);
    }

    function approveSettlement(bytes32 tableId) external onlyOwner {
        Table storage t = tables[tableId];
        if (t.status != Status.PendingApproval) revert NothingPending();
        emit Approved(tableId, msg.sender);
        _executePayout(tableId, t);
    }

    function tableSeats(bytes32 tableId) external view returns (address[3] memory) {
        return tables[tableId].seats;
    }

    function tableDeposited(bytes32 tableId) external view returns (bool[3] memory) {
        return tables[tableId].deposited;
    }

    function tablePayouts(bytes32 tableId) external view returns (uint256[3] memory) {
        return tables[tableId].payouts;
    }

    function _winnerIndex(Table storage t, address winner, bool[3] calldata eliminated)
        internal
        view
        returns (uint8)
    {
        for (uint8 i = 0; i < 3; i++) {
            if (t.seats[i] == winner && t.deposited[i] && !eliminated[i]) return i;
        }
        return 255;
    }

    function _refundPays(Table storage t) internal view returns (uint256[3] memory pays) {
        for (uint8 i = 0; i < 3; i++) {
            if (t.deposited[i]) pays[i] = t.stake;
        }
    }

    function _winnerPays(Table storage t, uint8 winnerIdx, uint256 distributable, bool[3] calldata eliminated)
        internal
        view
        returns (uint256[3] memory pays)
    {
        uint8 others;
        for (uint8 i = 0; i < 3; i++) {
            if (i != winnerIdx && t.deposited[i] && !eliminated[i]) others++;
        }
        if (others == 0) {
            pays[winnerIdx] = distributable;
            return pays;
        }
        uint256 winnerCut = (distributable * 2) / 3;
        pays[winnerIdx] = winnerCut;
        uint256 rest = distributable - winnerCut;
        uint256 each = rest / others;
        pays[winnerIdx] += rest - each * others;
        for (uint8 i = 0; i < 3; i++) {
            if (i != winnerIdx && t.deposited[i] && !eliminated[i]) pays[i] = each;
        }
    }

    function _computeAndMaybePay(
        bytes32 tableId,
        Table storage t,
        bytes32 boardHash,
        address winner,
        bool[3] calldata eliminated,
        Reason reason
    ) internal {
        uint256 pot = uint256(t.depositCount) * t.stake;
        uint256 commission = (pot * uint256(t.commissionBps)) / 10_000;
        uint8 winnerIdx = _winnerIndex(t, winner, eliminated);

        uint256[3] memory pays;
        if (winnerIdx == 255) {
            commission = 0;
            pays = _refundPays(t);
        } else {
            pays = _winnerPays(t, winnerIdx, pot - commission, eliminated);
        }

        t.boardHash = boardHash;
        t.winner = winner;
        t.eliminated = eliminated;
        t.reason = reason;
        t.payouts = pays;
        t.commissionAmount = commission;

        if (pot > t.autoLimit && t.autoLimit > 0) {
            t.status = Status.PendingApproval;
            emit ApprovalRequired(tableId, pot, t.autoLimit);
            return;
        }

        _executePayout(tableId, t);
    }

    function _executePayout(bytes32 tableId, Table storage t) internal {
        t.status = Status.Settled;
        if (t.commissionAmount > 0 && t.commissionRecipient != address(0)) {
            if (!stock.transfer(t.commissionRecipient, t.commissionAmount)) revert TransferFailed();
        }
        for (uint8 i = 0; i < 3; i++) {
            if (t.payouts[i] > 0) {
                if (!stock.transfer(t.seats[i], t.payouts[i])) revert TransferFailed();
            }
        }
        emit Settled(tableId, t.winner, uint8(t.reason), t.commissionAmount, t.payouts);
    }

    function _recover(bytes32 digest, bytes calldata sig) internal pure returns (address) {
        if (sig.length != 65) return address(0);
        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := calldataload(sig.offset)
            s := calldataload(add(sig.offset, 32))
            v := byte(0, calldataload(add(sig.offset, 64)))
        }
        if (v < 27) v += 27;
        return ecrecover(digest, v, r, s);
    }
}
