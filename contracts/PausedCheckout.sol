// SPDX-License-Identifier: MIT
pragma solidity 0.8.22;

import {SolomonWarpGateway} from "./SolomonWarpGateway.sol";
import {DualStablecoinEscrowSpoke} from "./DualStablecoinEscrowSpoke.sol";

contract PausedCheckoutGateway is SolomonWarpGateway {
    constructor(
        address router,
        uint64 chainSelector,
        address portal,
        bytes3 chiaChain,
        bytes32 bridgePuzzle,
        bytes32 returnPuzzle,
        uint256 resultGas,
        uint256 maxWarpToll,
        uint256 maxCcipFee
    ) SolomonWarpGateway(
        router, chainSelector, portal, chiaChain, bridgePuzzle, returnPuzzle,
        resultGas, maxWarpToll, maxCcipFee
    ) {
        _pause();
    }
}

contract PausedCheckoutEscrow is DualStablecoinEscrowSpoke {
    constructor(
        address router,
        uint64 chainSelector,
        address usdc,
        address usdt,
        address payout,
        uint64 hubSelector,
        address gateway,
        uint256 resultGas,
        uint256 refundDelay
    ) DualStablecoinEscrowSpoke(
        router, chainSelector, usdc, usdt, payout, hubSelector, gateway, resultGas, refundDelay
    ) {
        _pause();
    }
}
