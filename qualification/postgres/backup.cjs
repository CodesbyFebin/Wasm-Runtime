'use strict';
// Bounded encrypted logical backup; random key must be retained separately.
const fs=require('node:fs'),crypto=require('node:crypto');
const magic=Buffer.from('ABPG1'),max=64*1024*1024;
function key(file){const s=fs.statSync(file);if(!s.isFile()||(s.mode&0o077)!==0||s.size!==32)throw Error('EXTERNAL_32_BYTE_KEY_FILE_MODE_0600_REQUIRED');return fs.readFileSync(file)}
function seal(data,k){if(data.length>max)throw Error('BACKUP_TOO_LARGE');const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',k,iv);c.setAAD(magic);const ct=Buffer.concat([c.update(data),c.final()]);return Buffer.concat([magic,iv,c.getAuthTag(),ct])}
function open(data,k){if(data.length<33||data.length>max+33||!data.subarray(0,5).equals(magic))throw Error('INVALID_BACKUP');const d=crypto.createDecipheriv('aes-256-gcm',k,data.subarray(5,17));d.setAAD(magic);d.setAuthTag(data.subarray(17,33));return Buffer.concat([d.update(data.subarray(33)),d.final()])}
if(require.main===module){try{const [op,kf,input,output]=process.argv.slice(2);if(!['seal','open'].includes(op)||!kf||!input||!output)throw Error('Usage: backup.cjs seal|open KEY INPUT|- OUTPUT|-');const k=key(kf),data=fs.readFileSync(input==='-'?0:input);const result=(op==='seal'?seal:open)(data,k);if(output==='-')process.stdout.write(result);else fs.writeFileSync(output,result,{flag:'wx',mode:0o600});k.fill(0)}catch(e){console.error('REFUSED:',e.message);process.exitCode=1}}
module.exports={seal,open};
