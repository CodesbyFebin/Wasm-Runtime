// Operator-only CLI. No HTTP bind; no arbitrary command entry point.
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { runTier2 } from './native-bridge.ts';
const [pinsFile,tool,probe,inputFile,...extra]=process.argv.slice(2);
try {
 if(!pinsFile||!tool||!probe||!inputFile||extra.length)throw Error('Usage: node src/sandbox/cli.ts PIN_JSON TOOL PROBE INPUT_FILE');
 if(!statSync(inputFile).isFile()||statSync(inputFile).size>4096)throw Error('INPUT_LIMIT');
 const input=readFileSync(inputFile);if(input.length>4096)throw Error('INPUT_LIMIT');
 const pins=JSON.parse(readFileSync(pinsFile,'utf8'));
 const result=await runTier2(new TextDecoder('utf-8',{fatal:true}).decode(input),pins,resolve(tool),resolve(probe));
 console.log(JSON.stringify(result,null,2));process.exitCode=result.exitCode;
}catch(e){console.error('DENIED:',(e as Error).message);process.exitCode=99}
