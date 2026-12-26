'use strict';
const $=id=>document.getElementById(id),all=q=>[...document.querySelectorAll(q)],token=location.hash.slice(1);
const ico={folder:'M2 6h8l2 2h10v12H2Z M2 6V4h7l2 2',edit:'M14 4l6 6M4 20l5-1L22 6l-5-5L4 14Z',save:'M3 3h15l3 4v14H3Z M7 3v6h9V3 M7 21v-8h10v8',grid:'M3 3h7v7H3Z M14 3h7v7h-7Z M3 14h7v7H3Z M14 14h7v7h-7Z',down:'M12 2v13m-5-5 5 5 5-5M3 15v6h18v-6',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',star:'M12 2l3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1Z',list:'M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12',fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',play:'M6 3l14 9-14 9Z',pause:'M8 4v16m8-16v16',cube:'M12 2 21 7v10l-9 5-9-5V7Z M3 7l9 5 9-5M12 12v10',x:'M5 5l14 14M5 19 19 5'};
const icon=k=>'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+ico[k]+'"/></svg>';
all('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)));
const text=(id,t)=>$(id).textContent=t, click=(id,f)=>$(id).onclick=f;
async function api(path,data={}){
 const r=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Reticula':token},body:JSON.stringify(data)});
 if(!r.ok)throw Error('本地会话无效，请重新启动。');
 const v=await r.json();if(v.error)throw Error(v.error);return v
}
let timer;
function toast(msg){text('toast',msg);$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3600)}
function modal(title,html){text('heading',title);$('content').innerHTML=html;$('modal').showModal()}
click('close',()=>$('modal').close());
function download(name,body,mime='text/plain'){
 const a=document.createElement('a');a.href=URL.createObjectURL(body instanceof Blob?body:new Blob([body],{type:mime}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000)
}
const safe=t=>String(t).replace(/[\\/:*?"<>|\r\n]+/g,'_').slice(0,90)||'net';
const palettes=[
 ['海湾','#207d98','#f0ad59','#74c3b7','#687bbb','#d97365','#244965','#eaf1f4'],
 ['矿物','#436ccc','#8cafe7','#81cbb3','#ec9e45','#b97290','#213653','#f0f3f9'],
 ['松石','#14998d','#89cfb9','#edbd68','#315b6a','#e07b5b','#193e47','#edf5f2'],
 ['陶土','#c25643','#e8b76a','#769eae','#5b637d','#a76e9a','#512f36','#f9f3ec'],
 ['石墨','#576373','#bcc9cf','#8b97a0','#cbd6dc','#687b85','#273341','#ffffff']
];
function base(){return {mode:'tile',rep:[1,1,1],ball:13,bond:39,shrink:85,outline:9,box:false,frame:'#8899ab',ends:false,
 byDeg:false,degree:{},colors:{},...tileDefaults(),shadow:62,light:105,gloss:48,zoom:1,pan:[0,0],cam:axis([4,-6,3.45])}}
let S=base(),G,D,current,cat=[],user=[],stars=new Set(),lib='tile',fav=false,opts='MW',archive='',arcname='',job=0,spin=false,hit,picked=0,pending=false,renderTimer;
const common=['tbo','dia','pcu','srs','qtz','sod','pts','fcu','bor','lon','lvt','bcu','hcb','sql'];
const listData=()=>lib==='user'?user:cat.filter(x=>x.kind===lib);
function list(){
 const q=$('query').value.toLowerCase().trim();
 let arr=listData().filter(x=>(!fav||stars.has(x))&&(x.name+' '+x.group).toLowerCase().includes(q));
 if(lib!=='user'){
   const rank=x=>x.name.toLowerCase()===q?-2:x.name.toLowerCase().startsWith(q)&&q?-1:common.includes(x.name)?common.indexOf(x.name):99;
   arr.sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name))
 }
 text('total',arr.length+' 条');text('scope',fav?'我的收藏':q?'搜索结果':lib==='user'?'已导入 · 本次会话':'常用优先 · A–Z');
 $('list').replaceChildren();
 if(!arr.length)$('list').innerHTML='<p style="padding:0 10px">暂无匹配。可切换结构库或打开本地文件。</p>';
 let pos=0;
 function more(){
   for(const x of arr.slice(pos,pos+80)){
     const row=document.createElement('div');row.className='item'+(x===current?' selected':'');
     row.innerHTML='<b></b><small></small><button class="star'+(stars.has(x)?' on':'')+'" title="收藏">'+icon('star')+'</button>';
     row.firstChild.textContent=x.name;row.title=x.name;row.children[1].textContent=x.group||x.kind.toUpperCase();
     row.onclick=()=>load(x,!!x.config);
     row.lastChild.onclick=e=>{e.stopPropagation();stars.has(x)?stars.delete(x):stars.add(x);if(fav)list();else row.lastChild.classList.toggle('on')};
     row.ref=x;$('list').append(row)
   }pos+=80
 }
 more();$('list').scrollTop=0;$('list').onscroll=()=>{let e=$('list');if(pos<arr.length&&e.scrollTop+e.clientHeight>e.scrollHeight-240)more()}
}
function library(l){lib=l;fav=false;$('stars').classList.remove('on');$('query').value='';all('[data-lib]').forEach(e=>e.classList.toggle('on',e.dataset.lib===lib));list()}
all('[data-lib]').forEach(e=>e.onclick=()=>library(e.dataset.lib));$('query').oninput=list;click('stars',()=>{fav=!fav;$('stars').classList.toggle('on',fav);list()});
function payload(x){return {...(x.idx!=null?{idx:x.idx}:{source:x.source,kind:x.kind}),opts,archive}}
function stop(){spin=false;$('rot').innerHTML=icon('play');$('rot').classList.remove('on')}
function theme(i){
 const p=palettes[i];S.theme=i;S.node=p[1];S.rod=p[6];S.line=p[6];S.bg=p[7];
 for(const [k] of D.tiles)S.colors[k]=p[1+k%5];
 [...new Set(D.edges.flatMap(e=>e.slice(2)))].sort((a,b)=>a-b).forEach((k,j)=>S.degree[k]=p[1+j%5])
}
function view(axisName='iso'){
 const B=D.cell;
 S.cam=axisName==='iso'?(D.dim===2?axis([0,0,1],[0,1,0]):axis([4,-6,3.45])):axis(B['abc'.indexOf(axisName)],axisName==='c'?[0,1,0]:B[2]);
 S.pan=[0,0];S.zoom=1
}
let savedEdit='';
async function load(x,restore=false,newOpts=null){
 if(current&&G&&savedEdit&&savedEdit!==editSnapshot(S)&&!window.confirm('有未保存的单元编辑。继续切换或重算将清空编辑。需要保留时，请先取消并保存项目。'))return;
 const nextOpts=newOpts??(restore&&x.config?x.opts:opts);
 const id=++job;stop();$('status').hidden=false;text('status','正在计算 '+x.name+' …');text('state','3dt / Systre 处理中');
 try{
   let d=restore&&x.snapshot?.edges?x.snapshot:await api('solve',{...payload(x),opts:nextOpts});if(id!==job)return;
   opts=nextOpts;
   D=d;current=x;G=null;hit=null;resetEditor();unpick();
   all('.item').forEach(el=>el.classList.toggle('selected',el.ref===x));text('name',x.name);metrics();
   if(!D.edges){
     $('draw').width=1;$('axes').width=184;text('info','未生成可用几何');text('stat','');text('badge','!');text('state','请查看 Systre 输出');tab(true);
     $('status').hidden=false;text('status','无法绘制，请查看右侧日志');return
   }
   const old=S;S=base();view();theme(old.theme||0);
   if(!D.tiles.length){S.mode='net';S.rep=D.dim===2?[4,4,1]:D.edges.length<32?[2,2,2]:[1,1,1];S.ends=true}
   else if(D.tiles.length===1)S.rep=[2,2,2];
   if(x.name==='tbo'&&D.tiles.length)S.zoom=1.08;
   if(restore&&x.config){
     const a=JSON.parse(JSON.stringify(x.config));
     for(const k of Object.keys(S))if(k in a&&typeof a[k]===typeof S[k]&&a[k]!=null)S[k]=a[k];
     if(!D.tiles.length)S.mode='net';if(S.solo&&!S.cluster.length)S.cluster=[S.solo]
   }
   text('badge',D.dim+'D');text('info',(D.tiles.length?'3dt  ·  '+D.group+'    /    '+D.signature:'Systre  ·  '+(D.ideal||'—')));
   savedEdit=editSnapshot(S);$('status').hidden=true;sync();build();
   text('state',D.failed?'Systre 结果不完整，请查看日志':(D.match?'RCSR  ·  '+D.match:'Systre')+'    /    '+D.ideal+'    /    TD10  '+(D.td||'—'))
 }catch(e){if(id===job){$('status').hidden=true;toast(e.message);text('state','计算失败')}}
}
function finishScene(){
 hit=null;refreshSelection();
 text('stat',[G.nodes?G.nodes+' 节点':'',G.edges?G.edges+' 边':'',S.mode!=='net'?G.count+' 单元':''].filter(Boolean).join('  ·  '));
 if(!G.balls.length&&!G.rods.length&&!G.tris.length)toast(S.mode==='net'?'试试补全边界。':'画布为空，可撤销或还原增删。');request()
}
function build(){
 if(!D?.edges)return;
 try{G=scene(D,S);finishScene()}
 catch(e){toast(e.message);G=null;hit=null;$('draw').width=1;unpick()}
}
function axes(){
 const ctx=$('axes').getContext('2d');ctx.clearRect(0,0,184,184);ctx.lineCap='round';ctx.font='italic 600 24px Georgia';ctx.textAlign='center';
 D.cell.slice(0,D.dim).forEach((v,i)=>{const x=trans(S.cam,unit(v)),color=['#cc5049','#13966d','#3774cc'][i];
 const end=k=>[92+x[0]*k,92-x[1]*k];ctx.beginPath();ctx.moveTo(92,92);ctx.lineTo(...end(53));ctx.lineWidth=4;ctx.strokeStyle=color;ctx.stroke();ctx.fillStyle=color;ctx.beginPath();ctx.arc(...end(53),5,0,Math.PI*2);ctx.fill();
 const [a,b]=end(72);ctx.fillText('abc'[i],a,b+6)})
}
function paint(fast=false){
 if(!G)return;
 let w=$('view').clientWidth,h=$('view').clientHeight,ratio=fast?Math.min(1,650/Math.max(w,h)):Math.min(2,2400/Math.max(w,h));
 hit=render($('draw'),G,S,Math.round(w*ratio),Math.round(h*ratio),fast,false,picked,tileSelection?.face??-1,true);
 axes();text('zoom',Math.round(S.zoom*100)+'%');$('view').style.setProperty('--fg',rgb(S.bg).reduce((a,b)=>a+b)<380?'#eef6ff':'#182f44')
}
function request(fast=false){
 clearTimeout(renderTimer);if(!pending){pending=true;requestAnimationFrame(()=>{pending=false;paint(fast)})}
 if(fast)renderTimer=setTimeout(()=>paint(),150)
}
new ResizeObserver(()=>request()).observe($('view'));
function unpick(){deselectTile()}
function signature(sizes){const m={};for(let v of sizes)m[v]=(m[v]||0)+1;return '['+Object.entries(m).map(([k,v])=>k+(v>1?'^'+v:'')).join('.')+']'}
const fmt=p=>p.slice(0,D.dim).map(x=>(Math.abs(x)<.00001?0:x).toFixed(4)).join('  ');
function pick(e){
 if(!G||!hit)return;
 const x=Math.floor(e.offsetX*hit.W/$('draw').clientWidth),y=Math.floor(e.offsetY*hit.H/$('draw').clientHeight);
 picked=hit.ids[y*hit.W+x];let o=G.objects[picked];request();
 if(!o){unpick();return}
 if(o.type==='tile'){
   const f=hit.faces[y*hit.W+x]-1;
   chooseTile(o,f);return
 }
 tileSelection=null;editUI();
 if(pen!=='pick'){unpick();toast('请点击彩色铺砌面内部，避开节点和棱线。');return}
 $('inspect').hidden=false;
 $('inspect').innerHTML='<div class="row"><b id="picked"></b><div class="spacer"></div><button id="unpick">×</button></div><div id="xyz"></div>';
 text('picked',o.type==='node'?'节点 · '+(o.k||'?')+' 连接':'边长 '+len(sub(o.v,o.u)).toFixed(5)+'（嵌入单位）');
 text('xyz',fmt(o.p)+(o.q?' → '+fmt(o.q):''));click('unpick',()=>{unpick();request()});
}
let drag;
const canvas=$('draw');canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointerdown=e=>{if(!G)return;stop();if(!hit)paint();drag={x:e.clientX,y:e.clientY,pan:e.button!==0||e.shiftKey,moved:0};canvas.setPointerCapture(e.pointerId)};
canvas.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 drag.moved+=Math.abs(dx)+Math.abs(dy);drag.x=e.clientX;drag.y=e.clientY;
 if(drag.pan)S.pan=[S.pan[0]+dx/canvas.clientWidth,S.pan[1]+dy/canvas.clientHeight];
 else S.cam=turn(S.cam,dx*.009,dy*.009);request(true)};
