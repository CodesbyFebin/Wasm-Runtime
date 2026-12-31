"""Local-only EIP-3009 authorization harness. No RPC, balances, settlement, or real asset."""
import base64, copy, hashlib, json, re, secrets, subprocess, threading, time
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.request import Request, urlopen, ProxyHandler, build_opener
from urllib.error import HTTPError
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec, utils

P=0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2F
N=0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141
G=(0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798,
   0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8)
DOMAIN='EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)'
TRANSFER='TransferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)'
def require(ok, msg):
    if not ok: raise ValueError(msg)
def k256(data):
    return subprocess.run(['openssl','dgst','-keccak-256','-binary'], input=data, capture_output=True, check=True, timeout=5).stdout
def word(n):
    require(isinstance(n,int) and not isinstance(n,bool) and 0<=n<2**256,'uint256')
    return n.to_bytes(32,'big')
def integer(s):
    require(isinstance(s,str) and re.fullmatch(r'0|[1-9][0-9]{0,77}',s),'canonical decimal')
    n=int(s);word(n);return n
def hexbytes(s,n):
    require(isinstance(s,str) and re.fullmatch('0x[0-9a-f]{'+str(n*2)+'}',s),'canonical hex')
    return bytes.fromhex(s[2:])
def addr(s): return b'\x00'*12+hexbytes(s,20)
def digest(d,a):
    domain=k256(k256(DOMAIN.encode())+k256(d['name'].encode())+k256(d['version'].encode())+word(d['chainId'])+addr(d['verifyingContract']))
    struct=k256(k256(TRANSFER.encode())+addr(a['from'])+addr(a['to'])+word(integer(a['value']))+word(integer(a['validAfter']))+word(integer(a['validBefore']))+hexbytes(a['nonce'],32))
    return k256(b'\x19\x01'+domain+struct)
# Public-point arithmetic is used only to recover the signer; secret signing is
# delegated to cryptography/OpenSSL's ECDSA implementation.
def add(a,b):
    if a is None:return b
    if b is None:return a
    x,y=a;u,v=b
    if x==u and (y+v)%P==0:return None
    m=((3*x*x)*pow(2*y,-1,P) if a==b else (v-y)*pow(u-x,-1,P))%P
    z=(m*m-x-u)%P
    return z,(m*(x-z)-y)%P
def mul(n,p):
    result=None
    while n:
        if n&1:result=add(result,p)
        p=add(p,p);n>>=1
    return result
