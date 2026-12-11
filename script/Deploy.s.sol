// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {MockStock} from "../src/MockStock.sol";
import {SpectatorPool} from "../src/SpectatorPool.sol";
import {DeskEscrow} from "../src/DeskEscrow.sol";
import {AdvisorStockRouter} from "../src/AdvisorStockRouter.sol";

/// @notice Deploy MockStock + SpectatorPool + DeskEscrow + AdvisorStockRouter on Base Sepolia.
/// Usage:
///   forge script script/Deploy.s.sol:Deploy --rpc-url $BASE_SEPOLIA_RPC --broadcast --private-key $PK
contract Deploy is Script {
    function run() external {
        address oracle = vm.envOr("ORACLE", msg.sender);

        vm.startBroadcast();
        MockStock stock = new MockStock();
        SpectatorPool pool = new SpectatorPool(address(stock), oracle);
        DeskEscrow desk = new DeskEscrow(address(stock), oracle);
        AdvisorStockRouter advisor = new AdvisorStockRouter(address(stock));

        // faucet for demo wallets
        stock.mint(msg.sender, 1_000_000 ether);

        vm.stopBroadcast();

        console2.log("MockStock", address(stock));
        console2.log("SpectatorPool", address(pool));
        console2.log("DeskEscrow", address(desk));
        console2.log("AdvisorStockRouter", address(advisor));
        console2.log("oracle", oracle);
    }
}
