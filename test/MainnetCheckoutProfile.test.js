const {expect}=require('chai');
const {checkoutRoute,pausedPlan}=require('../scripts/lib/mainnet-checkout-profile');
const {ZeroAddress,ZeroHash,ethers}=require('ethers');
const addr=i=>ethers.getAddress('0x'+i.toString(16).padStart(40,'0'));
const ins={genesisLauncher:ethers.id('genesis'),bridgePuzzle:ethers.id('in'),returnPuzzle:ethers.id('in'),
  baseGateway:addr(10),merchants:{1:addr(2),8453:addr(3)},resultGas:'500000',maxWarpToll:'1',maxCcipFee:'2',refundDelay:'604800'};
describe('Mainnet checkout route plan',()=>{
 it('routes four six-decimal assets via the Base Warp gateway and leaves customer access closed',()=>{
  for(const chain of [1,8453]) for(const asset of ['usdc','usdt']){
   const r=checkoutRoute(chain,asset);
   expect(r.hubChainId).to.equal(8453); expect(r.transport).to.equal(chain===8453?'local':'ccip');
   expect(r.token).not.to.equal(checkoutRoute(chain,asset==='usdc'?'usdt':'usdc').token);
  }
  const p=pausedPlan(ins);expect(p.customerPaymentsEnabled).to.equal(false);
  for (const item of p.spokes){expect(item.contract).to.equal('PausedCheckoutEscrow');
   expect(item.constructorArgs[4]).to.equal(ins.merchants[item.chainId]);expect(item.constructorArgs[6]).to.equal(ins.baseGateway);}
 });
 it('does not select a test chain, unknown token, empty hash, or empty recipient',()=>{
  expect(()=>checkoutRoute(84532,'usdc')).to.throw();expect(()=>checkoutRoute(1,'txch')).to.throw();
  for (const x of [{genesisLauncher:ZeroHash},{returnPuzzle:ethers.id('unbound result')},{baseGateway:ZeroAddress},{merchants:{1:addr(2),8453:ZeroAddress}},{refundDelay:'604799'},{resultGas:'0'},{maxWarpToll:'1.01'}]){
   expect(()=>pausedPlan({...ins,...x})).to.throw();
  }
 });
});
