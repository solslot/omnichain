// SPDX-License-Identifier: MIT
pragma solidity 0.8.22;

import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {OmnichainEscrowSpoke} from "./OmnichainEscrowSpoke.sol";

/// A new spoke with two fixed payment assets. Existing single-asset deployments keep their ABI.
contract DualStablecoinEscrowSpoke is OmnichainEscrowSpoke {
    address public immutable usdtToken;

    constructor(
        address router,
        uint64 chainSelector,
        address usdc,
        address usdt,
        address payout,
        uint64 initialHubChainSelector,
        address initialHubGateway,
        uint256 ccipResultGasLimit,
        uint256 refundDelay
    ) OmnichainEscrowSpoke(
        router, chainSelector, usdc, payout, initialHubChainSelector,
        initialHubGateway, ccipResultGasLimit, refundDelay
    ) {
        if (usdt == address(0) || usdt == usdc || IERC20Metadata(usdt).decimals() != 6) {
            revert InvalidConfiguration();
        }
        usdtToken = usdt;
    }

    function isSupportedToken(address token) public view virtual override returns (bool) {
        return super.isSupportedToken(token) || token == usdtToken;
    }
}
