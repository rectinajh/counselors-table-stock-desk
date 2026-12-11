// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {MockStock} from "../src/MockStock.sol";
import {AdvisorStockRouter} from "../src/AdvisorStockRouter.sol";

contract AdvisorStockRouterTest is Test {
    MockStock stock;
    AdvisorStockRouter router;
    address payer = makeAddr("payer");
    address desk = makeAddr("desk");

    function setUp() public {
        stock = new MockStock();
        router = new AdvisorStockRouter(address(stock));
        stock.mint(payer, 100 ether);
    }

    function testRouteFee() public {
        vm.startPrank(payer);
        stock.approve(address(router), 7 ether);
        router.routeFee(desk, 7 ether, keccak256("counselor-cut"));
        vm.stopPrank();
        assertEq(stock.balanceOf(desk), 7 ether);
        assertEq(stock.balanceOf(payer), 93 ether);
    }
}
