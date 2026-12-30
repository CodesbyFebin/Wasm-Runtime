#!/usr/bin/env python3
"""Disposable actual PostgreSQL TLS/SCRAM instance; no production data."""
import os, subprocess as sp, tempfile, pathlib, socket, secrets, json, sys, shutil, hashlib
root=pathlib.Path(__file__).resolve().parent
report={'status':'FAIL','scope':'Actual disposable PostgreSQL TLS/SCRAM, RLS, append-only digest journal, restart and AES-256-GCM encrypted logical recovery; not HA','checks':[]}
def check(v,n):
    if not v: raise AssertionError(n)
    report['checks'].append(n)
def run(args,env=None,input=None,ok=True):
    r=sp.run([str(x) for x in args],env=env,input=input,text=True,stdout=sp.PIPE,stderr=sp.PIPE,timeout=90)
    if ok and r.returncode: raise RuntimeError(str(args[0])+': '+r.stderr[-1000:])
    return r
bindir=pathlib.Path(os.environ['ABP_PG_BIN'])
def bin(n):return bindir/n
with tempfile.TemporaryDirectory(prefix='abp-pg-') as t:
    t=pathlib.Path(t); d=t/'data'; sock=t/'sock';sock.mkdir(mode=0o700)
    pw={x:secrets.token_hex(24) for x in ['postgres','abp_a','abp_b','abp_audit']}
    pf=t/'password';pf.write_text(pw['postgres']+'\n');pf.chmod(0o600)
    with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
    cert=t/'cert.pem';key=t/'key.pem'
    run(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-keyout',key,'-out',cert,'-days','1','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1']);key.chmod(0o600)
    run([bin('initdb'),'-D',d,'-U','postgres','--auth=scram-sha-256','--pwfile='+str(pf)])
    with (d/'postgresql.conf').open('a') as f:f.write(f"\nlisten_addresses='127.0.0.1'\nport={port}\nunix_socket_directories='{sock}'\nssl=on\nssl_cert_file='{cert}'\nssl_key_file='{key}'\npassword_encryption='scram-sha-256'\n")
    (d/'pg_hba.conf').write_text('local all all scram-sha-256\nhostssl all all 127.0.0.1/32 scram-sha-256\nhostnossl all all 127.0.0.1/32 reject\n')
    passfile=t/'pgpass';passfile.write_text(''.join(f'127.0.0.1:{port}:*:{u}:{p}\n' for u,p in pw.items()));passfile.chmod(0o600)
    def env(u='postgres',db='postgres',**more):
        return {**os.environ,'PGHOST':'127.0.0.1','PGPORT':str(port),'PGUSER':u,'PGDATABASE':db,'PGPASSFILE':str(passfile),'PGSSLMODE':'verify-full','PGSSLROOTCERT':str(cert),'PGCONNECT_TIMEOUT':'5','ABP_PSQL':str(bin('psql')),**more}
    def sql(q,u='postgres',db='postgres',ok=True,**more):
        return run([bin('psql'),'-X','-q','-A','-t','-w','-v','ON_ERROR_STOP=1'],env(u,db,**more),q,ok)
    def ctl(op):return run([bin('pg_ctl'),'-D',d,'-l',t/'server.log','-w',op])
    started=False
    try:
        ctl('start');started=True
        report['version']=sql('SHOW server_version;').stdout.strip()
        check(sql('SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid();').stdout.strip()=='t','Verified TLS connection')
        check(sql('SELECT 1;',ok=False,PGSSLMODE='disable').returncode!=0,'Plaintext TCP refused')
        check(sql('SELECT 1;',ok=False,PGPASSFILE=str(t/'missing')).returncode!=0,'Missing SCRAM password refused')
        check(sql('SELECT 1;',ok=False,PGSSLROOTCERT=str(t/'missing')).returncode!=0,'Untrusted TLS CA refused')
        for u in ['abp_a','abp_b','abp_audit']:sql("CREATE ROLE "+u+" LOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT NOCREATEDB NOCREATEROLE PASSWORD '"+pw[u]+"';")
        sql('CREATE DATABASE trustdb;')
        sql((root/'schema.sql').read_text(),db='trustdb')
        check(sql("SELECT count(*) FROM pg_authid WHERE rolname IN ('abp_a','abp_b','abp_audit') AND rolpassword LIKE 'SCRAM-SHA-256%';").stdout.strip()=='3','Three actual SCRAM password verifiers')
        id='a'*48; digest=hashlib.sha256(b'authorized local diagnostic').hexdigest(); other=hashlib.sha256(b'other tenant diagnostic').hexdigest()
        def cli(user,op,rid,hash=None,ok=True,db='trustdb'):
            return run(['node',root/'journal.cjs',op,rid]+([hash] if hash else []),env(user,db),ok=ok)
        check(json.loads(cli('abp_a','append',id,digest).stdout)['stored'],'Tenant A append')
        check(json.loads(cli('abp_a','append',id,digest).stdout)['stored'],'Idempotent replay')
        check(cli('abp_a','append',id,other,ok=False).returncode!=0,'Digest drift refused')
        check(json.loads(cli('abp_b','lookup',id).stdout)==[],'Tenant B cannot read tenant A')
        check(json.loads(cli('abp_b','append',id,other).stdout)['stored'],'Tenant B independent identifier')
        check(json.loads(cli('abp_audit','lookup',id).stdout)==[digest,other],'Read-only auditor sees two rows')
        check(cli('abp_audit','append','b'*48,digest,ok=False).returncode!=0,'Auditor cannot insert')
        for q,n in [("UPDATE abp.receipts SET digest='"+other+"';",'Update denied'),('DELETE FROM abp.receipts;','Delete denied'),("INSERT INTO abp.receipts(tenant,receipt_id,digest) VALUES ('abp_b','"+'b'*48+"','"+digest+"');",'Cross-tenant insertion denied'),('SET ROLE abp_b;','Role escalation denied')]:
            check(sql(q,'abp_a','trustdb',ok=False).returncode!=0,n)
        sql("BEGIN; INSERT INTO abp.receipts(receipt_id,digest) VALUES ('"+'c'*48+"','"+digest+"'); ROLLBACK;",'abp_a','trustdb')
        check(json.loads(cli('abp_a','lookup','c'*48).stdout)==[],'Actual transaction rollback')
        ctl('stop');started=False;ctl('start');started=True
        check(json.loads(cli('abp_a','lookup',id).stdout)==[digest],'Durable restart')
        dump=run([bin('pg_dump')],env(db='trustdb')).stdout
        key=t/'backup.key';key.write_bytes(secrets.token_bytes(32));key.chmod(0o600)
        wrong=t/'wrong.key';wrong.write_bytes(secrets.token_bytes(32));wrong.chmod(0o600)
        sealed=t/'backup.abpg';backup=root/'backup.cjs'
        run(['node',backup,'seal',key,'-',sealed],input=dump)
        check(sealed.read_bytes().startswith(b'ABPG1') and dump.encode() not in sealed.read_bytes(),'Actual encrypted PostgreSQL backup')
        check(run(['node',backup,'open',wrong,sealed,'-'],ok=False).returncode!=0,'Wrong recovery key refused')
        tampered=t/'tampered.abpg';bad=bytearray(sealed.read_bytes());bad[-1]^=1;tampered.write_bytes(bad)
        check(run(['node',backup,'open',key,tampered,'-'],ok=False).returncode!=0,'Tampered backup refused')
        restored=run(['node',backup,'open',key,sealed,'-']).stdout
        check(restored==dump,'Authenticated decrypt matches actual pg_dump')
        sql('CREATE DATABASE recovered;');sql(restored,db='recovered')
        check(json.loads(cli('abp_audit','lookup',id,db='recovered').stdout)==[digest,other],'Actual logical backup and restore')
        check(json.loads(cli('abp_b','lookup',id,db='recovered').stdout)==[other],'Restored tenant isolation')
        report['status']='PASS'
    except Exception as e:report['error']=str(e)[:1200]
    finally:
        if started:ctl('stop')
        pathlib.Path(sys.argv[1]).write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
if report['status']!='PASS':sys.exit(1)