canvas.onpointerup=e=>{if(drag&&drag.moved<4&&!drag.pan)pick(e);drag=null;request(true)};canvas.onpointercancel=()=>drag=null;
function zoom(r){S.zoom=clamp(S.zoom*r,.15,8);request(true)}
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0013))};canvas.ondblclick=()=>{if(G&&pen==='pick'){unpick();view();request()}};
click('plus',()=>zoom(1.2));click('minus',()=>zoom(1/1.2));click('fit',()=>{S.pan=[0,0];S.zoom=1;request()});
all('[data-axis]').forEach(e=>e.onclick=()=>{if(G){stop();view(e.dataset.axis);request()}});
click('expand',()=>{document.querySelector('main').classList.toggle('focus');placeEditor()});
click('rot',()=>{if(!G)return;if(spin){stop();request();return}spin=true;$('rot').innerHTML=icon('pause');$('rot').classList.add('on');
 let last=performance.now();function step(now){if(!spin)return;S.cam=turn(S.cam,Math.min(100,now-last)*.0004,0);last=now;paint(true);requestAnimationFrame(step)}requestAnimationFrame(step)});
function sliders(id,rows){
 for(const [key,label,min,max,unit] of rows){
   const row=document.createElement('label');row.className='control';
   row.innerHTML=label+'<input type="range" min="'+min+'" max="'+max+'" id="'+key+'"><output id="'+key+'Value"></output>';$(id).append(row);
   $(key).dataset.unit=unit;$(key).oninput=()=>{S[key]=+$(key).value;text(key+'Value',S[key]+unit);if(id==='lights')request(true);else build()}
 }
}
sliders('tilesliders',[['shrink','单元尺寸',20,100,'%'],['outline','棱线半径',0,35,'']]);
sliders('netsliders',[['ball','节点半径',0,34,''],['bond','连线半径',4,110,'']]);
sliders('lights',[['light','亮度',50,145,'%'],['gloss','高光',0,100,'%'],['shadow','接触阴影',0,100,'%']]);
function sync(){
 if(!D?.edges)return;
 $('ends').parentElement.hidden=S.mode!=='net';
 $('tileSection').hidden=S.mode==='net';$('netSection').hidden=S.mode==='tile';$('degrees').hidden=!S.byDeg;
 all('[data-mode]').forEach(e=>{e.disabled=!D.tiles.length&&e.dataset.mode!=='net';e.classList.toggle('on',e.dataset.mode===S.mode)});
 all('#options input[id]').forEach(e=>{
   if(e.closest('#tileEdit'))return;
   if(e.type==='number'){const i='abc'.indexOf(e.id);e.value=S.rep[i];e.disabled=i>=D.dim;return}
   if(e.type==='checkbox')e.checked=S[e.id];else e.value=S[e.id];
   if(e.type==='range')text(e.id+'Value',e.value+e.dataset.unit)
 });
 all('#themes button').forEach((el,i)=>el.classList.toggle('active',S.theme===i));
 $('tiletypes').replaceChildren();$('degrees').replaceChildren();
 function colorRow(id,key,label,map,check){
   const row=document.createElement('div');row.className='row btm';row.innerHTML='<span></span><div class="spacer"></div><input type="color">';
   row.firstChild.textContent=label;const input=row.lastChild;input.value=map[key];input.oninput=()=>{map[key]=input.value;build()};
   if(check){const box=document.createElement('input');box.type='checkbox';box.checked=!S.hide.includes(key);
   box.onchange=()=>updateEdit(()=>{S.solo='';S.cluster=[];S.hide=box.checked?S.hide.filter(k=>k!==key):[...S.hide,key]});row.append(box)}$(id).append(row)
 }
 for(const k of [...new Set(D.tiles.map(t=>t[0]))].sort((a,b)=>a-b)){
   const f=D.tiles.find(t=>t[0]===k)[2];colorRow('tiletypes',k,'T'+(k+1)+'  '+signature(f.map(v=>v.length)),S.colors,true)
 }
 for(const k of Object.keys(S.degree))colorRow('degrees',k,k+' 连接',S.degree,false)
}
palettes.forEach((p,i)=>{const e=document.createElement('button');e.title=p[0];e.innerHTML=p.slice(1,4).map(h=>'<i style="background:'+h+'"></i>').join('');
 e.onclick=()=>{if(D?.edges){theme(i);sync();build()}};$('themes').append(e)});
