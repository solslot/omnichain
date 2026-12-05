const { expect } = require("chai");
const { ethers, network } = require("hardhat");
const networks = require("../config/networks.json");

const amount = 1_000_000n;
const chia = "0x786368";
const vault = ethers.id("verified Chia vault launcher");
const puzzle = ethers.id("receiving puzzle of the verified Chia vault");
const resultPuzzle = ethers.id("Chia result puzzle");
const purchase = ethers.id("two-deed purchase");
const batch = ethers.id("two-deed artifact");
const collection = ethers.id("test collection");
const deed = ethers.id("first deed of canonical two-deed batch");

async function setup() {
  expect(network.name).to.equal("hardhat");
  const chain = (await ethers.provider.getNetwork()).chainId;
  const config = chain === 31337n ? networks.ethereumSepolia :
    Object.values(networks).find(v => BigInt(v.chainId) === chain);
  if (!config) throw new Error("No rehearsal route for chain " + chain);
  const hubForEthereum = {1: networks.baseMainnet, 11155111: networks.baseSepolia};
  const hub = hubForEthereum[config.chainId] ?? config;
  const remote = hub.selector !== config.selector;
  const relayFee = remote ? ethers.parseEther("0.01") : 0n;
  const warpToll = ethers.parseEther("0.005");
  const [owner, payer, merchant] = await ethers.getSigners();
  const router = await ethers.deployContract("MockRouter");
  const portal = await ethers.deployContract("MockWarpPortal");
  const usdc = await ethers.deployContract("MockUSDC");
  const usdt = await ethers.deployContract("MockNoReturnUSD", [6]);
  const gateway = await ethers.deployContract("SolomonWarpGateway", [
    router.target, hub.selector, portal.target, chia, ethers.id("Chia bridge"), resultPuzzle, 500000, warpToll, relayFee
  ]);
  const args = [router.target, config.selector, usdc.target, usdt.target, merchant.address,
    hub.selector, gateway.target, 500000, 604800];
  const spoke = await ethers.deployContract("DualStablecoinEscrowSpoke", args);
  await gateway.setTrustedSpoke(config.selector, spoke.target);
  await owner.sendTransaction({to: gateway.target, value: warpToll + relayFee});
  return { payer, merchant, portal, usdc, usdt, gateway, spoke, args, router, config, hub, remote, relayFee };
}

describe("Two stablecoins for one Chia delivery vault", function () {
  for (const symbol of ["usdc", "usdt"]) {
    for (const success of [true, false]) {
      it(`${symbol} ${success ? "pays the merchant" : "returns to the original EVM payer"} and keeps the Chia vault`, async function () {
        const s = await setup();
        const token = s[symbol];
        const expires = (await ethers.provider.getBlock("latest")).timestamp + 600;
        const id = ethers.id("order from a Chia vault");
        const input = [token.target, id, purchase, batch, collection, deed, vault, puzzle, amount, 2, expires];
        await token.mint(s.payer.address, amount);
        expect(await s.spoke.quoteDepositFee(...input, s.payer.address)).to.equal(s.relayFee);
        await token.connect(s.payer).approve(s.spoke.target, amount);
        await s.spoke.connect(s.payer).depositPayment(...input, {value: s.relayFee});
        if (s.remote) {
          expect(await s.router.lastDestinationSelector()).to.equal(BigInt(s.hub.selector));
          await s.router.deliverLast(s.config.selector, s.spoke.target);
        }
        expect(await token.allowance(s.payer.address, s.spoke.target)).to.equal(0n);
        expect(await token.balanceOf(s.spoke.target)).to.equal(amount);
        const eventId = await s.spoke.deriveGlobalPaymentId(token.target, id, purchase, batch);
        const other = symbol === "usdc" ? s.usdt : s.usdc;
        expect(await s.spoke.deriveGlobalPaymentId(other.target, id, purchase, batch)).not.to.equal(eventId);
        const record = await s.spoke.getDeposit(eventId);
        expect(record.depositor).to.equal(s.payer.address);
        expect(record.vaultLauncherId).to.equal(vault);
        expect(record.destinationPuzzle).to.equal(puzzle);
        await s.gateway.forwardToWarp(eventId);
        const words = await s.portal.lastContents();
        expect(Array.from(words).slice(4,9)).to.deep.equal([ethers.toBeHex(2,32),collection,deed,vault,puzzle]);
        await s.portal.relayResult(s.gateway.target, ethers.id("result"), chia, resultPuzzle,
          [eventId, ethers.toBeHex(amount,32), ethers.toBeHex(success ? 1 : 0,32)]);
        await s.gateway.forwardResult(eventId);
        if (s.remote) {
          expect(await s.router.lastDestinationSelector()).to.equal(BigInt(s.config.selector));
          await s.router.deliverLast(s.hub.selector, s.gateway.target);
        }
        await s.spoke.settle(eventId);
        expect(await token.balanceOf(s.merchant.address)).to.equal(success ? amount : 0n);
        expect(await token.balanceOf(s.payer.address)).to.equal(success ? 0n : amount);
        expect(await token.balanceOf(s.spoke.target)).to.equal(0n);
        await expect(s.spoke.settle(eventId)).to.be.reverted;
      });
    }
  }
  it("requires two distinct six-decimal contracts and rejects an unlisted token at quote", async function () {
    const s = await setup();
    const other = await ethers.deployContract("MockNoReturnUSD", [8]);
    expect(await s.spoke.isSupportedToken(other.target)).to.equal(false);
    for (const token of [other.target, s.usdc.target, ethers.ZeroAddress]) {
      const args = [...s.args]; args[3] = token;
      await expect(ethers.deployContract("DualStablecoinEscrowSpoke",args)).to.be.reverted;
    }
    await expect(s.spoke.quoteDepositFee(other.target,ethers.id("order"),purchase,batch,collection,deed,
       vault,puzzle,amount,2,(await ethers.provider.getBlock("latest")).timestamp+600,s.payer.address)).to.be.reverted;
  });
});
