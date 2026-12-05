// Read-only preparation, no provider and no signer.
const fs=require('node:fs');
const {pausedPlan}=require('./lib/mainnet-checkout-profile');
const args=process.argv.slice(2);
if (args.length!==1) throw Error('Usage: node scripts/prepare-mainnet-checkout.js reviewed-public-deployment-input.json');
process.stdout.write(JSON.stringify(pausedPlan(JSON.parse(fs.readFileSync(args[0],'utf8'))),null,2)+'\n');