all('#options input[type=color]:not(#tint),#options input[type=checkbox]').forEach(e=>e.oninput=()=>{S[e.id]=e.type==='color'?e.value:e.checked;$('degrees').hidden=!S.byDeg;build()});
all('.reps input').forEach((e,i)=>e.onchange=()=>{const n=clamp(Math.round(+e.value)||1,1,8);
 if(S.mode==='net'){S.rep[i]=+n;e.value=n;build()}else updateEdit(()=>{S.rep[i]=n;S.solo='';S.cluster=[]})});
all('[data-mode]').forEach(el=>el.onclick=()=>{S.mode=el.dataset.mode;pen='pick';sync();build()});
click('all',()=>updateEdit(()=>showTiles(S),true,true));click('white',()=>{S.bg='#ffffff';sync();request()});click('black',()=>{S.bg='#172433';sync();request()});
click('reset',()=>{if(!D?.edges)return;const {rep,mode,cam}=S;const changes=editSnapshot(S);S={...base(),rep,mode,cam};applySnapshot(S,changes);theme(0);sync();build()});
function tab(show){$('results').hidden=!show;$('options').hidden=show;$('analysis').classList.toggle('active',show);$('design').classList.toggle('active',!show)}
click('design',()=>tab(false));click('analysis',()=>tab(true));
function metrics(){
 const el=$('metrics');el.replaceChildren();text('log',D.log);
 function metric(k,v){if(v){const d=document.createElement('div');d.className='metric';const s=document.createElement('small');s.textContent=k;d.append(s,document.createTextNode(v));el.append(d)}}
 metric('RCSR · 本机存档',D.match||'未匹配或未完成');metric('网络理想空间群',D.ideal);metric('3dt 铺砌群',D.group);
 metric('铺砌符号',D.signature);metric('传递性',D.transitivity);metric('TD10',D.td);metric('Wells 点符号 · 首个节点',D.point);metric('配位序列 · 首个节点',D.seq);
 if(D.params)metric('显示晶胞 · 嵌入单位 / °',(D.dim===2?[D.params[0],D.params[1],D.params[5]]:D.params).map(x=>x.toFixed(4)).join('  '));
 metric('Systre key',D.key);
 if(D.key){let b=document.createElement('button');b.className='link';b.textContent='复制 key';b.onclick=()=>copy(D.key);el.append(b)}
 const t=cat.find(x=>x.kind==='tile'&&x.name===D.match);
 if(t&&!D.tiles?.length){const b=document.createElement('button');b.className='link';b.textContent='查看同名库铺砌 ↗';b.onclick=()=>{library('tile');tab(false);load(t)};el.append(b)}
}
async function copy(s){await navigator.clipboard.writeText(s);toast('已复制')}
click('copylog',()=>copy(D.log));click('out',()=>download(safe(current.name)+'.out',D.log));

