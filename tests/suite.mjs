export async function qualifyRuntime(bytes) {
  const module=await WebAssembly.compile(bytes);
  const fail=(c,m)=>{if(!c)throw Error(m)};
  fail(WebAssembly.Module.imports(module).length===0,'IMPORTS');
  const i=await WebAssembly.instantiate(module),k=i.exports;
  fail(k.memory.buffer.byteLength===65536,'MEMORY');
  let trapped=false;try{k.memory.grow(1)}catch{trapped=true}fail(trapped,'MEMORY_GROW');
  fail(k.input_limit()===4096,'LIMIT');const ptr=k.input_ptr();
  fail(Number.isInteger(ptr)&&ptr>=0&&ptr+4096<=65536,'PTR');
  let policy=0,strict=0,diagnostic=0,negative=0;
  for(let a of [0,1,3,63,127,-1])for(let b of [0,1,2,3,63,128,-1]){fail(k.admit(a,b)===Number(b!==0&&(b&~a)===0),'ADMIT');policy++}
  for(let q of [0,1,2,3])for(let n of [0,1,2,3])for(let d of [0,1,2]){fail(k.approve(q,n,d)===Number(q>=2&&n>=q&&d===1),'APPROVE');policy++}
  for(let [a,b,v] of [[20,22,42],[2147483647,1,-2147483648],[-2147483648,-1,2147483647]]){fail(k.add(a,b)===v,'ADD');policy++}
  for(let a of [-1,0,1,3,63,127,128,255])for(let b of [-1,0,1,2,3,63,127,128,255])for(let auth of [-1,0,1,2]){
    fail(k.admit_checked(a,b,auth)===Number(auth===1&&a>=0&&a<=127&&b>=1&&b<=127&&(b&~a)===0),'STRICT');strict++
  }
  function crc(b){let c=0xffffffff;for(let x of b){c^=x;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0}
  for(let n=0;n<100;n++){
    let b=n===0?new TextEncoder().encode('123456789'):n===1?new Uint8Array():Uint8Array.from({length:n===99?4096:n*37},(_,i)=>(i*17+n*31)&255);
    new Uint8Array(k.memory.buffer,ptr,b.length).set(b);fail((k.crc32(b.length)>>>0)===crc(b),'CRC');diagnostic++;
  }
  for(let n of [4097,65536,-1]){let trap=false;try{k.crc32(n)}catch{trap=true}fail(trap,'BOUND');negative++}
  return {status:'PASS',policy,strict,diagnostic,negative,imports:0,memoryBytes:k.memory.buffer.byteLength};
}
