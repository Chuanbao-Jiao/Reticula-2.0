'use strict';
// World coordinates in the embedding length unit. The camera looks along -z.
const add=(a,b)=>a.map((v,i)=>v+b[i]), mul=(a,k)=>a.map(v=>v*k), sub=(a,b)=>add(a,mul(b,-1)),
 dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
 len=a=>Math.sqrt(dot(a,a)), unit=a=>mul(a,1/(len(a)||1)), mix=(a,b,k)=>add(mul(a,1-k),mul(b,k)),
 mean=ps=>mul(ps.reduce(add,[0,0,0]),1/ps.length), trans=(M,p)=>M.map(v=>dot(v,p)),
 cart=(B,p)=>add(add(mul(B[0],p[0]),mul(B[1],p[1])),mul(B[2],p[2])),
 code=p=>p.map(x=>Math.round(x*100000)).join(','), rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),
 clamp=(v,l,h)=>Math.min(h,Math.max(l,v)), axis=(z,y=[0,0,1])=>{
 z=unit(z); if(Math.abs(dot(z,unit(y)))>.9999)y=[0,1,0];
 const x=unit(cross(y,z)); return [x,cross(z,x),z]
};
function turn(M,x,y){
 const c=Math.cos(x),s=Math.sin(x),d=Math.cos(y),t=Math.sin(y);
 const a=add(mul(M[0],c),mul(M[2],s)),b=cross(a,M[1]);
 return axis(add(mul(b,d),mul(M[1],t)),add(mul(M[1],d),mul(b,-t)))
}
function scene(D,S){
 const B=D.cell,C=p=>cart(B,p),N=S.rep.slice(),net=S.mode!='tile',tile=S.mode!='net';
 if(D.dim===2)N[2]=0;
 const balls=[],rods=[],tris=[],objects=[null],points=new Map(),lines=new Set(),dims=D.dim;
 let count=0;
 const limit=N[0]*N[1]*(N[2]||1);
 if(!tile&&limit*D.edges.length>140000)throw Error('当前超胞过大，请减少重复数。');
 const instances=tile?visibleTiles(D,S):new Map();
 const costs=D.tiles.map(t=>t[2].reduce((n,f)=>n+f.length,0));
 let cost=0;for(const [,l] of instances.values())if((cost+=costs[l])>140000)throw Error('场景过大，请减少重复数或分步生长。');
 function object(o){objects.push(o);return objects.length-1}
 function node(p,k){
   const tag=code(p);if(points.has(tag))return;
   const v=C(p),id=object({type:'node',p,v,k});points.set(tag,id);
   if(S.ball>0)balls.push([v,S.ball/100,S.byDeg?(S.degree[k]||S.node):S.node,id]);
 }
 const degrees=new Map(),wrapped=p=>code(p.map(v=>v-Math.floor(v+1e-6)));
 for(const [p,q,k,l] of D.edges){degrees.set(wrapped(p),k);degrees.set(wrapped(q),l)}
 function bond(p,q,ka,kb){
   const h=[code(p),code(q)].sort().join(':');if(lines.has(h))return;
   lines.add(h);node(p,ka);node(q,kb);
   const v=C(p),u=C(q);rods.push([v,u,S.bond/1000,S.rod,object({type:'edge',p,q,v,u})])
 }
 if(net&&!tile){
   for(const [a,b,ka,kb] of D.edges){
     const lo=a.map((x,i)=>Math.ceil(-Math.max(x,b[i])-1e-5)),hi=a.map((x,i)=>Math.floor(N[i]-Math.min(x,b[i])+1e-5));
     const inside=p=>p.every((x,i)=>x>=-1e-5&&x<=N[i]+1e-5);
     for(let i=lo[0];i<=hi[0];i++)for(let j=lo[1];j<=hi[1];j++)for(let k=lo[2];k<=hi[2];k++){
       const w=[i,j,k],p=add(a,w),q=add(b,w);
       if(S.ends?(!inside(p)&&!inside(q)):(!inside(p)||!inside(q)))continue;
       bond(p,q,ka,kb)
     }
   }
 }
 for(const [tag,[[i,j,k],l]] of instances){
   const [kind,p,faces]=D.tiles[l];
   const co=tileColor(S,tag,kind),w=C([i,j,k]),c=add(C(p),w),
    id=object({type:'tile',kind,tag,v:c,p:add(p,[i,j,k]),sizes:faces.map(f=>f.length)}),seen=new Set();
   count++;
   for(const [fi,face] of faces.entries()){
     if(net)for(let m=0;m<face.length;m++){
       const u=face[m],v=face[(m+1)%face.length];
       bond(add(u,[i,j,k]),add(v,[i,j,k]),degrees.get(wrapped(u)),degrees.get(wrapped(v)))
     }
     const pts=face.map(x=>mix(c,add(C(x),w),S.shrink/100)),mid=mean(pts);
     for(let h=0;h<pts.length;h++){
       let a=pts[h],b=pts[(h+1)%pts.length];
       tris.push([a,b,mid,co,id,fi]);
       if(S.outline){
         const key=[code(a),code(b)].sort().join(':');
         if(!seen.has(key)){rods.push([a,b,S.outline/1000,S.line,id]);seen.add(key)}
       }
     }
   }
 }
 if(S.box){
   const vect=B.map((a,i)=>mul(a,N[i]));
   for(let i=0;i<dims;i++)for(let k=0;k<1<<dims;k++)if(!(k>>i&1)){
     let pt=[0,0,0];for(let j=0;j<dims;j++)if(k>>j&1)pt=add(pt,vect[j]);
     rods.push([pt,add(pt,vect[i]),.008,S.frame,0])
   }
 }
 let low=[Infinity,Infinity,Infinity],high=mul(low,-1),r=0;
 function each(f){for(const [a,b] of rods){f(a);f(b)}for(const [a,b,c] of tris){f(a);f(b);f(c)}for(const [a] of balls)f(a)}
 each(p=>{for(let i=0;i<3;i++){low[i]=Math.min(low[i],p[i]);high[i]=Math.max(high[i],p[i])}});
 const origin=Number.isFinite(low[0])?mix(low,high,.5):C(mul(N,.5));
 each(p=>{r=Math.max(r,len(sub(p,origin)))});
 return {balls,rods,tris,objects,origin,r:Math.max(.3,r+(net?.15:.04)),nodes:points.size,edges:lines.size,count}
}
// Orthographic software rasterizer. Analytic spheres and capped cylinders share the
// same per-pixel depth buffer with the flat-shaded polygon fan triangles.
function render(canvas,G,S,W,H,fast=false,transparent=false,pick=0,facet=-1,interactive=false){
 canvas.width=W;canvas.height=H;
 const ctx=canvas.getContext('2d'),img=ctx.createImageData(W,H),rgba=img.data,z=new Float32Array(W*H).fill(-1e10),
 ids=new Int32Array(W*H),cache=new Map(),sc=Math.min(W,H)*.445*S.zoom/G.r,ox=W*(.5+S.pan[0]),oy=H*(.5+S.pan[1]);
 const project=p=>{const v=trans(S.cam,sub(p,G.origin));return [ox+v[0]*sc,oy-v[1]*sc,v[2]*sc]};
 const bg=rgb(S.bg),light=S.light/100,mat=S.gloss/100;
 const faces=interactive?new Uint16Array(W*H):null;
 let faceId=0;
 const selectedTile=G.objects[pick]?.type==='tile';
 function color(h,id){if(pick&&pick===id&&!selectedTile)h='#ff9737';if(!cache.has(h))cache.set(h,rgb(h));return cache.get(h)}
 function paint(i,d,nx,ny,nz,c,id,flat){
   z[i]=d;ids[i]=id;if(faces)faces[i]=faceId;
   const lambert=Math.max(0,-.44*nx-.57*ny+.694*nz);
   const h=Math.max(0,-.239*nx-.310*ny+.92*nz),h2=h*h,h4=h2*h2,h8=h4*h4;
   const spec=mat*(flat?38*h8:155*h8*h8*h8*h8+35*h8)+13*(1-nz)*(1-nz);
   const m=(.54+.52*lambert+.06*nz-.095*ny)*light,ii=i*4;
   rgba[ii]=c[0]*m+spec;rgba[ii+1]=c[1]*m+spec;rgba[ii+2]=c[2]*m+spec+5*(1-lambert);rgba[ii+3]=255
 }
 function sphere(a,r,c,id){
   let [u,v,w]=a;
   for(let y=Math.max(0,Math.ceil(v-r));y<=Math.min(H-1,v+r);y++){
     let dy=y-v,t=r*r-dy*dy,l=Math.sqrt(t);
     for(let x=Math.max(0,Math.ceil(u-l));x<=Math.min(W-1,u+l);x++){
       let i=y*W+x,dx=x-u,d=Math.sqrt(Math.max(0,t-dx*dx));
       if(w+d>z[i])paint(i,w+d,dx/r,dy/r,d/r,c,id,false)
     }
   }
 }
 for(const [p,q,t,h,id,fi] of G.tris){
   faceId=fi+1;
   const a=project(p),b=project(q),c=project(t),u=sub(b,a),v=sub(c,a),n=cross(u,v),det=n[2];
   if(Math.abs(det)<1e-7)continue;
   const normal=mul(n,Math.sign(det)/len(n)),C=color(h,id),
    x0=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0]))),x1=Math.min(W-1,Math.max(a[0],b[0],c[0])),
    y0=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1]))),y1=Math.min(H-1,Math.max(a[1],b[1],c[1]));
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
     const dx=x-a[0],dy=y-a[1],s=(dx*v[1]-dy*v[0])/det,f=(dy*u[0]-dx*u[1])/det;
     if(s<-.000001||f<-.000001||s+f>1.000001)continue;
     const i=y*W+x,d=a[2]+s*u[2]+f*v[2];
     if(d>z[i])paint(i,d,normal[0],normal[1],normal[2],C,id,true)
   }
 }
 faceId=0;
 for(const [p,q,R,h,id] of G.rods){
   const a=project(p),b=project(q),r=Math.max(.6,R*sc),c=color(h,id);
   sphere(a,r,c,id);sphere(b,r,c,id);
   const [dx,dy,dz]=sub(b,a),L=Math.hypot(dx,dy);if(L<1e-5)continue;
   const ux=dx/L,uy=dy/L,k=dz/L,cos=L/Math.hypot(L,dz),sin=k*cos;
   const y0=Math.max(0,Math.ceil(Math.min(a[1],b[1])-r)),y1=Math.min(H-1,Math.max(a[1],b[1])+r);
   const left=Math.max(0,Math.ceil(Math.min(a[0],b[0])-r)),right=Math.min(W-1,Math.max(a[0],b[0])+r);
   for(let y=y0;y<=y1;y++){
     const dy=y-a[1],mid=a[0]+dy*ux/uy,bound=Math.abs(r/uy),s0=Math.abs(uy)<.01?left:Math.max(left,Math.ceil(mid-bound)),
     s1=Math.abs(uy)<.01?right:Math.min(right,mid+bound);
     for(let x=s0;x<=s1;x++){
       const dx=x-a[0],side=dy*ux-dx*uy;if(Math.abs(side)>r)continue;
       const radial=Math.sqrt(r*r-side*side),along=dx*ux+dy*uy,foot=along+radial*sin;
       if(foot<0||foot>L)continue;
       const d=a[2]+along*k+radial/cos,i=y*W+x;
       if(d>z[i])paint(i,d,(-uy*side-ux*radial*sin)/r,(ux*side-uy*radial*sin)/r,radial*cos/r,c,id,false)
     }
   }
 }
 for(const [p,r,h,id] of G.balls)sphere(project(p),Math.max(.8,r*sc),color(h,id),id);
 // Screen-space contact shading uses short, paired samples at two scales.
 const reach=Math.max(2,sc*.11),offsets=[];
 for(let j=0;j<12;j++){
   const rad=reach*(j%2?1:.42),a=j*Math.PI/6;
   offsets.push([Math.round(rad*Math.cos(a)),Math.round(rad*Math.sin(a)),rad])
 }
 const strength=fast?0:S.shadow/100;
 for(let i=0;i<z.length;i++){
   const k=i*4;
   if(z[i]<-1e9){
     if(!transparent){rgba[k]=bg[0];rgba[k+1]=bg[1];rgba[k+2]=bg[2];rgba[k+3]=255}
   }else if(strength){
     const x=i%W;let shade=0;
     for(let j=0;j<12;j++){
       const o=offsets[j],d=z[i+o[1]*W+o[0]]-z[i];
       if(x+o[0]>=0&&x+o[0]<W&&d>o[2]*.52&&d<reach*5)shade+=Math.min(1,(d/o[2]-.52)*1.25)*(1-d/(reach*5))
     }
     const m=1-strength*shade*.082;rgba[k]*=m;rgba[k+1]*=m;rgba[k+2]*=m
   }
 }
 // Selection is an outline restricted to visible pixels. Never replace a tile's material.
 if(selectedTile&&faces){
   const n=Math.max(2,Math.round(Math.min(W,H)/260));
   for(let i=0;i<ids.length;i++)if(ids[i]===pick){
     const edge=ids[i-n]!==pick||ids[i+n]!==pick||ids[i-n*W]!==pick||ids[i+n*W]!==pick;
     const f=faces[i];
     const rim=facet>=0&&f===facet+1&&(faces[i-n]!==f||faces[i+n]!==f||faces[i-n*W]!==f||faces[i+n*W]!==f);
     if(edge||rim){
       const p=i*4;rgba[p]=255;rgba[p+1]=rim?165:218;rgba[p+2]=rim?36:102
     }
   }
 }
 ctx.putImageData(img,0,0);return {ids,faces,W,H,project}
}
function objFile(G){
 let rows=['# Reticula | embedding units'],index=0;
 const vertex=p=>{rows.push('v '+p.map(x=>x.toFixed(6)).join(' '));return ++index},
 face=(...a)=>rows.push('f '+a.join(' '));
 rows.push('g Tiles');
 for(const [a,b,c] of G.tris)face(vertex(a),vertex(b),vertex(c));
 const ring=(p,u,v,r,n)=>Array.from({length:n},(_,i)=>{let t=2*Math.PI*i/n;return vertex(add(p,add(mul(u,r*Math.cos(t)),mul(v,r*Math.sin(t)))))});
 function strip(a,b){for(let i=0;i<a.length;i++){let j=(i+1)%a.length;face(a[i],a[j],b[j],b[i])}}
 rows.push('g Rods');
 for(const [a,b,r] of G.rods){
   if(len(sub(a,b))<1e-8)continue;
   const [u,v]=axis(sub(b,a)),p=ring(a,u,v,r,12),q=ring(b,u,v,r,12);strip(p,q);face(...p.reverse());face(...q)
 }
 rows.push('g Nodes');
 for(const [p,r] of G.balls){
   let last;
   for(let i=0;i<=10;i++){
     let t=Math.PI*(i/10-.5),cur=ring(add(p,[0,0,r*Math.sin(t)]),[1,0,0],[0,1,0],r*Math.cos(t),20);
     if(last)strip(last,cur);last=cur
   }
 }
 return rows.join('\n')
}