def recover(digest_bytes,sig):
    raw=hexbytes(sig,65);r=int.from_bytes(raw[:32],'big');s=int.from_bytes(raw[32:64],'big');v=raw[64]
    require(0<r<N and 0<s<=N//2 and v in (27,28),'noncanonical signature')
    y=pow((r*r*r+7)%P,(P+1)//4,P)
    require(y*y%P==(r*r*r+7)%P,'invalid recovery point')
    if y%2!=v-27:y=P-y
    R=(r,y);require(mul(N,R) is None,'invalid subgroup')
    z=int.from_bytes(digest_bytes,'big')
    Q=mul(pow(r,-1,N),add(mul(s,R),mul((-z)%N,G)))
    require(Q is not None,'invalid signer point')
    pub=ec.EllipticCurvePublicNumbers(*Q,ec.SECP256K1()).public_key()
    pub.verify(utils.encode_dss_signature(r,s),digest_bytes,ec.ECDSA(utils.Prehashed(hashes.SHA256())))
    return Q
def address(point): return '0x'+k256(word(point[0])+word(point[1]))[-20:].hex()
def sign_authorization(private,d,a):
    h=digest(d,a);pub=private.public_key().public_numbers();expected=(pub.x,pub.y)
    # Prehashed uses SHA256's 32-byte size only; ECDSA receives the Keccak digest directly.
    for _ in range(8):
        r,s=utils.decode_dss_signature(private.sign(h,ec.ECDSA(utils.Prehashed(hashes.SHA256()))))
        s=min(s,N-s)
        for v in (27,28):
            sig='0x'+(word(r)+word(s)+bytes([v])).hex()
            try:
                if recover(h,sig)==expected:return sig
            except Exception:pass
    raise ValueError('cannot recover signer')
def validate(payload,requirements,domain,now,seen):
    require(isinstance(payload,dict) and set(payload)=={'x402Version','resource','accepted','payload'},'payload shape')
    require(type(payload['x402Version']) is int and payload['x402Version']==2,'version')
    require(payload['resource']=={'url':'http://127.0.0.1/local-only','description':'RC245 fictitious resource','mimeType':'application/json'},'resource')
    require(payload['accepted']==requirements,'requirements mismatch')
    require(requirements['network']=='eip155:31337' and requirements['asset']==domain['verifyingContract'],'local domain only')
    inner=payload['payload'];require(set(inner)=={'signature','authorization'},'inner shape')
    a=inner['authorization'];require(set(a)=={'from','to','value','validAfter','validBefore','nonce'},'authorization fields')
    require(a['to']==requirements['payTo'] and integer(a['value'])==integer(requirements['amount']) and integer(a['value'])>0,'recipient or amount mismatch')
    start,end=integer(a['validAfter']),integer(a['validBefore'])
    require(start<now<end and end-start<=requirements['maxTimeoutSeconds'],'validity window')
    hexbytes(a['nonce'],32);hexbytes(a['from'],20)
    require(address(recover(digest(domain,a),inner['signature']))==a['from'],'signer mismatch')
    key=(a['from'],a['nonce'])
    require(key not in seen,'local replay refused')
    seen.add(key)
    return {'authorizationValid':True,'settled':False,'scope':'LOCAL_AUTHORIZATION_ONLY','payer':a['from']}
def main():
    checks=[]
    def record(name,ok):
        checks.append({'name':name,'ok':bool(ok)});require(ok,name)
    record('keccak-empty-vector',k256(b'').hex()=='c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470')
    record('erc3009-typehash',k256(TRANSFER.encode()).hex()=='7c7c6cdb67a18743f49ec6fa9b35f50d52ed05cbed4cc592e13b44501c1a2267')
    record('secp256k1-generator-address',address(G)=='0x7e5f4552091a69125d5dfcb7b8c2659029395bdf')
    private=ec.generate_private_key(ec.SECP256K1());pub=private.public_key().public_numbers()
    domain={'name':'RC245 Fictitious Token','version':'1','chainId':31337,'verifyingContract':'0x'+secrets.token_hex(20)}
    req={'scheme':'exact','network':'eip155:31337','amount':'100','asset':domain['verifyingContract'],'payTo':'0x'+secrets.token_hex(20),'maxTimeoutSeconds':60,'extra':{'name':domain['name'],'version':domain['version']}}
    resource={'url':'http://127.0.0.1/local-only','description':'RC245 fictitious resource','mimeType':'application/json'}
    def payload(**changes):
        now=int(time.time())
        auth={'from':address((pub.x,pub.y)),'to':req['payTo'],'value':req['amount'],'validAfter':str(now-1),'validBefore':str(now+30),'nonce':'0x'+secrets.token_hex(32)}
        auth.update(changes)
        return {'x402Version':2,'resource':resource.copy(),'accepted':copy.deepcopy(req),'payload':{'authorization':auth,'signature':sign_authorization(private,domain,auth)}}
    seen=set();lock=threading.Lock();http_log=[]
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args):pass
        def send_json(self,code,b):
            data=json.dumps(b).encode();self.send_response(code);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
        def do_GET(self):
            if self.path!='/challenge':return self.send_json(404,{})
            b={'x402Version':2,'resource':resource,'accepts':[req]};self.send_response(402);self.send_header('PAYMENT-REQUIRED',base64.b64encode(json.dumps(b).encode()).decode());self.send_header('Content-Length','0');self.end_headers()
        def do_POST(self):
            if self.path!='/verify':return self.send_json(404,{'settled':False})
            try:
                n=int(self.headers.get('Content-Length','0'));require(0<n<=65536,'body size')
                require(self.headers.get('Content-Type')=='application/json','content type')
                body=json.loads(self.rfile.read(n))
                with lock:
                    result=validate(body,req,domain,int(time.time()),seen)
                self.send_json(200,result)
            except Exception:
                self.send_json(400,{'authorizationValid':False,'settled':False,'scope':'LOCAL_AUTHORIZATION_ONLY'})
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler);thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
    root='http://127.0.0.1:'+str(server.server_address[1])
    opener=build_opener(ProxyHandler({}))
    def call(name,path,body=None):
        request=Request(root+path,data=None if body is None else json.dumps(body).encode(),headers={'Content-Type':'application/json'} if body is not None else {})
        try: response=opener.open(request,timeout=10)
        except HTTPError as e:response=e
        with response:
            code=response.code;raw=response.read();headers=dict(response.headers)
        http_log.append({'name':name,'status':code,'response':json.loads(raw) if raw else None})
        return code,json.loads(raw) if raw else {},headers
    try:
        status,_,headers=call('challenge','/challenge')
        challenge=json.loads(base64.b64decode(headers['PAYMENT-REQUIRED'],validate=True))
        record('actual-http-402',status==402 and challenge['accepts']==[req])
        good=payload(); dh=digest(domain,good['payload']['authorization'])
        record('recovered-address',address(recover(dh,good['payload']['signature']))==good['payload']['authorization']['from'])
        status,body,_=call('valid','/verify',good);record('http-verification',status==200 and body['authorizationValid'] and not body['settled'])
        record('local-replay-refused',call('replay','/verify',good)[0]==400)
        def reject(name,p):
            status,b,_=call(name,'/verify',p);record(name,status==400 and b.get('settled')==False)
        bad=payload();bad['payload']['authorization']['value']='101';reject('changed-amount',bad)
        reject('valid-signature-wrong-recipient',payload(to='0x'+secrets.token_hex(20)))
        reject('valid-signature-over-cap',payload(value='101'))
        reject('expired',payload(validAfter=str(int(time.time())-10),validBefore=str(int(time.time())-1)))
        reject('not-yet-valid',payload(validAfter=str(int(time.time())+2),validBefore=str(int(time.time())+20)))
        bad=payload();bad['accepted']['network']='eip155:84532';reject('wrong-network',bad)
        bad=payload();bad['accepted']['asset']='0x'+secrets.token_hex(20);reject('wrong-asset',bad)
        bad=payload();bad['payload']['signature']='0x'+'00'*65;reject('invalid-signature',bad)
        bad=payload();s=hexbytes(bad['payload']['signature'],65);bad['payload']['signature']='0x'+(s[:32]+word(N-int.from_bytes(s[32:64],'big'))+bytes([55-s[64]])).hex();reject('high-s-refused',bad)
        bad=payload();different=copy.deepcopy(domain);different['chainId']=84532;bad['payload']['signature']=sign_authorization(private,different,bad['payload']['authorization']);reject('cross-chain-signature-refused',bad)
        bad=payload();bad['payload']['signature']=sign_authorization(private,{**domain,'verifyingContract':'0x'+secrets.token_hex(20)},bad['payload']['authorization']);reject('cross-contract-signature-refused',bad)
        record('no-settlement-endpoint',call('settlement','/settle',good)[0]==404)
        # Demonstration is for a fictitious local domain; only public proof is retained.
        # Retain only public proof; its signer is ephemeral and token address fictitious.
        return {'gate':'G05','portableStatus':'EXECUTED','classification':'LOCAL_EIP3009_AUTHORIZATION_ONLY','scope':'LOCAL_DEVELOPMENT','qualifiesSettlement':False,'settlementExecuted':False,'productionQualified':False,'chainId':31337,'domain':domain,'requirements':req,'challenge':challenge,'demonstrationPayment':good,'typedDataDigest':'0x'+dh.hex(),'checks':checks,'httpLog':http_log,'note':'No network provider, token contract, balance check, real recipient, ledger or settlement. Local replay state is in-memory only.'}
    finally:server.shutdown();server.server_close();thread.join(timeout=5)
if __name__=='__main__': print(json.dumps(main(),sort_keys=True))
