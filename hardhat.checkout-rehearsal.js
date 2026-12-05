const config = require("./hardhat.config.js");
const chainId = Number(process.env.SOLSLOT_TEST_CHAIN_ID);
if (![1, 8453, 84532, 11155111].includes(chainId)) throw new Error("Select a rehearsal chain ID");
module.exports = { ...config, defaultNetwork: "hardhat", networks: {hardhat: {chainId}} };
