// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {MockStock} from "../src/MockStock.sol";
import {DeskEscrow} from "../src/DeskEscrow.sol";

contract DeskEscrowTest is Test {
    MockStock stock;
    DeskEscrow escrow;
    uint256 oraclePk = 0xA11CE;
    address oracle;
    address stark;
    address lannister;
    address targaryen;
    address counselor;
    bytes32 tableId = keccak256("icefire-table");

    function setUp() public {
        stark = makeAddr("stark");
        lannister = makeAddr("lannister");
        targaryen = makeAddr("targaryen");
        counselor = makeAddr("counselor");
        oracle = vm.addr(oraclePk);
        stock = new MockStock();
        escrow = new DeskEscrow(address(stock), oracle);
        stock.mint(stark, 100 ether);
        stock.mint(lannister, 100 ether);
        stock.mint(targaryen, 100 ether);
    }

    function _open(uint256 stake, uint256 autoLimit, uint16 bps) internal {
        escrow.openTable(tableId, [stark, lannister, targaryen], stake, autoLimit, bps, counselor);
    }

    function _depositAll(uint256 stake) internal {
        vm.startPrank(stark);
        stock.approve(address(escrow), stake);
        escrow.deposit(tableId, 0);
        vm.stopPrank();
        vm.startPrank(lannister);
        stock.approve(address(escrow), stake);
        escrow.deposit(tableId, 1);
        vm.stopPrank();
        vm.startPrank(targaryen);
        stock.approve(address(escrow), stake);
        escrow.deposit(tableId, 2);
        vm.stopPrank();
    }

    function _sign(
        bytes32 boardHash,
        address winner,
        bool e0,
        bool e1,
        bool e2,
        DeskEscrow.Reason reason,
        uint256 deadline
    ) internal view returns (bytes memory) {
        bytes32 structHash = keccak256(
            abi.encode(escrow.SETTLE_TYPEHASH(), tableId, boardHash, winner, e0, e1, e2, uint8(reason), deadline)
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", escrow.domainSeparator(), structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(oraclePk, digest);
        return abi.encodePacked(r, s, v);
    }

    function testStockAutoSettleCommission() public {
        uint256 stake = 10 ether;
        _open(stake, 1_000 ether, 500);
        _depositAll(stake);

        uint256 starkBefore = stock.balanceOf(stark);
        uint256 deadline = block.timestamp + 1 hours;
        bytes32 boardHash = keccak256("board");
        bytes memory sig = _sign(boardHash, stark, false, true, true, DeskEscrow.Reason.Endgame, deadline);
        escrow.settle(tableId, boardHash, stark, [false, true, true], DeskEscrow.Reason.Endgame, deadline, sig);

        uint256 pot = 30 ether;
        uint256 commission = (pot * 500) / 10_000;
        assertEq(stock.balanceOf(counselor), commission);
        assertEq(stock.balanceOf(stark), starkBefore + (pot - commission));
        assertEq(stock.balanceOf(address(escrow)), 0);
    }

    function testOverLimitNeedsApprove() public {
        uint256 stake = 10 ether;
        _open(stake, 20 ether, 0);
        _depositAll(stake);
        uint256 deadline = block.timestamp + 1 hours;
        bytes32 boardHash = keccak256("board2");
        bytes memory sig = _sign(boardHash, lannister, true, false, true, DeskEscrow.Reason.Elim, deadline);
        escrow.settle(tableId, boardHash, lannister, [true, false, true], DeskEscrow.Reason.Elim, deadline, sig);
        assertEq(stock.balanceOf(address(escrow)), 30 ether);
        uint256 before = stock.balanceOf(lannister);
        escrow.approveSettlement(tableId);
        assertEq(stock.balanceOf(address(escrow)), 0);
        assertGt(stock.balanceOf(lannister), before);
    }
}
