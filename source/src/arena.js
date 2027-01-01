// World units are metres. North points towards -Z.
// One source unit maps to one inch throughout the room, hull and movement.
export const U=.0254, X=504*U, Z=640*U, R=16*U, EYE=64*U, MAX=215, LIMIT=MAX*.34;
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const lerp=(a,b,t)=>a+(b-a)*t;
export const hypot=(x,z)=>Math.sqrt(x*x+z*z);
export const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z);
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const angle=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
export function randomStream(seed=1){
  let s=seed>>>0;
  const draw=()=>{s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296};
  draw.state=()=>s;return draw;
}
export const cover=[],banks=[];
// Metal strips on the white concrete panels, shared by drawing and traces.
export const BAND=3*U;
const rimWidths={outer:2.5,gate:2.85,inner:2.19};
function block(type,x,z,w,d,h,rot=0,label=''){
  const c=Math.cos(rot),s=Math.sin(rot),extX=(w*c+d*Math.abs(s))*.5,extZ=(d*c+w*Math.abs(s))*.5;
  const b={type,x,z,w,d,h,rot,c,s,extX,extZ,label,x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,id:cover.length};
  if(type==='cube')b.rim=rimWidths[label]*U;
  (type==='bank'?banks:cover).push(b);return b;
}
// Measurements of the white-box course in local units. Origin at the
// centre of the rear passages, lateral +X right, longitudinal +Z home.
// The two clusters are offset along the long axis by slightly different
// amounts. Keep their measured centres instead of mirroring the first row.
const rows=[
  // end, row, left centre, right centre, width, depth, rotation from lateral
  [ 1,'gate', [82,260.439],    [82.129,260.617],109.207,109.485,-15],
  [ 1,'inner',[58.710,97],     [59.041,97.195],83.980,83.655,15],
  [-1,'inner',[58.742,111.045],[59.008,110.85],83.980,83.655,15],
  [-1,'gate', [82.129,276.178],[82,276],109.207,109.485,-15]
];
const HEIGHT=96*U;
export const OUTER={x:376*U,z:512*U,w:96*U,d:96*U};
function angledBox(side,[end,label,left,right,width,depth,angle]){
  const [cx,cz]=side<0?left:right;
  const theta=(angle+(label==='inner'?side*end*-.106:0))*Math.PI/180;
  const c=Math.cos(theta),s=Math.sin(theta);
  const pts=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([u,v])=>[
    side*U*(cx+.5*(width*u*c-depth*v*s)),end*U*(cz+.5*(width*u*s+depth*v*c))
  ]);
  if(side*end<0)pts.reverse();
  const xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1]);
  const lo=Math.min(...xs),hi=Math.max(...xs),a=Math.min(...zs),b=Math.max(...zs);
  const o=block('cube',(lo+hi)/2,(a+b)/2,hi-lo,b-a,HEIGHT,0,label);
  o.corners=pts;
  o.edges=pts.map(([x,z],i)=>{
    const [xx,zz]=pts[(i+1)%pts.length],dx=xx-x,dz=zz-z;
    const len=hypot(dx,dz),nx=-dz/len,nz=dx/len;
    return {x,z,dx,dz,inv:1/(len*len),nx,nz,k:nx*x+nz*z};
  });
}
for(const side of [-1,1]){
  for(const end of [-1,1])block('cube',side*OUTER.x,end*OUTER.z,OUTER.w,OUTER.d,HEIGHT,0,'outer');
  for(const row of rows)angledBox(side,row);
}
const rowAt=(end,label)=>cover.filter(b=>b.label===label&&b.z*end>0);
const first=rowAt(1,'gate');
export const FIRST_EDGE=Math.max(...first.map(b=>Math.abs(b.x)+b.extX));
export const FIRST_FACE=Math.max(...first.map(b=>b.z1));
export const MID_HOME=Math.min(...rowAt(1,'inner').map(b=>b.z0));
export const MID_AWAY=Math.max(...rowAt(-1,'inner').map(b=>b.z1));
export const GAP=Math.min(...[-1,1].map(end=>rowAt(end,'inner').reduce((g,b)=>g+Math.abs(b.x)-b.extX,0)));

