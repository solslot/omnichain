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
    uint256 private immutable usdcMinimum;
    uint256 private immutable usdtMinimum;
    constructor(
        address router,
        uint64 chainSelector,
        address usdc,
        address usdt,
        address payout,
        uint64 hubSelector,
        address gateway,
        uint256 resultGas,
        uint256 refundDelay,
        uint256 minimumUsdc,
        uint256 minimumUsdt
    ) DualStablecoinEscrowSpoke(
        router, chainSelector, usdc, usdt, payout, hubSelector, gateway, resultGas, refundDelay
    ) {
        if (minimumUsdc == 0 && minimumUsdt == 0) revert InvalidConfiguration();
        usdcMinimum = minimumUsdc;
        usdtMinimum = minimumUsdt;
        _pause();
    }

    /// A zero minimum means the merchant cannot accept this asset on this chain.
    function minimumDepositAmount(address token) public view returns (uint256) {
        if (token == address(usdcToken)) return usdcMinimum;
        if (token == usdtToken) return usdtMinimum;
        return 0;
    }

    function isSupportedToken(address token) public view override returns (bool) {
        return minimumDepositAmount(token) != 0;
    }

    function _validDepositAmount(address token, uint256 amount) internal view override returns (bool) {
        uint256 minimum = minimumDepositAmount(token);
        return minimum != 0 && amount >= minimum;
    }
}
