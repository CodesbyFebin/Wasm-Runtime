// Parse using the native JSON grammar, then walk the token stream to enforce
// unambiguous object keys, including differently escaped spellings of a key.
function strictJSON(source){
 const parsed=JSON.parse(source),tokens=source.match(/"(?:[^"\\]|\\.)*"|[^\s\[\]{}:," ]+|[\[\]{}:,]/gu);
 let i=0,total=0;
 function value(depth){
  if(depth>48||++total>1200000)throw Error('JSON_LIMIT');
  const t=tokens[i++];
  if(t.startsWith('"')&&/[\uD800-\uDFFF]/u.test(JSON.parse(t)))throw Error('INVALID_UNICODE');
  if(/^[0-9-]/.test(t)&&!Number.isFinite(Number(t)))throw Error('NUMBER_RANGE');
  if(t==='{'||t==='['){
   const close=t==='{'?'}':']',seen=t==='{'?new Set():null;
   if(tokens[i]!==close)for(;;){
    if(seen){
     const name=JSON.parse(tokens[i++]);
     if(/[\uD800-\uDFFF]/u.test(name))throw Error('INVALID_UNICODE');
     if(seen.has(name))throw Error('DUPLICATE_FIELD');
     if(['__proto__','constructor','prototype'].includes(name))throw Error('RESERVED_FIELD');
     seen.add(name);
     if(tokens[i++]!==':')throw Error('JSON_FIELD');
    }
    value(depth+1);
    if(tokens[i]!==',')break;
    i++;
   }
   if(tokens[i++]!==close)throw Error('JSON_CLOSE');
  }
 }
 value(0);
 if(i!==tokens.length)throw Error('JSON_END');
 return parsed;
}
