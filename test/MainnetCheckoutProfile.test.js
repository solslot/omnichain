const {expect}=require('chai');
const {checkoutRoute,pausedPlan}=require('../scripts/lib/mainnet-checkout-profile');
const {ZeroAddress,ZeroHash,ethers}=require('ethers');
const addr=i=>ethers.getAddress('0x'+i.toString(16).padStart(40,'0'));
const policy=(chain,symbol,dest,custodian='self-custody',minimumUnits='1')=>({
 chainId:chain,token:checkoutRoute(chain,symbol).token,payout:dest,custodian,minimumUnits,verificationHash:ethers.id('account deposit confirmation')});
const pol={1:{usdc:policy(1,'usdc',addr(2)),usdt:policy(1,'usdt',addr(2))},
 8453:{usdc:policy(8453,'usdc',addr(3)),usdt:policy(8453,'usdt',addr(3))}};
const ins={genesisLauncher:ethers.id('genesis'),bridgePuzzle:ethers.id('in'),returnPuzzle:ethers.id('in'),
  baseGateway:addr(10),merchantPolicies:pol,deployer:addr(4),governance:addr(5),resultGas:'500000',maxWarpToll:'1',maxCcipFee:'2',refundDelay:'604800'};
describe('Mainnet checkout route plan',()=>{
 it('routes four six-decimal assets via the Base Warp gateway and leaves customer access closed',()=>{
  for(const chain of [1,8453]) for(const asset of ['usdc','usdt']){
   const r=checkoutRoute(chain,asset);
   expect(r.hubChainId).to.equal(8453); expect(r.transport).to.equal(chain===8453?'local':'ccip');
   expect(r.token).not.to.equal(checkoutRoute(chain,asset==='usdc'?'usdt':'usdc').token);
  }
  const p=pausedPlan(ins);expect(p.customerPaymentsEnabled).to.equal(false);
  for (const item of p.spokes){expect(item.contract).to.equal('PausedCheckoutEscrow');
   expect(item.constructorArgs[4]).to.equal(pol[item.chainId].usdc.payout);expect(item.constructorArgs[6]).to.equal(ins.baseGateway);}
 });
 it('does not select a test chain, unknown token, empty hash, or empty recipient',()=>{
  expect(()=>checkoutRoute(84532,'usdc')).to.throw();expect(()=>checkoutRoute(1,'txch')).to.throw();
  for (const x of [{genesisLauncher:ZeroHash},{returnPuzzle:ethers.id('unbound result')},{baseGateway:ZeroAddress},{merchantPolicies:{}},{refundDelay:'604799'},{resultGas:'0'},{maxWarpToll:'1.01'}]){
   expect(()=>pausedPlan({...ins,...x})).to.throw();
  }
 });
 it('binds Kraken to its verified route, minimum and independent recipient',()=>{
  const c=policy(8453,'usdc',addr(3),'kraken','2500000'), t=policy(8453,'usdt',addr(3),'kraken','2500000');
  const plan=(m)=>pausedPlan({...ins,merchantPolicies:m});
  const [b]=plan({8453:{usdc:c}}).spokes;
  expect(b.constructorArgs.slice(-2)).to.deep.equal(['2500000','0']);
  for(const x of [{usdc:c,usdt:t},{usdc:{...c,minimumUnits:'2499999'}},{usdc:{...c,chainId:1}},
   {usdc:{...c,payout:ins.deployer}},{usdc:{...c,payout:ins.governance}},
   {usdc:{...c,verificationHash:ZeroHash}},{usdc:{...c,token:t.token}}]){
   expect(()=>plan({8453:x})).to.throw();
  }
  expect(()=>plan({1:{...pol[1],usdt:{...pol[1].usdt,payout:addr(22)}}})).to.throw();
 });
});
