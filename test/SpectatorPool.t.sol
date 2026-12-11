// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {MockStock} from "../src/MockStock.sol";
import {SpectatorPool} from "../src/SpectatorPool.sol";

contract SpectatorPoolTest is Test {
    MockStock stock;
    SpectatorPool pool;
    address oracle = makeAddr("oracle");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address carol = makeAddr("carol");
    bytes32 poolId = keccak256("match-1");

    uint8 constant STARK = 0;
    uint8 constant LANNISTER = 1;
    uint8 constant TARGARYEN = 2;

    function setUp() public {
        stock = new MockStock();
        pool = new SpectatorPool(address(stock), oracle);
        stock.mint(alice, 1_000 ether);
        stock.mint(bob, 1_000 ether);
        stock.mint(carol, 1_000 ether);
    }

    function _approve(address who, uint256 amount) internal {
        vm.prank(who);
        stock.approve(address(pool), amount);
    }

    function testFirstEliminatedPaysWinners() public {
        pool.openPool(poolId, SpectatorPool.MarketKind.FirstEliminated);

        _approve(alice, 100 ether);
        vm.prank(alice);
        pool.placeBet(poolId, STARK, 100 ether); // bets Stark falls first

        _approve(bob, 300 ether);
        vm.prank(bob);
        pool.placeBet(poolId, LANNISTER, 300 ether);

        _approve(carol, 100 ether);
        vm.prank(carol);
        pool.placeBet(poolId, STARK, 100 ether); // also Stark

        // Board: Stark eliminated first
        vm.prank(oracle);
        pool.settle(poolId, STARK);

        uint256 aliceBefore = stock.balanceOf(alice);
        vm.prank(alice);
        pool.claim(poolId);
        // alice 100 of 200 winning stake → half of 500 pot = 250
        assertEq(stock.balanceOf(alice) - aliceBefore, 250 ether);

        uint256 carolBefore = stock.balanceOf(carol);
        vm.prank(carol);
        pool.claim(poolId);
        assertEq(stock.balanceOf(carol) - carolBefore, 250 ether);

        vm.prank(bob);
        vm.expectRevert(SpectatorPool.NothingToClaim.selector);
        pool.claim(poolId);
    }

    function testCancelRefunds() public {
        pool.openPool(poolId, SpectatorPool.MarketKind.LastStanding);
        _approve(alice, 50 ether);
        vm.prank(alice);
        pool.placeBet(poolId, TARGARYEN, 50 ether);

        pool.cancel(poolId);

        uint256 before = stock.balanceOf(alice);
        vm.prank(alice);
        pool.claim(poolId);
        assertEq(stock.balanceOf(alice) - before, 50 ether);
    }

    function testOnlyOracleSettles() public {
        pool.openPool(poolId, SpectatorPool.MarketKind.FirstEliminated);
        vm.expectRevert(SpectatorPool.NotOracle.selector);
        pool.settle(poolId, STARK);
    }
}
