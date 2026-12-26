"""Reticula Studio 2.0 | portable local server."""
import os, sys, re, shutil, subprocess, json, math, secrets, tempfile, zipfile, time, threading
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from functools import lru_cache

ROOT = Path(__file__).resolve().parent
HOME = ROOT/'core'
JAVA = str(ROOT/'jvm'/'bin'/'java.exe')
CP = os.pathsep.join(str(f) for f in [ROOT/'classes', HOME/'Systre.jar', HOME/'3dt-Main.jar'])
def environment():
    e=os.environ.copy()
    for k in ('JAVA_HOME','JAVA_TOOL_OPTIONS','_JAVA_OPTIONS','JDK_JAVA_OPTIONS','JDK_JAVAC_OPTIONS','CLASSPATH','GAVROG_HOME','PYTHONPATH','PYTHONHOME'):
        e.pop(k,None)
    e['JAVA_HOME']=str(ROOT/'jvm')
    e['PATH']=str(ROOT/'jvm'/'bin')+os.pathsep+str(Path(os.environ['SystemRoot'])/'System32')
    return e
FLAGS = getattr(subprocess,'CREATE_NO_WINDOW',0)
TOKEN = secrets.token_urlsafe(30)
LOCK = threading.BoundedSemaphore(2)
last = time.monotonic()

def records():
    entries=[]
    data = (HOME/'Data'/'rcsr-3dt.cgd').read_text('latin1')
    for block in re.findall(r'(?ims)^[ \t]*TILING\b.*?^END\b',data):
        name=re.search(r'(?im)^NAME\s+(.+)',block)[1].strip().strip('"')
        group=re.search(r'(?im)^GROUP\s+(.+)',block)
        entries.append([name, group[1].strip() if group else '', 'tile',block.strip()+'\n'])
    with zipfile.ZipFile(HOME/'Systre.jar') as z:
        arc=z.read('org/gavrog/apps/systre/rcsr.arc').decode('latin1')
    for key,name in re.findall(r'(?m)^key\s+([0-9 -]+)\s+version[^\n]+\nid\s+([^\n]+)',arc):
        entries.append([name.strip(),'','key',key.strip()])
    entries.extend([['hcb','p6mm','key','2 1 2 0 0 1 2 0 1 1 2 1 0'],
                    ['sql','p4mm','key','2 1 1 0 1 1 1 1 0']])
    return entries

def dot(x,y):return sum(a*b for a,b in zip(x,y))
def cross(x,y):return [x[i-2]*y[i-1]-x[i-1]*y[i-2] for i in range(3)]
def norm(x):return math.sqrt(dot(x,x))
def lattice(params):
    a,b,c,al,be,ga = params
    ca,cb,cg=[math.cos(math.radians(x)) for x in (al,be,ga)]
    sg=math.sin(math.radians(ga))
    q=(ca-cb*cg)/sg
    return [[a,0,0],[b*cg,b*sg,0],[c*cb,c*q,c*math.sqrt(max(0,1-cb*cb-q*q))]]

def geom(path):
    meta={}; edges=[]; tiles=[]; indices={}; across=[]
    for ln in path.read_text('utf8').splitlines():
        k,v=ln.split(' ',1)
        if k=='cell':
            B=json.loads(v)
            dual=[cross(B[i-2],B[i-1]) for i in range(3)]
            vol=dot(B[0],dual[0])
            lengths=list(map(norm,B))
            angles=[math.degrees(math.acos(max(-1,min(1,dot(B[i-2],B[i-1])/
                        lengths[i-2]/lengths[i-1])))) for i in range(3)]
        elif k=='origin':
            o=json.loads(v)
            def frac(p):
                u=[a-b for a,b in zip(p,o)]
                return [round(dot(u,d)/vol,9) for d in dual]
        elif k=='edge':
            a,b,i,j=json.loads(v)
            edges.append([frac(a),frac(b),i,j])
        elif k=='tile':
            kind,c,idx=json.loads(v)
            indices.setdefault(idx,[]).append(len(tiles))
            across.append([])
            tiles.append([kind,frac(c),[]])
        elif k=='across':
            idx,op,c=json.loads(v)
            across[-1].append((idx,op,frac(c)))
        elif k=='face': tiles[-1][2].append([frac(p) for p in json.loads(v)])
        else:meta[k]=v
    if not meta.get('complete'):raise ValueError('3dt geometry incomplete')
    # A reflected basis must retain its handedness in the drawing.
    cell=lattice(lengths+angles)
    if vol<0:cell[2][2]*=-1
    # Convert primitive-image shifts to the displayed (possibly centered) basis.
    def locate(idx,op,c):
        for t in indices.get(idx,[]):
            delta=[a-b for a,b in zip(c,tiles[t][1])]
            if all(abs(x-round(x))<1e-6 for x in delta):
                return [t,op,*map(round,delta)]
        return None
    links=[[locate(*row) for row in block] for block in across]
    return dict(meta,cell=cell,params=lengths+angles,dim=3,edges=edges,tiles=tiles,links=links)

