"""Create deterministic qualification-only source artifact, not application release."""
import hashlib,json,pathlib,sys,zipfile
root=pathlib.Path(__file__).resolve().parents[2]
manifest=root/'rc160-source-manifest.json'
m=json.loads(manifest.read_text())
with zipfile.ZipFile(sys.argv[1],'w',compression=zipfile.ZIP_STORED) as z:
    for f in sorted(m['files'],key=lambda f:f['path']):
        p=(root/f['path']).resolve()
        assert p.is_relative_to(root) and p.is_file()
        data=p.read_bytes()
        assert len(data)==f['bytes'] and hashlib.sha256(data).hexdigest()==f['sha256']
        i=zipfile.ZipInfo(f['path'],(2026,12,31,0,0,0));i.external_attr=0o100644<<16;z.writestr(i,data)
    i=zipfile.ZipInfo(manifest.name,(2026,12,31,0,0,0));i.external_attr=0o100644<<16;z.writestr(i,manifest.read_bytes())
print('Verified kit source hashes:',len(m['files']))
