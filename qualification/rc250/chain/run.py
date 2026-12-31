"""Actual local Anvil settlement, x402 v2-shaped HTTP exchange. No external RPC."""
import base64, copy, hashlib, json, os, pathlib, secrets, shutil, socket, subprocess, sys, threading, time
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.request import Request, build_opener, ProxyHandler
from urllib.error import HTTPError
from cryptography.hazmat.primitives.asymmetric import ec
import crypto_helpers as c
ROOT=pathlib.Path(__file__).resolve().parent
def check(x,msg):
    if not x: raise RuntimeError(msg)
def cmd(*a):
    return subprocess.run(a,cwd=ROOT,check=True,capture_output=True,text=True,timeout=180).stdout.strip()
def keccak(data): return bytes.fromhex(cmd("cast","keccak","0x"+data.hex())[2:])
c.k256=keccak
def b64(v):return base64.b64encode(json.dumps(v,separators=(',',':')).encode()).decode()
def unb64(s):
    check(isinstance(s,str) and len(s)<32768,"header bounds")
    return json.loads(base64.b64decode(s,validate=True))
def main():
    for t in ('anvil','forge','cast'):check(shutil.which(t),t+' required')
    versions={t:cmd(t,'--version') for t in ('anvil','forge','cast')}
    cmd('forge','build')
    compiled=json.loads((ROOT/'out/DevCredit.sol/DevCredit.json').read_text())
    bytecode=compiled['bytecode']['object']
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
    proc=subprocess.Popen(['anvil','--host','127.0.0.1','--port',str(port),'--chain-id','31337','--accounts','2','--silent'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    opener=build_opener(ProxyHandler({})); rpcurl=f'http://127.0.0.1:{port}'
    def rpc(method,params):
        with opener.open(Request(rpcurl,data=json.dumps({'jsonrpc':'2.0','id':1,'method':method,'params':params}).encode(),headers={'Content-Type':'application/json'}),timeout=10) as res:
            x=json.load(res)
        if 'error' in x:raise RuntimeError('RPC '+method+': '+str(x['error']))
        return x['result']
    def mined(tx):
        for _ in range(40):
            r=rpc('eth_getTransactionReceipt',[tx])
            if r:
                check(int(r['status'],16)==1,'transaction reverted');return r
            time.sleep(.1)
        raise RuntimeError('receipt timeout')
    checks=[]
    def record(n,v):
        check(v,n);checks.append(n)
    server=None
    try:
        for _ in range(100):
            try:
                if rpc('eth_chainId',[])=='0x7a69': break
            except Exception: pass
            time.sleep(.1)
        record('actual-local-chain',rpc('eth_chainId',[])=='0x7a69' and 'anvil' in rpc('web3_clientVersion',[]).lower())
        relayer,recipient=[x.lower() for x in rpc('eth_accounts',[])[:2]]
        private=ec.generate_private_key(ec.SECP256K1());pub=private.public_key().public_numbers();payer=c.address((pub.x,pub.y))
        deploy=mined(rpc('eth_sendTransaction',[{'from':relayer,'data':bytecode+c.addr(payer).hex(),'gas':'0x4c4b40'}]))
        token=deploy['contractAddress'].lower()
        record('contract-deployed',rpc('eth_getCode',[token,'latest'])!='0x')
        def calldata(sig,*words):return '0x'+keccak(sig.encode())[:4].hex()+b''.join(words).hex()
        def read(sig,*words):return rpc('eth_call',[{'to':token,'data':calldata(sig,*words)},'latest'])
        def bal(a):return int(read('balanceOf(address)',c.addr(a)),16)
        def nonce(a,n):return int(read('authorizationState(address,bytes32)',c.addr(a),c.hexbytes(n,32)),16)
        record('initial-balances',bal(payer)==1000 and bal(recipient)==0)
        domain={'name':'ABP Devnet Credit','version':'1','chainId':31337,'verifyingContract':token}
        req={'scheme':'exact','network':'eip155:31337','amount':'100','asset':token,'payTo':recipient,'maxTimeoutSeconds':60,'extra':{'name':domain['name'],'version':'1'}}
        lock=threading.Lock(); attempts=[]; attempted=set()
        class H(BaseHTTPRequestHandler):
            def log_message(self,*a):pass
            def reply(self,code,data,headers=None):
                b=json.dumps(data).encode();self.send_response(code);self.send_header('Content-Type','application/json')
                for k,v in (headers or {}).items():self.send_header(k,v)
                self.send_header('Content-Length',str(len(b))); self.end_headers();self.wfile.write(b)
            def do_GET(self):
                if self.path!='/resource':return self.reply(404,{})
                if not self.headers.get('PAYMENT-SIGNATURE'): return self.reply(402,{'paid':False},{'PAYMENT-REQUIRED':b64(challenge)})
                try:
                    p=unb64(self.headers['PAYMENT-SIGNATURE']);check(set(p)=={'x402Version','resource','accepted','payload'} and type(p['x402Version']) is int and p['x402Version']==2 and p['resource']==resource and p['accepted']==req,'challenge mismatch')
                    inner=p['payload'];check(set(inner)=={'authorization','signature'},'payload');a=inner['authorization']
                    check(set(a)=={'from','to','value','validAfter','validBefore','nonce'},'auth')
                    check(a['from']==payer and a['to']==recipient and c.integer(a['value'])==100,'mandate')
                    now=int(rpc('eth_getBlockByNumber',['latest',False])['timestamp'],16);start,end=c.integer(a['validAfter']),c.integer(a['validBefore'])
                    check(start<now<end and end-start<=60,'time')
                    check(c.address(c.recover(c.digest(domain,a),inner['signature']))==payer,'signature')
                    raw=c.hexbytes(inner['signature'],65)
                    with lock:
                        check(a['nonce'] not in attempted and nonce(payer,a['nonce'])==0,'replay')
                        attempted.add(a['nonce']) # no retry after ambiguous outcome
                        before=[bal(payer),bal(recipient)]
                        data=calldata('transferWithAuthorization(address,address,uint256,uint256,uint256,bytes32,uint8,bytes32,bytes32)',c.addr(payer),c.addr(recipient),c.word(100),c.word(start),c.word(end),c.hexbytes(a['nonce'],32),c.word(raw[64]),raw[:32],raw[32:64])
                        tx=rpc('eth_sendTransaction',[{'from':relayer,'to':token,'data':data,'gas':'0x30d40'}]);receipt=mined(tx)
                        after=[bal(payer),bal(recipient)]
                        check(after==[before[0]-100,before[1]+100] and nonce(payer,a['nonce'])==1,'balance/nonce')
                        attempts.append({'tx':tx,'receipt':receipt,'before':before,'after':after,'authorization':a,'payload':p,'calldata':data})
                    settlement={'success':True,'network':req['network'],'transaction':tx,'payer':payer}
                    self.reply(200,{'paid':True},{'PAYMENT-RESPONSE':b64(settlement)})
                except Exception as e:self.reply(400,{'paid':False,'reason':str(e)})
        server=ThreadingHTTPServer(('127.0.0.1',0),H);url=f'http://127.0.0.1:{server.server_address[1]}/resource'
        resource={'url':url,'description':'Local devnet test resource','mimeType':'application/json'}
        challenge={'x402Version':2,'resource':resource,'accepts':[req]}
        threading.Thread(target=server.serve_forever,daemon=True).start()
        def request(p=None):
            try:r=opener.open(Request(url,headers={} if p is None else {'PAYMENT-SIGNATURE':b64(p)}),timeout=40)
            except HTTPError as e:r=e
            with r:return r.code,dict(r.headers),json.load(r)
        def payment(**kw):
            now=int(rpc('eth_getBlockByNumber',['latest',False])['timestamp'],16)
            a={'from':payer,'to':recipient,'value':'100','validAfter':str(now-2),'validBefore':str(now+40),'nonce':'0x'+secrets.token_hex(32)};a.update(kw)
            return {'x402Version':2,'resource':resource,'accepted':copy.deepcopy(req),'payload':{'authorization':a,'signature':c.sign_authorization(private,domain,a)}}
        code,h,_=request();record('http-402-challenge',code==402 and unb64(h['PAYMENT-REQUIRED'])==challenge)
        bad=payment(value='101');record('over-budget-denied',request(bad)[0]==400)
        bad=payment(to=relayer);record('recipient-drift-denied',request(bad)[0]==400)
        bad=payment();bad['accepted']['network']='eip155:84532';record('cross-chain-denied',request(bad)[0]==400)
        bad=payment();bad['payload']['signature']='0x'+'00'*65;record('forged-signature-denied',request(bad)[0]==400)
        record('no-unauthorized-ledger-change',bal(payer)==1000 and bal(recipient)==0 and len(attempts)==0)
        good=payment();status,h,b=request(good);record('paid-http-200',status==200 and b['paid'] is True)
        settled=unb64(h['PAYMENT-RESPONSE']);a=attempts[0];record('settlement-hash-bound',settled['transaction']==a['tx'] and settled['payer']==payer and settled['network']==req['network'])
        record('onchain-receipt-and-balances',rpc('eth_getTransactionReceipt',[a['tx']])==a['receipt'] and bal(payer)==900 and bal(recipient)==100)
        record('onchain-nonce-consumed',nonce(payer,good['payload']['authorization']['nonce'])==1)
        record('http-replay-denied',request(good)[0]==400 and len(attempts)==1 and bal(recipient)==100)
        # Bypass HTTP using the exact same signed calldata: real EVM must reject reuse.
        try:
            r=rpc('eth_call',[{'from':relayer,'to':token,'data':a['calldata']},'latest'])
        except RuntimeError as e: record('evm-replay-denied','revert' in str(e).lower())
        else: raise RuntimeError('EVM accepted replay')
        record('final-balances',bal(payer)==900 and bal(recipient)==100)
        report={'schema':'abp.local-anvil-settlement.1','scope':'LOCAL_EPHEMERAL_DEVNET_ONLY','productionQualified':False,'officialX402SdkConformance':False,'chainId':31337,'clientVersion':rpc('web3_clientVersion',[]),'versions':versions,'domain':domain,'challenge':challenge,'deploymentReceipt':deploy,'settlement':settled,'observation':a,'checks':checks,'sourceSHA256':hashlib.sha256((ROOT/'src/DevCredit.sol').read_bytes()).hexdigest(),'runtimeCodeSHA256':hashlib.sha256(bytes.fromhex(rpc('eth_getCode',[token,'latest'])[2:])).hexdigest()}
        print(json.dumps(report,indent=2))
    finally:
        if server:server.shutdown();server.server_close()
        proc.terminate()
        try:proc.wait(timeout=5)
        except subprocess.TimeoutExpired:proc.kill();proc.wait()
if __name__=='__main__':main()
