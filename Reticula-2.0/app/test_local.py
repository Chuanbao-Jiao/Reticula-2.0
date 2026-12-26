"""Offline smoke tests. Uses loopback and only bundled runtimes and local assets."""
import json, threading, http.client
import studio as st

def check():
    import sys
    assert all(st.Path(p).resolve().is_relative_to(st.ROOT) for p in sys.path)
    print("Isolated Python",sys.version.split()[0])
    v=st.subprocess.run([st.JAVA,'-version'],env=st.environment(),capture_output=True,timeout=15,creationflags=st.FLAGS)
    assert not v.returncode,v.stderr
    print(v.stderr.decode(errors='replace').splitlines()[0])
    st.CAT=st.records()
    srv=st.ThreadingHTTPServer(('127.0.0.1',0),st.Handler)
    st.HOST='127.0.0.1:'+str(srv.server_port)
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    def request(path,data=None,valid=True):
        conn=http.client.HTTPConnection(st.HOST,timeout=170)
        conn.request('GET' if data is None else 'POST',path,None if data is None else json.dumps(data),
                {'Origin':'http://'+st.HOST,'X-Reticula':st.TOKEN if valid else '-','Content-Type':'application/json'})
        resp=conn.getresponse()
        b=resp.read()
        assert resp.status==(200 if valid else 403), (resp.status,b[:120])
        conn.close()
        if data is not None:return json.loads(b)
        return b
    try:
        assert b'Reticula' in request('/')
        for file in ['/app.js','/draw.js','/tiles.js','/editor.js','/style.css']:assert len(request(file))>1000
        request('/catalog',{},False)
        cat=request('/catalog',{})
        print('Local UI files OK. Catalog entries:',len(cat))
        def solve(name,kind,opts='MW'):
            i=next(i for i,x in enumerate(cat) if x[0]==name and x[2]==kind)
            v=request('/solve',dict(idx=i,opts=opts))
            assert v.get('edges') and v['key'],v.get('log',str(v))[-500:]
            print(name,kind,v['ideal'],v['td'],len(v['tiles']),len(v['edges']))
            if kind=='tile':
                for t,block in enumerate(v['links']):
                    assert len(block)==len(v['tiles'][t][2])
                    for f,(j,g,x,y,z) in enumerate(block):
                        assert v['links'][j][g]==[t,f,-x,-y,-z]
                        face=v['tiles'][t][2][f]
                        other=v['tiles'][j][2][g]
                        assert len(face)==len(other)
                        for p in face:
                            assert any(all(abs(a-b-c)<2e-6 for a,b,c in zip(p,q,[x,y,z])) for q in other)
            return v
        d=solve('dia','tile')
        assert d['ideal']=='Fd-3m' and d['td']=='981' and len(d['tiles'])==8
        assert solve('dia','key')['key']==d['key']==solve('dia','tile','MPW')['key']
        assert request('/solve',dict(source=d['standard'],kind='cgd'))['key']==d['key']
        p=solve('pcu','tile')
        assert p['td']=='1561' and p['ideal']=='Pm-3m'
        assert request('/solve',dict(source='<1.4:1 3:1,1,1,1:4,3,4>',kind='ds'))['key']==p['key']
        assert solve('hcb','key')['dim']==2
        assert solve('tbo','tile')['match']=='tbo'
        assert request('/solve',dict(source='invalid',kind='key')).get('error')
        assert request('/solve',dict(source='3 1 1 -1 0 0 1 1 0 -1 0 1 1 0 0 -1',kind='key'))['key']==p['key']
        print('Input CGD / DS / key and tile neighbor checks OK')
        print('PASS')
    finally:
        srv.shutdown()
        srv.server_close()

if __name__=='__main__':check()