// Four low, sloped retaining walls leave a full-depth bay in each corner.
// The floor projection blocks movement, the inclined face stops sight and shots.
export const ROOM={toe:16*U,slopeHeight:94*U,slopeWidth:60*U,eave:352*U,ridge:422*U};
for(const s of [-1,1]){
  const side=block('bank',s*464*U,-8*U,80*U,784*U,HEIGHT);
  const back=block('bank',0,s*600*U,464*U,80*U,HEIGHT);
  for(const b of [side,back]){
    b.axis=b===side?'x':'z';b.sign=s;b.base=(b===side?424:560)*U;
    b.rise=ROOM.slopeWidth/(ROOM.slopeHeight-ROOM.toe);
  }
}
export const hulls=[...cover,...banks];
const shell=[];
function plane(x,y,z,k){
  const scale=Math.sqrt(x*x+y*y+z*z);
  shell.push({x,y,z,k,normal:[-x/scale,-y/scale,-z/scale],type:'boundary'});
}
plane(0,-1,0,0);
for(const sign of [-1,1]){
  plane(0,0,sign,Z);
  plane(sign,0,0,X);
  plane(sign*(ROOM.ridge-ROOM.eave)/X,1,0,ROOM.ridge);
}
// Enabled starting marks, with the map's forward axis transformed to -Z.
// Actors begin on the flat floor with no artificial air time.
const mark=(x,z)=>({x:x*U,z:z*U,yaw:z>0?0:Math.PI,pitch:0});
export const starts=[[8,432],[168,432],[-104,432],[-144,432],[376,608],[-360,608]].map(([x,z])=>mark(x,z));
export const spawn=starts[0];
export const opponents=[[-408,-328],[-136,-88],[-8],[72,120],[312,392]].map((lane,i)=>
  lane.map(x=>mark(x,i===0||i===4?-608:-432)));
