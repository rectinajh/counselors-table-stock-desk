// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20Minimal} from "./IERC20Minimal.sol";

/// @notice Thin counselor fee → stock stake helper (not the Agentic track pitch).
/// Pulls `amount` of stock from payer and forwards to a recipient (e.g. desk fee wallet).
contract AdvisorStockRouter {
    IERC20Minimal public immutable stock;
    address public owner;

    event Routed(address indexed from, address indexed to, uint256 amount, bytes32 indexed note);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    error NotOwner();
    error TransferFailed();
    error BadAmount();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(address stock_) {
        require(stock_ != address(0), "stock");
        stock = IERC20Minimal(stock_);
        owner = msg.sender;
    }

    function transferOwnership(address newOwner) external onlyOwner {
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }

    /// @dev Payer must approve this router for `amount` first.
    function routeFee(address to, uint256 amount, bytes32 note) external {
        if (amount == 0) revert BadAmount();
        require(to != address(0), "to");
        if (!stock.transferFrom(msg.sender, to, amount)) revert TransferFailed();
        emit Routed(msg.sender, to, amount, note);
    }
}