def embedding(s):
    # The P1 export may list the same periodic edge in both directions.
    deg={}; edges={}
    def mod(p):return tuple(round(x*10000)%10000 for x in p)
    def pos(a):return list(map(float,a))+[0.]*(3-dim)
    for ln in s.splitlines():
        v=ln.split()
        if not v:continue
        if v[0]=='CELL':
            params=list(map(float,v[1:]))
            dim=2 if len(params)==3 else 3
            if dim==2:params=params[:2]+[1.,90.,90.,params[-1]]
        if v[0]=='NODE':deg[mod(pos(v[3:]))]=int(v[2])
        if v[0]=='EDGE':
            a,b=pos(v[1:dim+1]),pos(v[dim+1:])
            shift=[math.floor((x+y)*.5+1e-7) for x,y in zip(a,b)]
            a,b=[[round(x-y,6) for x,y in zip(p,shift)] for p in (a,b)]
            edges[tuple(sorted([tuple(a),tuple(b)]))]=[a,b,deg.get(mod(a),0),deg.get(mod(b),0)]
    if not edges:raise ValueError('Systre embedding unavailable')
    return dict(cell=lattice(params),params=params,dim=dim,edges=list(edges.values()),tiles=[])

def compute(kind,source,opts,archive=''):
    if kind not in ('tile','cgd','pgr','ds','key'):raise ValueError('不支持的格式')
    if kind=='key':
        source=' '.join(source.split())
        if not re.fullmatch(r'[23](?: -?\d+)+',source) or len(source)>100000:raise ValueError('请粘贴纯数字 Systre key')
    args=('T' if kind in ('tile','ds') else '')+''.join(x for x in 'MWPOF' if x in opts)
    file='input.'+('cgd' if kind=='tile' else kind)
    with LOCK, tempfile.TemporaryDirectory(prefix='reticula-') as temp:
        base=Path(temp)
        (base/file).write_text(source.strip()+'\n',encoding='utf8')
        if archive:(base/'custom.arc').write_text(archive,encoding='utf8')
        run=subprocess.run([JAVA,'-Xmx512m','-XX:-UsePerfData','-Djava.io.tmpdir=.','-Dfile.encoding=UTF-8','-Djava.awt.headless=true',
                             '-cp',CP,'Bridge',file,args],cwd=temp,env=environment(),timeout=150,capture_output=True,
                             creationflags=FLAGS,encoding='utf8',errors='replace')
        log=(run.stdout+'\n'+run.stderr).strip()
        def read(p):return (base/p).read_text('utf8',errors='replace') if (base/p).exists() else ''
        full=read('full.cgd')
        standard=read('standard.cgd')
        data={}
        if (base/'geom').exists():
            try:data=geom(base/'geom')
            except Exception as e:log+='\n3dt: '+str(e)
        if not data and full:
            try:data=embedding(full)
            except Exception as e:log+='\n'+str(e)
        def extract(pat):
            m=re.search(pat,run.stdout,re.M)
            return m[1].strip() if m else ''
        key=extract(r'Systre key:\s*"([^"]+)"')
        ideal=extract(r'Ideal space group is (.+?)\.')
        found=extract(r'identified with RCSR symbol:\s+Name:\s*([^\n]+)')
        return dict(data,log=log,source=source,standard=standard,full=full,key=key,ideal=ideal,
                    td=extract(r'TD10\s*=\s*(\d+)'),match=found,
                    point=extract(r'Wells point symbols:\s*Node [^:]+:\s*([^\n]+)'),
                    seq=extract(r'Coordination sequences:\s*Node [^:]+:\s*([^\n]+)'),
                    failed=bool(run.returncode or not key),kind=kind)

