'use strict';
// Fixed-purpose append-only ledger. psql environment and TLS trust are supplied
// by the operator; never route arbitrary model SQL or credentials into this CLI.
const cp=require('node:child_process'),path=require('node:path'),fs=require('node:fs');
const ID=/^[0-9a-f]{48}$/,HASH=/^[0-9a-f]{64}$/;
function query(sql,args=[]){
 const bin=process.env.ABP_PSQL;if(!bin||!path.isAbsolute(bin)||!fs.statSync(bin).isFile())throw Error('ABSOLUTE_PSQL_REQUIRED');
 if(!['abp_a','abp_b','abp_audit'].includes(process.env.PGUSER)||!process.env.PGHOST||!process.env.PGDATABASE||process.env.PGSSLMODE!=='verify-full'||!process.env.PGSSLROOTCERT)throw Error('AUTHENTICATED_TLS_CONFIG_REQUIRED');
 // The application never accepts SQL or a connection string from user input.
 return cp.execFileSync(bin,['-X','-q','-A','-t','-w','-v','ON_ERROR_STOP=1',...args],{input:sql,encoding:'utf8',timeout:15000,maxBuffer:1024*1024,env:{PATH:process.env.PATH||'/usr/bin',PGHOST:process.env.PGHOST,PGPORT:process.env.PGPORT||'5432',PGDATABASE:process.env.PGDATABASE,PGUSER:process.env.PGUSER,PGPASSFILE:process.env.PGPASSFILE||'',PGSSLMODE:'verify-full',PGSSLROOTCERT:process.env.PGSSLROOTCERT,PGCONNECT_TIMEOUT:'5',PGOPTIONS:'-c statement_timeout=5000 -c lock_timeout=3000'}}).trim();
}
function append(id,digest){
 if(!ID.test(id)||!HASH.test(digest))throw Error('INVALID_RECEIPT');
 // Same identifier + digest is idempotent; mismatch returns false. No UPDATE grants.
 let out=query("BEGIN;\nINSERT INTO abp.receipts(receipt_id,digest) VALUES (:'id',:'digest') ON CONFLICT DO NOTHING;\nSELECT digest FROM abp.receipts WHERE receipt_id=:'id';\nCOMMIT;",['-v','id='+id,'-v','digest='+digest]);
 if(out!==digest)throw Error('RECEIPT_DRIFT_OR_DENIED');
 return {id,digest,stored:true,scope:'digest journal, not signature or action attestation'};
}
function lookup(id){if(!ID.test(id))throw Error('INVALID_RECEIPT');return query("SELECT digest FROM abp.receipts WHERE receipt_id=:'id' ORDER BY tenant;",['-v','id='+id]).split('\n').filter(Boolean)}
if(require.main===module){try{let [op,id,digest]=process.argv.slice(2);if(op==='append')console.log(JSON.stringify(append(id,digest)));else if(op==='lookup')console.log(JSON.stringify(lookup(id)));else throw Error('Usage: append ID DIGEST | lookup ID')}catch(e){console.error('REFUSED:',e.message);process.exitCode=1}}
module.exports={append,lookup};
