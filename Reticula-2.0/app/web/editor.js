'use strict';
let tileSelection=null,pen='pick',editsHistory,liveColor=null;
function resetEditor(){
 tileSelection=null;pen='pick';editsHistory=new EditHistory();liveColor=null;
 $('tileEdit').hidden=$('tileOps').hidden=$('tools11').hidden=true
}
function editUI(){
 const t=G?.objects[picked],isTile=t?.type==='tile',enabled=!!(D?.tiles?.length&&S.mode!=='net');
 $('tileOps').hidden=$('tools11').hidden=!enabled;
 $('tileEdit').hidden=!enabled||!isTile;
 if(!enabled){pen='pick';$('draw').style.cursor='';return}
 const active=pen==='grow'?'点一个面添加邻居。拖动仍可旋转。':pen==='erase'?'单击移除一块。按 Esc 回到选择。':'单击一块即可单独改色。点击面可指定生长方向。';
 text('editTip',S.solo?'局部视图 · 可继续生长。点“全部显示”返回。':active);
 $('draw').style.cursor=pen==='grow'?'crosshair':pen==='erase'?'not-allowed':'';
 all('[data-pen]').forEach(b=>b.classList.toggle('active',b.dataset.pen===pen));
 $('undo').disabled=!editsHistory.past.length;
 $('redo').disabled=!editsHistory.future.length;
 const paints=Object.keys(S.ink).length;
 const removed=new Set(S.cut);
 text('edits','新增 '+S.added.filter(k=>!removed.has(k)).length+' · 删除 '+S.cut.length+' · 改色 '+paints);
 $('clearTints').disabled=!paints;
 $('recover').disabled=!S.added.length&&!S.cut.length&&!S.solo&&!S.omit.length&&!S.hide.length;
 $('growAll').disabled=!G?.count;
 if(!isTile)return;
 const [v,l]=tileAddress(t.tag),f=tileSelection.face;
 text('tileId','T'+(t.kind+1)+'  ·  第 '+(l+1)+' 块  '+signature(t.sizes));
 text('tileCoords','晶胞 ['+v.join(', ')+']　中心 '+fmt(t.p));
 const value=tileColor(S,t.tag,t.kind);
 $('tint').value=value;$('hex').value=value.toUpperCase();
 $('inherit').disabled=!Object.hasOwn(S.ink,t.tag);
 const dir=$('direction');dir.replaceChildren(new Option('请点一个面','-1'));
 const visible=new Set(G.objects.filter(a=>a?.type==='tile').map(a=>a.tag));
 let free=0;
 for(const [i,n] of t.sizes.entries()){
   const dest=acrossFace(D,t.tag,i),used=dest&&visible.has(dest.tag);
   const note=!dest?'未配对':used?'已占用':'→ T'+(dest.kind+1);
   if(dest&&!used)free++;
   dir.add(new Option((i+1)+'  ·  '+n+' 边面  '+note,String(i)))
 }
 dir.value=String(f);
 const a=f>=0?acrossFace(D,t.tag,f):null,occupied=a&&visible.has(a.tag);
 text('adjacent',!a?(f<0?'请点面内部或选择面编号。':'此面没有可验证的邻居。'):
   occupied?'这一面已有邻居，可改选其他面。':'邻居 T'+(a.kind+1)+'  ·  晶胞 ['+tileAddress(a.tag)[0].join(', ')+']');
 $('growOne').disabled=!a||occupied;
 $('growShell').disabled=free===0;
 $('growShell').title='补齐当前块周围的共面邻居';
 text('solo',S.solo&&G.count===1?'返回全部':'仅看此块')
}
function refreshSelection(){
 picked=tileSelection&&G?G.objects.findIndex(o=>o?.type==='tile'&&o.tag===tileSelection.tag):0;
 if(picked<=0){picked=0;tileSelection=null}
 $('inspect').hidden=true;editUI()
}
function deselectTile(){tileSelection=null;picked=0;$('inspect').hidden=true;editUI()}
function chooseTile(o,face){
 stop();liveColor=null;tileSelection={tag:o.tag,face};refreshSelection();request();
 if(pen==='erase'){dropTile(false);return}
 if(pen==='grow'){
   if(face<0){toast('请点击面内部，避开棱线');return}
   grow('face');return
 }
 tab(false);$('options').scrollTop=0
}
function updateEdit(fn,keep=true,fit=false){
 if(!D?.tiles?.length||S.mode==='net')return;
 stop();
 const old=editSnapshot(S),selected=tileSelection;
 try{
   fn();
   if(old===editSnapshot(S))return;
   const next=scene(D,S);
   editsHistory.push(old);G=next;
   if(!keep)tileSelection=null;
   if(fit){S.pan=[0,0];S.zoom=1}
   sync();finishScene()
 }catch(e){
   applySnapshot(S,old);tileSelection=selected;sync();build();toast(e.message)
 }
}
function undoEdit(back){
 if(!D?.tiles?.length||S.mode==='net')return;
 stop();
 if(editsHistory.move(S,back)){
   tileSelection=null;liveColor=null;sync();build();toast(back?'已撤销':'已重做')
 }
}
function grow(action){
 if(!G||(!tileSelection&&action!=='all'))return;
 const sources=action==='all'?G.objects.filter(o=>o?.type==='tile').map(o=>o.tag):[tileSelection.tag];
 const f=action==='face'?tileSelection.face:null;
 if(f!==null&&f<0)return toast('请先点面内部或选择面编号。');
 const {targets,missing}=growTargets(D,S,sources,f);
 if(!targets.size)return toast(missing?'共面关系未通过校验，无法生长。':'邻居已经存在，没有重复添加。');
 const first=targets.values().next().value;
 const before=G;
 updateEdit(()=>{
   addTiles(S,targets,D);
   if(action==='face')tileSelection={tag:first.tag,face:-1};
 },true,true);
 if(G!==before&&G&&G.count-before.count===targets.size){
   toast('新增 '+targets.size+' 块'+(missing?'，跳过 '+missing+' 个未配对面':''));
   if(action==='face'&&pen==='pick')$('options').scrollTop=0
 }
}
function dropTile(hide){
 const id=tileSelection?.tag;if(!id)return;
 updateEdit(()=>removeTile(S,id,hide),false);
 if(G&&!G.count)toast('当前没有可见单元。可撤销或还原增删。')
}
function applyTint(value){
 const id=tileSelection?.tag;if(!id)return;
 if(value===null)updateEdit(()=>delete S.ink[id]);
 else if(/^#[0-9a-f]{6}$/i.test(value))updateEdit(()=>{S.ink[id]=value.toLowerCase()});
 else toast('请输入六位十六进制色值，如 #CB0505。')
}
function setPen(p){
 stop();pen=p;if(p!=='pick')deselectTile();editUI();request()
}
function placeEditor(){
 const main=document.querySelector('main');
 if(main.classList.contains('focus'))$('view').append($('tileEdit'));
 else $('options').prepend($('tileEdit'))
}
function tileShortcuts(e){
 if(!D?.tiles?.length||S.mode==='net')return false;
 const key=e.key.toLowerCase();
 if((e.ctrlKey||e.metaKey)&&(key==='z'||key==='y')){
   e.preventDefault();undoEdit(key==='z'&&!e.shiftKey);return true
 }
 if(key==='delete'&&tileSelection){e.preventDefault();dropTile(false);return true}
 if(key==='escape')setPen('pick');
 if(!e.ctrlKey&&!e.altKey&&!e.metaKey&&key==='g'&&tileSelection){e.preventDefault();grow(e.shiftKey?'shell':'face');return true}
 return false
}
function setupTiles(){
 resetEditor();
 all('[data-pen]').forEach(b=>b.onclick=()=>setPen(pen===b.dataset.pen?'pick':b.dataset.pen));
 click('endEdit',()=>{deselectTile();request()});
 click('undo',()=>undoEdit(true));click('redo',()=>undoEdit(false));
 click('growOne',()=>grow('face'));click('growShell',()=>grow('shell'));click('growAll',()=>grow('all'));
 click('deleteOne',()=>dropTile(false));click('omit',()=>dropTile(true));
 click('solo',()=>{if(tileSelection)updateEdit(()=>{if(S.solo&&G.count===1)showTiles(S);else isolateTile(S,tileSelection.tag)},true,true)});
 click('showTiles',()=>updateEdit(()=>showTiles(S),true,true));
 click('recover',()=>updateEdit(()=>{
    showTiles(S);S.cut=[];S.added=[];
    for(const id of Object.keys(S.ink))if(!insideBlock(S,tileAddress(id)[0]))delete S.ink[id]
 },false,true));
 click('clearTints',()=>updateEdit(()=>{S.ink={}}));
 $('direction').onchange=e=>{if(tileSelection){tileSelection.face=+e.target.value;editUI();request();e.target.blur()}};
 click('inherit',()=>applyTint(null));
 for(const c of ['#CB0505','#E47E38','#F8C54B','#0C977D','#267CBC','#0000FF','#895AC4','#C8528D','#435066']){
   const b=document.createElement('button');b.title=c;b.setAttribute('aria-label',c);b.style.background=c;
   b.onclick=()=>applyTint(c);$('swatches').append(b)
 }
 const tint=$('tint'),hex=$('hex');
 hex.onchange=()=>{applyTint('#'+hex.value.trim().replace(/^#/,''));editUI()};
 hex.onkeydown=e=>{if(e.key==='Enter')hex.blur();if(e.key==='Escape'){editUI();hex.blur()}};
 // Preview a color continuously, while grouping a picker session into one undo step.
 tint.oninput=()=>{
   if(!tileSelection)return;
   if(!liveColor)liveColor=editSnapshot(S);
   S.ink[tileSelection.tag]=tint.value;hex.value=tint.value.toUpperCase();
   for(const tri of G.tris)if(tri[4]===picked)tri[3]=tint.value;
   request()
 };
 tint.onchange=()=>{
   if(!liveColor)return applyTint(tint.value);
   if(liveColor!==editSnapshot(S))editsHistory.push(liveColor);
   liveColor=null;editUI()
 };
}