@lru_cache(maxsize=32)
def catalog_run(idx,opts):
    name,g,kind,source=CAT[idx]
    return compute(kind,source,opts)

class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(30)
    def log_message(self,*a):pass
    def send(self,body,mime='application/json',code=200):
        if not isinstance(body,bytes):body=json.dumps(body,ensure_ascii=False,allow_nan=False).encode('utf8')
        self.send_response(code)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
        self.send_header('Content-Length',str(len(body)));self.end_headers()
        self.wfile.write(body)
    def do_GET(self):
        if self.headers.get('Host')!=HOST:return self.send({},code=403)
        types={'/':'text/html','/app.js':'text/javascript','/tiles.js':'text/javascript','/editor.js':'text/javascript','/draw.js':'text/javascript','/style.css':'text/css'}
        if self.path not in types:return self.send({},code=404)
        p=ROOT/'web'/('index.html' if self.path=='/' else self.path[1:])
        self.send(p.read_bytes(),types[self.path])
    def do_POST(self):
        global last
        if (self.headers.get('Host')!=HOST or self.headers.get('Origin')!='http://'+HOST or
                self.headers.get('X-Reticula')!=TOKEN):return self.send({},code=403)
        last=time.monotonic()
        try:
            length=int(self.headers['Content-Length'])
            if not 0<length<12*1024**2:raise ValueError('请求过大。请拆分文件。')
            d=json.loads(self.rfile.read(length))
            if self.path=='/catalog':res=[v[:3] for v in CAT]
            elif self.path=='/ping':res={}
            elif self.path=='/quit':
                res={};threading.Thread(target=self.server.shutdown,daemon=True).start()
            elif self.path=='/solve':
                opts=d.get('opts','MW')
                arc=d.get('archive','')
                if 'idx' in d:
                    idx=int(d['idx'])
                    if not 0<=idx<len(CAT):raise ValueError()
                    res=catalog_run(idx,opts) if not arc else compute(*CAT[idx][2:],opts,arc)
                else:res=compute(d['kind'],d['source'],opts,arc)
            else:return self.send({},code=404)
            self.send(res)
        except subprocess.TimeoutExpired:self.send({'error':'计算超过 150 秒，已终止该任务。可关闭 Wells 点符号后重试。'})
        except (BrokenPipeError,ConnectionResetError):pass
        except Exception as e:self.send({'error':str(e) or type(e).__name__})

def stop_idle(server):
    while True:
        time.sleep(15)
        if time.monotonic()-last>600:
            server.shutdown();return

def main():
    global CAT,HOST
    for file in [Path(JAVA),ROOT/'jvm/lib/modules',ROOT/'jvm/bin/server/jvm.dll',HOME/'3dt-Main.jar',HOME/'Systre.jar',HOME/'Data/rcsr-3dt.cgd',ROOT/'web/index.html',ROOT/'classes/Bridge.class']:
        if not file.is_file():raise SystemExit('文件缺失，请完整解压软件包。缺少 '+str(file.relative_to(ROOT)))
    if ';' in str(ROOT):raise SystemExit('请将软件移至不含英文分号的目录。')
    if '--self-test' in sys.argv:
        import test_local
        test_local.check()
        return
    CAT=records()
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    HOST='127.0.0.1:'+str(server.server_port)
    url='http://'+HOST+'/#'+TOKEN
    if '--server' in sys.argv or '--console' in sys.argv:print('Reticula | Local only | Ctrl+C to exit\n'+url,flush=True)
    if '--server' not in sys.argv:
        browser=next((Path(os.environ.get(p,''))/q for p,q in [
            ('ProgramFiles(x86)','Microsoft/Edge/Application/msedge.exe'),('ProgramFiles','Microsoft/Edge/Application/msedge.exe'),('ProgramFiles','Google/Chrome/Application/chrome.exe'),('LOCALAPPDATA','Google/Chrome/Application/chrome.exe')]
            if os.environ.get(p) and (Path(os.environ[p])/q).is_file()),None)
        try:
            if browser:subprocess.Popen([str(browser),'--app='+url,'--window-size=1480,940'])
            else:os.startfile(url)
        except OSError:
            os.startfile(url)
    threading.Thread(target=stop_idle,args=(server,),daemon=True).start()
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
if __name__=='__main__':main()

