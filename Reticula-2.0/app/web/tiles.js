'use strict';
// A tile instance is the signed cell translation followed by its basis index.
// The old positive-only keys remain valid (e.g. 0-0-0-3).
const tileKey=(v,t)=>[...v,t].join('-');
function tileAddress(tag){
 const match=/^(-?\d+)-(-?\d+)-(-?\d+)-(\d+)$/.exec(tag);
 if(!match)throw Error('单元地址无效');
 const a=match.slice(1).map(Number);
 if(!a.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<1000000))throw Error('单元地址超出范围');
 return [a.slice(0,3),a[3]]
}
function tileDefaults(){return {ink:{},added:[],cut:[],cluster:[],solo:'',omit:[],hide:[]}}
function tileColor(s,id,k){return s.ink?.[id]||s.colors[k]||'#438fc1'}
function insideBlock(s,xyz){return xyz.every((x,i)=>x>=0&&x<s.rep[i])}
function visibleTiles(d,s){
 const hidden=new Set([...s.omit,...(s.cut||[])]),out=new Map();
 function include(tag,v,t){
   if(hidden.has(tag)||out.has(tag)||!d.tiles[t]||s.hide.includes(d.tiles[t][0]))return;
   out.set(tag,[v,t])
 }
 if(s.solo){
   for(const id of (s.cluster?.length?s.cluster:[s.solo]))include(id,...tileAddress(id))
 }else{
   const [a,b,c]=s.rep;
   for(let i=0;i<a;i++)for(let j=0;j<b;j++)for(let k=0;k<c;k++)for(let l=0;l<d.tiles.length;l++){
     const v=[i,j,k];include(tileKey(v,l),v,l)
   }
   for(const id of s.added||[])include(id,...tileAddress(id))
 }
 return out
}
// Check the actual, unshrunk polygon including edge order (up to reversal).
function sameFacet(p,q,delta){
 if(!p||!q||p.length!==q.length||p.length<3)return false;
 const n=p.length,eq=(a,b)=>a.every((x,i)=>Math.abs(x-b[i]-delta[i])<2e-6);
 for(let j=0;j<n;j++)if(eq(p[0],q[j])){
   for(const dir of [-1,1])if(p.every((x,i)=>eq(x,q[(j+dir*i+n)%n])))return true
 }
 return false
}
const linkCache=new WeakMap();
function tileLinks(d){
 if(linkCache.has(d))return linkCache.get(d);
 const result=d.tiles.map(t=>t[2].map(()=>null)),allFaces=[];
 for(const [i,t] of d.tiles.entries())for(const [f,p] of t[2].entries()){
   const L=d.links?.[i]?.[f];
   if(Array.isArray(L)&&L.length===5&&L.every(Number.isSafeInteger)){
     const [j,g,...delta]=L,back=d.links?.[j]?.[g];
     if(back&&back[0]===i&&back[1]===f&&delta.every((x,k)=>x===-back[k+2])&&sameFacet(p,d.tiles[j]?.[2]?.[g],delta)){
       result[i][f]=L;continue
     }
   }
   allFaces.push({i,f,p,m:mean(p)})
 }
 // Older project snapshots have no neighbor table. Accept only a unique
 // full polygon match under an integer translation, in both directions.
 if(allFaces.length){
   const buckets=new Map(),matches=new Map();
   for(const a of allFaces){
     const key=a.p.length+':'+a.m.map(x=>Math.round(x*1000)%1000).map(x=>(x+1000)%1000).join(',');
     if(!buckets.has(key))buckets.set(key,[]);
     buckets.get(key).push(a)
   }
   for(const bucket of buckets.values())for(const a of bucket){
     const pairs=[];
     for(const b of bucket)if(a!==b){
       const shift=sub(a.m,b.m).map(x=>Math.round(x)||0);
       if(sameFacet(a.p,b.p,shift))pairs.push([b,shift])
     }
     if(pairs.length===1)matches.set(a,pairs[0])
   }
   for(const [a,[b,shift]] of matches)if(matches.get(b)?.[0]===a)result[a.i][a.f]=[b.i,b.f,...shift]
 }
 linkCache.set(d,result);return result
}
function acrossFace(d,tag,f){
 const [v,t]=tileAddress(tag),link=tileLinks(d)[t]?.[f];
 if(!link)return null;
 const [j,g,...delta]=link;
 return {tag:tileKey(add(v,delta),j),face:g,kind:d.tiles[j][0]}
}
function growTargets(d,s,from,oneFace=null){
 const visible=visibleTiles(d,s),targets=new Map();
 let missing=0;
 for(const id of from){
   const a=visible.get(id);if(!a)continue;
   const faces=d.tiles[a[1]][2];
   for(let f=0;f<faces.length;f++)if(oneFace===null||oneFace===f){
     const other=acrossFace(d,id,f);
     if(!other)missing++;
     else if(!visible.has(other.tag))targets.set(other.tag,other)
   }
 }
 return {targets,missing}
}
function addTiles(s,targets,d){
 const more=new Set(s.added),cluster=new Set(s.solo?(s.cluster.length?s.cluster:[s.solo]):[]),kinds=new Set();
 for(const [id,entry] of targets){
   if(!insideBlock(s,tileAddress(id)[0]))more.add(id);
   if(s.solo)cluster.add(id);
   kinds.add(entry.kind)
 }
 s.cluster=[...cluster];s.added=[...more];
 s.cut=s.cut.filter(id=>!targets.has(id));s.omit=s.omit.filter(id=>!targets.has(id));
 // When growing a disabled class, expose only the newly requested neighbors.
 const disabled=s.hide.filter(k=>kinds.has(k));
 if(disabled.length&&d){
   const except=new Set(s.omit);
   const byType=visibleTiles(d,{...s,hide:[],solo:'',cluster:[]});
   for(const [key,[,t]] of byType)if(disabled.includes(d.tiles[t][0])&&!targets.has(key))except.add(key);
   s.omit=[...except]
 }
 s.hide=s.hide.filter(k=>!kinds.has(k))
}
function removeTile(s,id,hideOnly=false){
 if(hideOnly){if(!s.omit.includes(id))s.omit.push(id)}
 else{
   if(!s.cut.includes(id))s.cut.push(id);
   delete s.ink[id]
 }
 if(s.solo){
   s.cluster=s.cluster.filter(k=>k!==id);
   s.solo=s.cluster[0]||id
 }
}
function showTiles(s){s.omit=[];s.solo='';s.cluster=[];s.hide=[]}
function isolateTile(s,tag){s.solo=tag;s.cluster=[tag]}
const editKeys=[...Object.keys(tileDefaults()),'rep'];
function editSnapshot(s){return JSON.stringify(Object.fromEntries(editKeys.map(k=>[k,s[k]])))}
function applySnapshot(s,stored){Object.assign(s,JSON.parse(stored))}
class EditHistory {
 constructor(){this.past=[];this.future=[]}
 push(snapshot){
   this.past.push(snapshot);if(this.past.length>80)this.past.shift();
   this.future=[]
 }
 move(s,back=true){
   const src=back?this.past:this.future,dest=back?this.future:this.past;
   if(!src.length)return false;
   dest.push(editSnapshot(s));applySnapshot(s,src.pop());return true
 }
}
