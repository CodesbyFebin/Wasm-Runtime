'use strict';
// Read-only, explicitly authorized EVM ledger evidence. No wallet, payment, signer, or transaction broadcast.
const G=require('../../server/gateway-core.js'),T=require('../../interop/transport.cjs'),crypto=require('node:crypto');
const addr=/^0x[0-9a-f]{40}$/,hash=/^0x[0-9a-f]{64}$/,hex=/^0x(?:0|[1-9a-f][0-9a-f]*)$/;
const TRANSFER='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
function validate(c){
 G.exact(c,'rpc,allow,chainId,token,from,to,amount,txHash');
 G.check(Array.isArray(c.allow)&&c.allow.length===1&&c.allow[0]===c.rpc&&new URL(c.rpc).protocol==='https:'&&!new URL(c.rpc).username&&!new URL(c.rpc).password,'RPC_NOT_AUTHORIZED');
 G.check(hex.test(c.chainId)&&addr.test(c.token)&&addr.test(c.from)&&addr.test(c.to)&&c.from!==c.to&&hash.test(c.txHash)&&/^[1-9][0-9]{0,77}$/.test(c.amount)&&BigInt(c.amount)<(1n<<256n),'LEDGER_EXPECTATION');
 return c;
}
async function verifyTransfer(config){
 const c=validate(config),rpc=async(method,params)=>{const id=crypto.randomUUID();const r=await T.request(c.rpc,'POST',{jsonrpc:'2.0',id,method,params},{allow:c.allow});G.check(r.jsonrpc==='2.0'&&r.id===id&&!r.error&&r.result!==null,'RPC_RESPONSE');return r.result};
 G.check(await rpc('eth_chainId',[])===c.chainId,'CHAIN_DRIFT');
 const r=await rpc('eth_getTransactionReceipt',[c.txHash]);G.check(r.transactionHash===c.txHash&&r.status==='0x1'&&hash.test(r.blockHash)&&hex.test(r.blockNumber)&&Array.isArray(r.logs),'UNSUCCESSFUL_OR_MISSING_RECEIPT');
 const final=await rpc('eth_getBlockByNumber',['finalized',false]);G.check(hex.test(final.number)&&BigInt(final.number)>=BigInt(r.blockNumber),'FINALITY_REQUIRED');
 const block=await rpc('eth_getBlockByNumber',[r.blockNumber,false]);G.check(block.hash===r.blockHash&&Array.isArray(block.transactions)&&block.transactions.includes(c.txHash),'CANONICAL_BLOCK_DRIFT');
 const pad=a=>'0x'+a.slice(2).padStart(64,'0');
 const matches=r.logs.filter(l=>l.address===c.token&&l.removed===false&&l.transactionHash===c.txHash&&l.blockHash===r.blockHash&&l.topics?.length===3&&l.topics[0]===TRANSFER&&l.topics[1]===pad(c.from)&&l.topics[2]===pad(c.to)&&hash.test(l.data)&&BigInt(l.data)===BigInt(c.amount));
 G.check(matches.length===1,'TRANSFER_MISMATCH_OR_AMBIGUOUS');
 return {schema:'abp.ledger.observation.1',status:'RPC_REPORTED_FINALIZED_TRANSFER',chainId:c.chainId,txHash:c.txHash,blockHash:r.blockHash,token:c.token,from:c.from,to:c.to,amount:c.amount,receiptDigest:await G.digest(r),scope:'Trusted configured RPC observation, not independent consensus proof or AP2/x402 authorization'};
}
module.exports={validate,verifyTransfer};
