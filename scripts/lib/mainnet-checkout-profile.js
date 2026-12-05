// Only the upgraded checkout uses the Base Warp gateway for Ethereum-origin payments.
const {getAddress, isHexString, ZeroAddress, ZeroHash} = require('ethers');
const networks = require('../../config/networks.json');
const BASE = networks.baseMainnet;
const ETH = networks.ethereumMainnet;
const PORTAL = '0x382bd36d1dE6Fe0a3D9943004D3ca5Ee389627EE';

function checkoutRoute(chainId, asset) {
  const n = [BASE, ETH].find(n => n.chainId === chainId);
  if (!n || !['usdc', 'usdt'].includes(asset)) throw Error('Unsupported mainnet payment route');
  return {originChainId: chainId, originSelector:n.selector, token:getAddress(n.stablecoins[asset]),
    sourceRouter:getAddress(n.router), hubChainId:BASE.chainId, hubSelector:BASE.selector,
    hubRouter:getAddress(BASE.router), portal:getAddress(PORTAL), transport: n === BASE ? 'local' : 'ccip'};
}
function address(s, field) {
  const a = getAddress(s);
  if (a === ZeroAddress) throw Error('Missing '+field);
  return a;
}
function word(s,field) {
  if (!isHexString(s,32) || s === ZeroHash) throw Error('Missing '+field);
  return s;
}
// Pure constructor plan. It does not send transactions or enable checkout. Addresses and
// governance must still be verified on chain before this plan can be signed.
function pausedPlan(inputs) {
  const {genesisLauncher, bridgePuzzle, returnPuzzle, baseGateway, merchants, resultGas, maxWarpToll, maxCcipFee, refundDelay}=inputs;
  const genesis=word(genesisLauncher,'confirmed governance launcher');
  const bridge=word(bridgePuzzle,'Samuel receiving puzzle'), ret=word(returnPuzzle,'Samuel result puzzle');
  if (bridge.toLowerCase() !== ret.toLowerCase()) throw Error('Installed Samuel checkout requires a common request and result puzzle');
  const gateway=address(baseGateway,'Base checkout gateway');
  const quantity = (x, positive) => {
    if (typeof x !== 'string' || !/^(0|[1-9][0-9]*)$/.test(x) || BigInt(x) >= (1n<<256n) || (positive && x==='0')) throw Error('Invalid fee, gas or delay');
    return x;
  };
  const gas=quantity(resultGas,true), delay=quantity(refundDelay,true);
  if (BigInt(delay) < 604800n) throw Error('Refund delay is below the contract minimum');
  return {genesisLauncher:genesis, network:'mainnet', customerPaymentsEnabled:false,
    gateway:{contract:'PausedCheckoutGateway',chainId:BASE.chainId,constructorArgs:[
      getAddress(BASE.router),BASE.selector,getAddress(PORTAL),'0x786368',bridge,ret,gas,quantity(maxWarpToll,false),quantity(maxCcipFee,false)]},
    spokes:[BASE,ETH].map(n=>({contract:'PausedCheckoutEscrow',chainId:n.chainId,constructorArgs:[
      getAddress(n.router),n.selector,checkoutRoute(n.chainId,'usdc').token,checkoutRoute(n.chainId,'usdt').token,
      address(merchants[n.chainId],'merchant on '+n.chainId),BASE.selector,gateway,gas,delay]}))};
}
module.exports={checkoutRoute,pausedPlan};
