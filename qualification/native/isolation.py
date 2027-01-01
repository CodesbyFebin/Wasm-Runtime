#!/usr/bin/env python3
"""Actual unprivileged bubblewrap fixture; no privileged fallback."""
import os, sys, json, subprocess as sp, tempfile, socket, pathlib
if os.geteuid()==0:raise RuntimeError('unprivileged test required')
report={'uid':os.geteuid(),'status':'BLOCKED','scope':'Fixed Python canary in unprivileged bubblewrap mount, PID and network namespaces; not arbitrary runtime certification','checks':[]}
with tempfile.TemporaryDirectory() as t, socket.socket() as s:
    secret=pathlib.Path(t)/'fixture';secret.write_text('local canary');s.bind(('127.0.0.1',0));s.listen()
    program="""import os,socket,json,sys
p,port,net,pid=sys.argv[1:]
checks={'host_file_hidden':not os.path.exists(p),'passwd_hidden':not os.path.exists('/etc/passwd'),'network_namespace':os.readlink('/proc/self/ns/net')!=net,'pid_namespace':os.readlink('/proc/self/ns/pid')!=pid}
try:
 s=socket.create_connection(('127.0.0.1',int(port)),timeout=1);s.close();checks['host_loopback_denied']=False
except OSError:checks['host_loopback_denied']=True
print(json.dumps(checks))
sys.exit(0 if all(checks.values()) else 3)
"""
    cmd=['bwrap','--unshare-all','--cap-drop','ALL','--die-with-parent','--new-session','--clearenv','--ro-bind','/usr','/usr']
    for p in ['/lib','/lib64']:
        if os.path.exists(p):cmd+=['--ro-bind',p,p]
    cmd+=['--proc','/proc','--dev','/dev','--tmpfs','/tmp','--chdir','/tmp','/usr/bin/python3','-c',program,str(secret),str(s.getsockname()[1]),os.readlink('/proc/self/ns/net'),os.readlink('/proc/self/ns/pid')]
    try:
        x=sp.run(cmd,text=True,capture_output=True,timeout=20)
        report['exit']=x.returncode
        if x.stdout:
            checks=json.loads(x.stdout);report['checks']=checks;report['status']='PASS' if x.returncode==0 and all(checks.values()) else 'FAIL'
        else:report['reason']=x.stderr.strip()[:1000]
    except Exception as e:report['reason']=str(e)
pathlib.Path(sys.argv[1]).write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
if report['status']!='PASS':sys.exit(2)
