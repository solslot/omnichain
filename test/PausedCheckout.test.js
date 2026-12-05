const { expect } = require("chai");
const { ethers } = require("hardhat");
const { baseMainnet: base, ethereumMainnet: ethereum } = require("../config/networks.json");

describe("Paused checkout deployment", function () {
  it("keeps both spokes and the Base gateway closed through separate owner handoffs", async function () {
    const [deployer, governance, payer, merchant] = await ethers.getSigners();
    const router = await ethers.deployContract("MockRouter");
    const warp = await ethers.deployContract("MockWarpPortal");
    const usdc = await ethers.deployContract("MockUSDC");
    const usdt = await ethers.deployContract("MockNoReturnUSD", [6]);
    const gateway = await ethers.deployContract("PausedCheckoutGateway", [
      router.target, base.selector, warp.target, "0x786368", ethers.id("bridge"),
      ethers.id("return"), 500000, 0, 0
    ]);
    const spokes = [];
    for (const network of [base, ethereum]) {
      spokes.push(await ethers.deployContract("PausedCheckoutEscrow", [
        router.target, network.selector, usdc.target, usdt.target, merchant.address,
        base.selector, gateway.target, 500000, 604800, 1, 1
      ]));
    }
    const [baseSpoke, ethereumSpoke] = spokes;
    const contracts = [gateway, ...spokes];
    for (const contract of contracts) {
      expect(await contract.paused()).to.equal(true);
      expect(await contract.owner()).to.equal(deployer.address);
    }
    await gateway.setTrustedSpoke(base.selector, baseSpoke.target);
    await gateway.setTrustedSpoke(ethereum.selector, ethereumSpoke.target);
    expect(await gateway.trustedSpokes(base.selector)).to.equal(baseSpoke.target);
    expect(await gateway.trustedSpokes(ethereum.selector)).to.equal(ethereumSpoke.target);
    for (const spoke of spokes) {
      expect(await spoke.isSupportedToken(usdc.target)).to.equal(true);
      expect(await spoke.isSupportedToken(usdt.target)).to.equal(true);
      const params = [
        usdc.target, ethers.id("local payment"), ethers.id("purchase"), ethers.id("batch"),
        ethers.id("collection"), ethers.id("deed"), ethers.id("vault"), ethers.id("destination"),
        1000000, 2, (await ethers.provider.getBlock("latest")).timestamp + 600
      ];
      await expect(spoke.connect(payer).depositPayment(...params)).to.be.revertedWith("Pausable: paused");
    }
    await expect(gateway.acceptLocalRequest("0x")).to.be.revertedWith("Pausable: paused");
    for (const contract of contracts) {
      await contract.transferOwnership(governance.address);
      expect(await contract.pendingOwner()).to.equal(governance.address);
      expect(await contract.paused()).to.equal(true);
      await contract.connect(governance).acceptOwnership();
      expect(await contract.owner()).to.equal(governance.address);
      expect(await contract.paused()).to.equal(true);
      await expect(contract.unpause()).to.be.revertedWith("Ownable: caller is not the owner");
    }
  });
  it('blocks direct unsupported or below-minimum deposits on-chain, before funds leave the buyer', async()=>{
    const [owner,buyer,merchant]=await ethers.getSigners();
    const r=await ethers.deployContract('MockRouter'), u=await ethers.deployContract('MockUSDC');
    const t=await ethers.deployContract('MockNoReturnUSD',[6]);
    const args=[r.target,ethereum.selector,u.target,t.target,merchant.address,base.selector,owner.address,500000,604800];
    await expect(ethers.deployContract('PausedCheckoutEscrow',[...args,0,0])).to.be.reverted;
    const s=await ethers.deployContract('PausedCheckoutEscrow',[...args,2500000,0]);
    expect(await s.minimumDepositAmount(t.target)).to.equal(0);
    expect(await s.isSupportedToken(t.target)).to.equal(false);
    expect(await s.minimumDepositAmount(u.target)).to.equal(2500000);
    await s.unpause();
    for (const tok of [u,t]) {await tok.mint(buyer.address,3000000);await tok.connect(buyer).approve(s.target,3000000);}
    const terms=(tok,amt)=>[tok.target,...['p','order','batch','collection','deed','vault','dest'].map(ethers.id),amt,2,expires];
    const expires=(await ethers.provider.getBlock('latest')).timestamp+600;
    for(const [tok,amount] of [[u,1000000],[u,2499999],[t,3000000]]) {
      await expect(s.quoteDepositFee(...terms(tok,amount),buyer.address)).to.be.revertedWithCustomError(s,'InvalidPayment');
      await expect(s.connect(buyer).depositPayment(...terms(tok,amount))).to.be.revertedWithCustomError(s,'InvalidPayment');
      expect(await tok.balanceOf(buyer.address)).to.equal(3000000);
    }
    expect(await s.quoteDepositFee(...terms(u,2500000),buyer.address)).to.be.gte(0);
  });
});