const outside=s=>[[s*7.36,-15.28],[s*7.17,-11.31],[s*7.9,-5.6],[s*7.7,3.3],[s*6.84,10.16],[s*5.1,12]];
const inside=s=>[[s*4.85,-10.82],[s*4.73,-1.3],[s*4.69,4.55],[s*5.02,8.98],[s*4.4,11.63]];
const routes=[outside(-1),inside(-1),[[4.87,-11],[5.46,-7],[5.8,3.1],[5.57,9.82],[5.2,11.9]],inside(1),outside(1)];
export const entries=opponents.map(([p],i)=>[p.x,p.z,...routes[i]]);
const sweep=[[0,11.8],[7.22,15.28],[11.84,15.28],[11.84,10.99],[5.48,9.8],[5.55,0],[-5.55,0],[-5.47,-9.9],[-11.84,-10.99],[-11.84,-15.28],[-7.22,-15.28]];
export const searchSpots=[...sweep,...sweep.map(([x,z])=>[x,-z])];
// World to local yaw rotation. x0/x1 and z0/z1 are bounds in the unturned frame.
// Exact point to convex polygon distance, shared by movement and spawning.
// The closest point on each segment accounts for the rounded corner swept
// by a circular player. Rays use the same planes, without the hull radius.
const contact={x:0,z:0,push:0};
export function polygonContact(x,z,r,b){
  let far=-Infinity,plane=null,best=Infinity,bx=0,bz=0;
  const edges=b.edges;
  for(let i=0;i<edges.length;i++){
    const e=edges[i];
    const u=x-e.x,v=z-e.z,sep=u*e.nx+v*e.nz;
    if(sep>=r)return null;
    if(sep>far){far=sep;plane=e}
    const f=clamp((e.dx*u+e.dz*v)*e.inv,0,1);
    const dx=u-f*e.dx,dz=v-f*e.dz,q=dx*dx+dz*dz;
    // An exterior point whose perpendicular foot is strictly within a
    // convex edge is closest to that edge. Preserve the full search at
    // vertices and at the near-zero threshold used for inside contacts.
    if(sep>1e-7&&f>1e-6&&f<.999999){
      if(q>=r*r)return null;
      const d=Math.sqrt(q);
      contact.x=dx/d;contact.z=dz/d;contact.push=r-d;
      return contact;
    }
    if(q<best){best=q;bx=dx;bz=dz}
  }
  if(far<=0||best<1e-16){
    contact.x=plane.nx;contact.z=plane.nz;contact.push=r-far;
  }else{
    if(best>=r*r)return null;
    const d=Math.sqrt(best);
    contact.x=bx/d;contact.z=bz/d;contact.push=r-d;
  }
  return contact;
}
export function circleBox(x,z,r,b){
  if(b.edges)return !!polygonContact(x,z,r,b);
  const u=(x-b.x)*b.c-(z-b.z)*b.s, v=(x-b.x)*b.s+(z-b.z)*b.c;
  const dx=Math.max(0,Math.abs(u)-b.w*.5),dz=Math.max(0,Math.abs(v)-b.d*.5);
  return dx*dx+dz*dz<r*r;
}
export function isFree(x,z,r=R){
  if(!(Math.abs(x)<=X-r&&Math.abs(z)<=Z-r))return false;
  for(const b of hulls){
    if(Math.abs(x-b.x)>b.extX+r||Math.abs(z-b.z)>b.extZ+r)continue;
    if(circleBox(x,z,r,b))return false;
  }
  return true;
}
// Slab test. Ray is a direction vector. For segment visibility maxT = 1.
export function slab(x,y,z,dx,dy,dz,b,maxT=Infinity,pad=0,span=null){
  if(b.edges){
    let enter=0,exit=maxT;
    for(const e of b.edges){
      const room=e.k+pad-e.nx*x-e.nz*z,s=e.nx*dx+e.nz*dz;
      if(Math.abs(s)<1e-10){if(room<0)return Infinity;continue}
      if(s<0)enter=Math.max(enter,room/s);else exit=Math.min(exit,room/s);
      if(enter>exit)return Infinity;
    }
    if(Math.abs(dy)<1e-10){
      if(y<0||y>b.h)return Infinity;
    }else{
      const low=-y/dy,high=(b.h-y)/dy;
      enter=Math.max(enter,Math.min(low,high));exit=Math.min(exit,Math.max(low,high));
      if(enter>exit)return Infinity;
    }
    if(span)span.exit=exit;
    return enter;
  }
  if(b.rot){
    const u=x-b.x,v=z-b.z,d=dx;
    x=b.x+b.c*u-b.s*v;z=b.z+b.s*u+b.c*v;
    dx=b.c*d-b.s*dz;dz=b.s*d+b.c*dz;
  }
  let t0=0,t1=maxT,a,c;
  if(Math.abs(dx)<1e-9){if(x<b.x0-pad||x>b.x1+pad)return Infinity}
  else {
    a=(b.x0-pad-x)/dx;c=(b.x1+pad-x)/dx;
    t0=Math.max(t0,Math.min(a,c));t1=Math.min(t1,Math.max(a,c));if(t1<t0)return Infinity;
  }
  if(Math.abs(dz)<1e-9){if(z<b.z0-pad||z>b.z1+pad)return Infinity}
  else {
    a=(b.z0-pad-z)/dz;c=(b.z1+pad-z)/dz;
    t0=Math.max(t0,Math.min(a,c));t1=Math.min(t1,Math.max(a,c));if(t1<t0)return Infinity;
  }
  if(b.axis&&!pad){
    // Clip the bounding prism by the ramp and its narrow horizontal cap.
    const v=b.sign*(b.axis==='x'?x:z)-b.base;
    const slope=b.sign*(b.axis==='x'?dx:dz);
    const sep=v-(y-ROOM.toe)*b.rise,rate=slope-dy*b.rise;
    if(Math.abs(rate)<1e-10){if(sep<0)return Infinity}
    else if(rate>0)t0=Math.max(t0,-sep/rate);else t1=Math.min(t1,-sep/rate);
    if(t0>t1)return Infinity;
  }
  if(Math.abs(dy)<1e-9){if(y<0||y>b.h)return Infinity}
  else {
    a=-y/dy;c=(b.h-y)/dy;
    t0=Math.max(t0,Math.min(a,c));t1=Math.min(t1,Math.max(a,c));if(t1<t0)return Infinity;
  }
  if(span)span.exit=t1;
  return t0;
}
// The geometry is static. Keep the broad-phase loop on a contiguous
// set of bounds. Only potential blockers need the full shape and slope.
const limits=Float64Array.from(hulls.flatMap(b=>[b.x-b.extX,b.x+b.extX,b.z-b.extZ,b.z+b.extZ]));
function clearSegment(a,ay,b,by,pad){
  // Only visit boxes touched by the segment's bounds. Expanding both local
  // axes by pad moves the corner of a rotated rectangle by at most sqrt(2)*pad.
  const margin=Math.SQRT2*pad+1e-8;
  const left=Math.min(a.x,b.x)-margin,right=Math.max(a.x,b.x)+margin;
  const near=Math.min(a.z,b.z)-margin,far=Math.max(a.z,b.z)+margin;
  const dx=b.x-a.x,dy=by-ay,dz=b.z-a.z;
  for(let i=0;i<limits.length;i+=4){
    if(limits[i]>right||limits[i+1]<left||limits[i+2]>far||limits[i+3]<near)continue;
    if(slab(a.x,ay,a.z,dx,dy,dz,hulls[i>>2],1,pad)!==Infinity)return false;
  }
  return true;
}
export function canSee(a,ay,b,by){
  return clearSegment(a,ay,b,by,0);
}
// A line between two moving eyes may cross a corner in a single tick.
// Reuse only results valid for an entire neighbourhood of both endpoints.
// At any point on the segment the displacement is a convex combination
// of the two endpoint displacements, hence smaller than the padding.
const rays=new WeakMap(),reach=.07,padding=.10;
function sightBounds(a,b){
  const dx=b.x-a.x,dz=b.z-a.z,margin=Math.SQRT2*padding+1e-8;
  const left=Math.min(a.x,b.x)-margin,right=Math.max(a.x,b.x)+margin;
  const near=Math.min(a.z,b.z)-margin,far=Math.max(a.z,b.z)+margin;
  let clear=true;
  for(let i=0;i<limits.length;i+=4){
    if(limits[i]>right||limits[i+1]<left||limits[i+2]>far||limits[i+3]<near)continue;
    const box=hulls[i>>2];
    if(slab(a.x,1,a.z,dx,0,dz,box,1,padding)===Infinity)continue;
    // Padded ramps are bounding prisms. They can prove a miss, never a hit.
    if(!box.axis&&slab(a.x,1,a.z,dx,0,dz,box,1,-padding)!==Infinity)return false;
    clear=null;
  }
  return clear;
}
export function movingSight(a,ay,b,by,key=a){
  if(!(ay>0&&by>0&&ay<HEIGHT&&by<HEIGHT))return canSee(a,ay,b,by);
  let q=rays.get(key);
  if(q){
    if(Math.abs(a.x-q.x)<reach&&Math.abs(a.z-q.z)<reach&&
       Math.abs(b.x-q.bx)<reach&&Math.abs(b.z-q.bz)<reach)return q.open;
    if(q.near>0){q.near--;return canSee(a,ay,b,by)}
  }else{
    q={x:Infinity,z:Infinity,bx:Infinity,bz:Infinity,open:false,near:0};
    rays.set(key,q);
  }
  const open=sightBounds(a,b);
  if(open===null){q.near=10;return canSee(a,ay,b,by)}
  q.x=a.x;q.z=a.z;q.bx=b.x;q.bz=b.z;q.open=open;
  return open;
}
export function pathFree(a,b,r=R+.045){
  return clearSegment(a,.3,b,.3,r);
}
export function surfaceNormal(b,x,y,z){
  if(!b||Math.abs(y-b.h)<1e-8)return [0,1,0];
  if(b.axis&&y>=ROOM.toe&&Math.abs(b.sign*(b.axis==='x'?x:z)-b.base-(y-ROOM.toe)*b.rise)<1e-7){
    const f=1/Math.hypot(1,b.rise),n=-b.sign*f;
    return b.axis==='x'?[n,b.rise*f,0]:[0,b.rise*f,n];
  }
  if(b.edges){
    let close=-Infinity,side=null;
    for(const e of b.edges){
      const h=e.nx*x+e.nz*z-e.k;
      if(h>close){close=h;side=e}
    }
    return [side.nx,0,side.nz];
  }
  const u=b.c*(x-b.x)-b.s*(z-b.z),v=b.s*(x-b.x)+b.c*(z-b.z);
  if(Math.abs(Math.abs(u)-b.w/2)<1e-8)return u>0?[b.c,0,-b.s]:[-b.c,0,b.s];
  return v>0?[b.s,0,b.c]:[-b.s,0,-b.c];
}
export function impactMaterial(b,x,y,z){
  if(!b.rim)return 'concrete';
  // The lid has a concrete top. Its side lip and vertical edges are metal.
  if(y>=b.h-1e-8)return 'concrete';
  if(y<=BAND||y>=b.h-BAND)return 'metal';
  if(b.edges){
    for(const e of b.edges){
      if((x-e.x)**2+(z-e.z)**2<=b.rim*b.rim)return 'metal';
    }
  }else if(Math.abs(x-b.x)>=b.w/2-b.rim&&Math.abs(z-b.z)>=b.d/2-b.rim)return 'metal';
  return 'concrete';
}
// When collecting bullet crossings, clip only against permanent walls here.
// Visibility, movement and melee continue to stop at the first solid face.
export function rayWorld(x,y,z,dx,dy,dz,crossings=null,openFloor=false){
  let t=Infinity,object=null;
  for(const p of shell){
    const out=p.x*dx+p.y*dy+p.z*dz;
    if(out<=0)continue;
    const h=(p.k-p.x*x-p.y*y-p.z*z)/out;
    if(h<t){t=h;object=p}
  }
  const span=crossings?{}:null;
  for(const b of (openFloor?banks:hulls)){
    if(crossings){
      const h=slab(x,y,z,dx,dy,dz,b,Infinity,0,span);
      if(h<t&&span.exit-h>1e-7)crossings.push({t:h,exit:span.exit,object:b});
      continue;
    }
    const h=slab(x,y,z,dx,dy,dz,b,t);
    if(h<t){t=h;object=b}
  }
  const px=x+dx*t, py=y+dy*t, pz=z+dz*t;
  return {t,object,x:px,y:py,z:pz,normal:object?.normal||surfaceNormal(object,px,py,pz)};
}
// Paths use a compact visibility graph. All-pairs paths are precomputed once.
const nodes=[];
for(const b of cover)for(const i of [-1,1])for(const j of [-1,1]){
  const u=i*(b.w/2+R+.17),v=j*(b.d/2+R+.17);
  const x=b.x+u*b.c+v*b.s,z=b.z+v*b.c-u*b.s;
  if(isFree(x,z,R+.1))nodes.push({x,z});
}
for(const z of [-spawn.z,0,spawn.z])nodes.push({x:0,z});
for(const s of [-1,1])for(const e of [-1,1]){
  for(const [x,z] of [[4.48,4.55],[4.55,9.55],[4.23,.97],[1.4,9.63],[1.4,.58],[11.8,15.31],[11.8,11.03],[7.14,15.31],[7.14,11.03],[6.55,13.4],[10.08,9.37]]){
    if(isFree(s*x,e*z,R+.08))nodes.push({x:s*x,z:e*z});
  }
}
const count=nodes.length;
function routeGraph(divided){
  const cost=new Float32Array(count*count).fill(Infinity), route=new Int16Array(count*count).fill(-1);
  for(let i=0;i<count;i++)for(let j=0;j<count;j++){
    if(divided&&(Math.abs(nodes[i].x)<R||Math.abs(nodes[j].x)<R||nodes[i].x*nodes[j].x<0))continue;
    if(i===j||pathFree(nodes[i],nodes[j])){cost[i*count+j]=dist(nodes[i],nodes[j]);route[i*count+j]=j}
  }
  for(let k=0;k<count;k++)for(let i=0;i<count;i++)for(let j=0;j<count;j++){
    const t=cost[i*count+k]+cost[k*count+j];
    if(t<cost[i*count+j]-.0001){cost[i*count+j]=t;route[i*count+j]=route[i*count+k]}
  }
  return {cost,route};
}
const whole=routeGraph(false),divided=routeGraph(true);
// Synchronous search. Only the returned path escapes this call.
// Compute each endpoint distance once, preserving route and tie order.
const startsAt=new Int16Array(count),endsAt=new Int16Array(count),toEnd=new Float64Array(count);
export function findPath(a,b){
  const {cost,route}=a.half?divided:whole;
  if(pathFree(a,b,R-.008))return [b];
  let ns=0,ne=0;
  for(let i=0;i<count;i++){
    if(a.half&&a.half*nodes[i].x<R)continue;
    if(pathFree(a,nodes[i],R-.01))startsAt[ns++]=i;
    if(pathFree(b,nodes[i],R-.01)){endsAt[ne++]=i;toEnd[i]=dist(b,nodes[i])}
  }
  let min=Infinity,x=-1,y=-1;
  for(let u=0;u<ns;u++){
    const i=startsAt[u],entry=dist(a,nodes[i]),row=i*count;
    for(let v=0;v<ne;v++){
      const j=endsAt[v],t=entry+cost[row+j]+toEnd[j];
      if(t<min){min=t;x=i;y=j}
    }
  }
  if(x===-1){
    let near=null;
    for(const n of nodes)if((!a.half||a.half*n.x>=R)&&pathFree(a,n,R*.77)){
      const d=dist(a,n)+dist(n,b);if(d<min){min=d;near=n}
    }
    return near?[near,b]:[b];
  }
  const p=[nodes[x]];
  while(x!==y&&p.length<count){x=route[x*count+y];p.push(nodes[x])}
  p.push(b);
  return p;
}