function parse(src,name){
 const s=src.trim(),label=name.replace(/\.[^.]+$/,'');
 if(/\.reticula$/i.test(name)){
   const v=JSON.parse(s);
   if(v.format!=='reticula-1'||!['tile','ds','cgd','pgr','key'].includes(v.kind)||typeof v.source!=='string')throw Error('项目格式错误');
   const conf=v.config;
   if(!conf||!Array.isArray(conf.rep)||conf.rep.length!==3||!conf.rep.every(i=>Number.isInteger(i)&&i>0&&i<=8)||!['tile','both','net'].includes(conf.mode))throw Error('项目参数无效');
   return [{name:String(v.name),kind:v.kind,source:v.source,config:conf,opts:String(v.opts),snapshot:v.snapshot,group:'项目'}]
 }
 if(/\.arc$/i.test(name)){archive=s;arcname=name;toast('已加载自定义存档 '+name);return []}
 const blocks=s.match(/^[ \t]*(?:TILING|CRYSTAL|PERIODIC_GRAPH|NET)\b[\s\S]*?^[ \t]*END\b[^\n]*/gim);
 if(blocks)return blocks.map((b,i)=>({source:b,kind:/^\s*TILING\b/i.test(b)?'tile':'cgd',name:b.match(/^[ \t]*NAME[ \t]+["']?([^"'\n\r#]+)/im)?.[1].trim()||label+' '+(i+1),group:'CGD'}));
 const ds=s.match(/<[^<>]*:[^<>]*>/g);
 if(ds)return ds.map((d,i)=>({source:d,kind:'ds',name:label+' '+(i+1),group:'DS'}));
 const key=s.match(/^(?:Systre key:\s*)?"?([23](?:\s+-?\d+)+)"?$/i);
 if(key)return [{source:key[1],kind:'key',name:label,group:'KEY'}];
 throw Error('无法读取 '+name+'。请检查 CGD 的 END 行、DS 或数字 key。')
}
function addUser(xs){
 if(!xs.length){if(current)load(current);return}
 user.unshift(...xs);library('user');load(xs[0],true)
}
async function files(fs){
 const xs=[],errors=[];
 for(const f of fs){try{if(f.size>10*1024**2)throw Error('文件过大，请拆分到 10 MB 以内');xs.push(...parse(await f.text(),f.name))}catch(e){errors.push(e.message)}}
 if(xs.length||!errors.length)addUser(xs);if(errors.length)toast(errors.join(' / '))
}
click('open',()=>$('files').click());$('files').onchange=e=>{files([...e.target.files]);e.target.value=''};
window.ondragover=e=>e.preventDefault();window.ondrop=e=>{e.preventDefault();files([...e.dataTransfer.files])};
click('paste',()=>{
 modal('输入结构','<p>粘贴 CGD、周期图、Delaney 符号或 Systre key。支持多条 CGD 记录。</p><textarea rows="12" id="src" spellcheck="false"></textarea><p id="err"></p><div class="row"><button id="ex">pcu 示例</button><button id="here">当前输入</button><div class="spacer"></div><button class="primary" id="run">计算并绘制</button></div>');
 click('ex',()=>$('src').value='PERIODIC_GRAPH\nNAME cube\nEDGES\n1 1 1 0 0\n1 1 0 1 0\n1 1 0 0 1\nEND');
 click('here',()=>$('src').value=D?.source||'');click('run',()=>{try{const xs=parse($('src').value,'input.txt');$('modal').close();addUser(xs)}catch(e){text('err',e.message)}})
});
click('save',()=>{if(!G)return toast('没有可保存的场景');download(safe(current.name)+'.reticula',JSON.stringify({format:'reticula-1',kind:D.kind,name:current.name,source:D.source,config:S,opts,snapshot:D}));savedEdit=editSnapshot(S)});
click('export',()=>{
 if(!D||!current)return;stop();
 modal('导出图形与数据','<div class="row"><select id="res"><option>2048</option><option selected>4096</option><option>6000</option></select>px · 长边<div class="spacer"></div><label class="row">透明背景<input id="alpha" type="checkbox" checked></label></div><p>保持画布比例和当前视角，隐藏界面、坐标轴与选中标记。</p><div class="row"><button id="png" class="primary">保存 PNG</button><button id="obj">OBJ 几何</button></div><p>OBJ 包含可见的三维几何，不含配色。CGD 使用 Systre 的网络嵌入。</p><div class="row" id="formats" style="flex-wrap:wrap"></div><p id="msg"></p>');
 const name=safe(current.name);
 $('png').disabled=$('obj').disabled=!G;
 for(const [label,suffix,body] of [['原始结构','-input.'+({tile:'cgd'}[D.kind]||D.kind),D.source],['标准 CGD','.cgd',D.standard],['完整晶胞','-full.cgd',D.full],['DS','.ds',D.ds],['Key','.key',D.key],['计算日志','.out',D.log]]){
   if(!body)continue;const b=document.createElement('button');b.textContent=label;b.onclick=()=>download(name+suffix,body);$('formats').append(b)
 }
 click('png',()=>{
   const w=canvas.clientWidth,h=canvas.clientHeight,l=+$('res').value/Math.max(w,h),alpha=$('alpha').checked;
   text('msg','正在渲染…');$('png').disabled=true;
   setTimeout(()=>{try{
     const c=document.createElement('canvas');render(c,G,S,Math.round(w*l),Math.round(h*l),false,alpha);
     c.toBlob(b=>{if(b)download(name+'-'+S.mode+'.png',b);if($('msg')){text('msg',b?'已生成 '+c.width+' × '+c.height+' PNG':'生成失败，请降低尺寸');$('png').disabled=false}c.width=1})
   }catch(e){if($('msg')){text('msg',e.message);$('png').disabled=false}}},60)
 });
 click('obj',()=>{if(G.rods.length*24+G.balls.length*220+G.tris.length*3>1500000)return text('msg','网格过大，请减少超胞。');download(name+'.obj',objFile(G))})
});
click('tools',()=>{
 modal('计算设置','<p>Reticula Studio 2.0 · Windows 便携版<br>本地计算使用包内的 Gavrog 核心和历史结构库。</p>'+
 [['M','3dt · 使用最大对称性'],['P','3dt · 使用原胞'],['W','Systre · 计算 Wells 点符号'],['O','Systre · 尝试使用输入嵌入'],['F','关闭坐标松弛']].map(([k,t])=>'<label class="row btm">'+t+'<div class="spacer"></div><input type="checkbox" id="opt'+k+'" '+(opts.includes(k)?'checked':'')+'></label>').join('')+
 '<p id="arc"></p><div class="row"><button id="cleararc">卸载自定义存档</button><div class="spacer"></div><button class="primary" id="apply">应用并重算</button></div>');
 text('arc','自定义 ARC · '+(arcname||'未加载，可通过打开文件载入'));
 click('cleararc',()=>{archive=arcname='';text('arc','已卸载')});
 click('apply',()=>{const next=[...'MPWOF'].filter(k=>$('opt'+k).checked).join('');$('modal').close();if(current)load(current,false,next);else opts=next})
});
let batching=false;
click('batch',()=>{
 if(batching)return toast('已有批量任务正在运行。');
 const xs=lib==='user'?user.slice():[...stars];
 if(!xs.length)return toast('请先导入文件，或在库中点星标选择结构。');
 modal('批量分析','<p>将逐条分析'+(lib==='user'?'「我的」中所有':'所有收藏的')+' '+xs.length+' 个结构并导出 CSV。每个结构独立识别。关闭窗口后停止排队。</p><p id="progress"></p><button id="go" class="primary">开始计算</button>');
 click('go',async()=>{
   batching=true;$('go').disabled=true;const progress=$('progress'),rows=[['Name','RCSR','Ideal group','TD10','Wells (first)','CS (first)','Tiling','Systre key','Status']];
   try{for(const x of xs){
     if(!$('modal').open||!progress.isConnected)break;
     progress.textContent=(rows.length)+' / '+xs.length+'  '+x.name;
     try{let r=await api('solve',payload(x));rows.push([x.name,r.match,r.ideal,r.td,r.point,r.seq,r.signature,r.key,r.failed?'Check log':'OK'])}catch(e){rows.push([x.name,'','','','','','','',e.message])}
   }
   if(rows.length>1)download('Reticula.csv','\ufeff'+rows.map(r=>r.map(v=>'"'+String(v||'').replace(/^\s*[=+@-]/,"'"+'$&').replace(/"/g,'""')+'"').join(',')).join('\r\n'),'text/csv');
   progress.textContent='已完成 '+(rows.length-1)+' 条'
   }finally{batching=false}
 })
});
click('help',()=>modal('Reticula · 使用说明','<p>单块色优先于类别色，点“随类别”可取消。“仅看此块”可从单块开始生长。“全部显示”只解除隐藏，“还原增删”才会重建原超胞。增删只影响画面与几何导出，原 CGD、DS 和网络分析不变。切换结构或重算前请保存项目。</p><p>铺砌库来自软件包内的 3dt 数据。网络库从 Systre 内置 ARC 读取，并附 hcb、sql 两个二维例子。按 / 搜索，双击画布复位，F 居中，Tab 切换专注视图。</p><p>铺砌记录可以显示网络、单元及叠加图。单击面可单独调色、沿面生长（G）、补齐邻居（Shift+G）或删除（Del）。左侧工具可连续生长或删除，Esc 返回选择。撤销和重做使用 Ctrl+Z / Ctrl+Y。只有共面关系通过验证才能添加。普通网络只显示 Systre 嵌入，匹配成功后可从分析页另行打开同名库铺砌。</p><p>晶胞尺寸、拾取长度和 OBJ 使用嵌入单位，坐标为分数坐标。节点半径读数除以 100，连线和棱线半径除以 1000。非平面面片按顶点均值作三角扇近似。</p><p>加载可信的 CGD、DS、数字 key 或项目文件。自定义 ARC 仅本次会话生效。不能直接把原子 CIF 当作简化网络。未匹配到旧存档不能证明新拓扑。</p><p>便携版不启动原版程序，也不读取旧版 .3dt 场景。请在退出前保存项目。仅在本机运行。</p>'));
click('quit',async()=>{if(G&&savedEdit&&savedEdit!==editSnapshot(S)&&!confirm('有未保存的单元编辑。仍然退出？'))return;await api('quit');document.body.replaceChildren();document.body.style.padding='32px';document.body.textContent='本地服务已停止，可以关闭窗口。'});
window.onkeydown=e=>{
 if($('modal').open||/TEXTAREA|SELECT/.test(e.target.tagName)||(e.target.tagName==='INPUT'&&/text|search|number/.test(e.target.type)))return;
 if(tileShortcuts(e))return;
 if(e.key==='/'){e.preventDefault();$('query').focus()}
 if(e.key==='Tab'){e.preventDefault();$('expand').click()}
 if(e.key==='Escape'){unpick();request();document.querySelector('main').classList.remove('focus');placeEditor()}
 if(e.key.toLowerCase()==='f')$('fit').click();
 if(e.ctrlKey&&e.key==='s'){e.preventDefault();$('save').click()}
 if(e.ctrlKey&&e.key==='o'){e.preventDefault();$('open').click()}
};
setupTiles();
(async()=>{
 try{
  cat=(await api('catalog')).map(([name,group,kind],idx)=>({name,group,kind,idx}));
  library('tile');await load(cat.find(x=>x.name==='tbo')||cat[0]);
  setInterval(()=>api('ping').catch(()=>text('state','本地服务已断开，请重启')),30000)
 }catch(e){text('state',e.message);toast(e.message)}
})();
