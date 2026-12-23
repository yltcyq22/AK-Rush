// World units are metres. North points towards -Z.
export const LENGTH=1.25;
export const X=12.55, Z=16.7*LENGTH, R=.373, U=.0254, EYE=64*U, MAX=215, LIMIT=MAX*.34;
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const lerp=(a,b,t)=>a+(b-a)*t;
export const hypot=(x,z)=>Math.sqrt(x*x+z*z);
export const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z);
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const angle=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
export function randomStream(seed=1){
  let s=seed>>>0;
  return ()=>{s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296};
}
export const cover=[];
function block(type,x,z,w,d,h,rot=0,label=''){
  const c=Math.cos(rot),s=Math.sin(rot),extX=(w*c+d*Math.abs(s))*.5,extZ=(d*c+w*Math.abs(s))*.5;
  const b={type,x,z,w,d,h,rot,c,s,extX,extZ,label,x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,id:cover.length};
  cover.push(b); return b;
}
// White-box training layout. Each cluster has two sizes of rectangular
// cover, flared towards opposite ends. The long axis retains the extended
// run-up. A narrow line of sight along X=0 passes all four rows.
export const GAP=.34,GROUP=6.04;
export const OUTER={x:9.48,z:15.72,w:3.20,d:3.78};
const HEIGHT=2.46;
function angledBox(side,end,front){
  const gate=front>0;
  const yaw=(gate?14:13)*Math.PI/180,c=Math.cos(yaw),s=Math.sin(yaw);
  const width=gate?3.05:2.62,depth=gate?3.62:3.22;
  const pts=[[0,0],[0,depth],[width,depth],[width,0]].map(([u,v])=>[
    side*(GAP/2+c*u+s*v),end*(GROUP+front*(.24+(width-u)*s+v*c))
  ]);
  if(side*end*front<0)pts.reverse();
  const xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1]);
  const lo=Math.min(...xs),hi=Math.max(...xs),a=Math.min(...zs),b=Math.max(...zs);
  const o=block('cube',(lo+hi)/2,(a+b)/2,hi-lo,b-a,HEIGHT,0,front>0?'gate':'inner');
  o.corners=pts;
  o.edges=pts.map(([x,z],i)=>{
    const [xx,zz]=pts[(i+1)%pts.length],dx=xx-x,dz=zz-z;
    const len=hypot(dx,dz),nx=-dz/len,nz=dx/len;
    return {x,z,dx,dz,inv:1/(len*len),nx,nz,k:nx*x+nz*z};
  });
}
for(const side of [-1,1]){
  for(const end of [-1,1])block('cube',side*OUTER.x,end*OUTER.z,OUTER.w,OUTER.d,HEIGHT,0,'outer');
  for(const end of [-1,1])for(const front of [-1,1])angledBox(side,end,front);
}
const nearGate=cover.find(b=>b.label==='gate'&&b.z>0&&b.x>0);
export const FIRST_EDGE=nearGate.x1,FIRST_FACE=nearGate.z1;
export const MID_EDGE=cover.find(b=>b.label==='inner'&&b.z>0).z0;
export const hulls=cover;
export const ROOM={slopeWidth:1.19,slopeHeight:2.36,eave:7.68,ridge:9.36};
// Half spaces for the floor, end walls, sloped kick walls, upper walls and roof.
// A ray starts within the convex hall. Only its first exit can be a hit.
const shell=[];
function plane(x,y,z,k){
  const scale=Math.sqrt(x*x+y*y+z*z);
  shell.push({x,y,z,k,normal:[-x/scale,-y/scale,-z/scale],type:'boundary'});
}
plane(0,-1,0,0);
for(const sign of [-1,1]){
  plane(0,0,sign,Z);
  plane(sign,-ROOM.slopeWidth/ROOM.slopeHeight,0,X);
  plane(sign,0,0,X+ROOM.slopeWidth);
  plane(sign*(ROOM.ridge-ROOM.eave)/(X+ROOM.slopeWidth),1,0,ROOM.ridge);
}
export const spawn={x:0,z:14.95*LENGTH,yaw:0,pitch:0};
// Keep the guards in the rear passage, and delay the second pair behind
// the broad box so that stepping into a lane does not expose two at once.
const outside=s=>[s*OUTER.x,-18.95,[s*7.09,-17.65],[s*7.29,-12.7],[s*8.14,-5.6],[s*7.88,3.3],[s*6.91,13],[s*5.64,17.68]];
const inside=s=>[s*2.62,-11.23,[s*4.85,-10.9],[s*4.96,-1.5],[s*4.94,5.7],[s*5.02,13.54],[s*4.4,17.39]];
export const entries=[outside(-1),inside(-1),[1.83,-spawn.z,[0,-spawn.z],[4.85,-16.7],[5.46,-7],[5.8,3.1],[5.7,12.2],[5.2,16.8]],inside(1),outside(1)];
// Sweep behind both end covers first. Cross the centre to check the
// blind side of each cluster before walking to the far end.
const sweep=[[0,18.8],[11.78,18.8],[11.78,12.74],[5.75,10.6],[5.65,0],[-5.65,0],[-5.75,-10.6],[-11.78,-12.74],[-11.78,-18.8]];
export const searchSpots=[...sweep,...sweep.map(([x,z])=>[x,-z])];
// World to local yaw rotation. x0/x1 and z0/z1 are bounds in the unturned frame.
// Exact point to convex polygon distance, shared by movement and spawning.
// The closest point on each segment accounts for the rounded corner swept
// by a circular player. Rays use the same planes, without the hull radius.
const contact={x:0,z:0,push:0};
export function polygonContact(x,z,r,b){
  let far=-Infinity,plane=null,best=Infinity,bx=0,bz=0;
  for(const e of b.edges){
    const u=x-e.x,v=z-e.z,sep=u*e.nx+v*e.nz;
    if(sep>=r)return null;
    if(sep>far){far=sep;plane=e}
    const f=clamp((e.dx*u+e.dz*v)*e.inv,0,1);
    const dx=u-f*e.dx,dz=v-f*e.dz,q=dx*dx+dz*dz;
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
  return Math.abs(x)<=X-r&&Math.abs(z)<=Z-r&&!cover.some(b=>circleBox(x,z,r,b));
}
// Slab test. Ray is a direction vector. For segment visibility maxT = 1.
export function slab(x,y,z,dx,dy,dz,b,maxT=Infinity,pad=0){
  if(b.edges){
    let enter=0,exit=maxT;
    for(const e of b.edges){
      const room=e.k+pad-e.nx*x-e.nz*z,s=e.nx*dx+e.nz*dz;
      if(Math.abs(s)<1e-10){if(room<0)return Infinity;continue}
      if(s<0)enter=Math.max(enter,room/s);else exit=Math.min(exit,room/s);
      if(enter>exit)return Infinity;
    }
    if(Math.abs(dy)<1e-10)return y>=0&&y<=b.h?enter:Infinity;
    const low=-y/dy,high=(b.h-y)/dy;
    enter=Math.max(enter,Math.min(low,high));exit=Math.min(exit,Math.max(low,high));
    return enter<=exit?enter:Infinity;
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
  if(Math.abs(dy)<1e-9){if(y<0||y>b.h)return Infinity}
  else {
    a=-y/dy;c=(b.h-y)/dy;
    t0=Math.max(t0,Math.min(a,c));t1=Math.min(t1,Math.max(a,c));if(t1<t0)return Infinity;
  }
  return t0;
}
export function canSee(a,ay,b,by){
  for(const box of cover)if(slab(a.x,ay,a.z,b.x-a.x,by-ay,b.z-a.z,box,1)!==Infinity)return false;
  return true;
}
export function pathFree(a,b,r=R+.045){
  for(const box of cover)if(slab(a.x,.3,a.z,b.x-a.x,0,b.z-a.z,box,1,r)!==Infinity)return false;
  return true;
}
export function surfaceNormal(b,x,y,z){
  if(!b||Math.abs(y-b.h)<1e-8)return [0,1,0];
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
export function rayWorld(x,y,z,dx,dy,dz){
  let t=Infinity,object=null;
  for(const p of shell){
    const out=p.x*dx+p.y*dy+p.z*dz;
    if(out<=0)continue;
    const h=(p.k-p.x*x-p.y*y-p.z*z)/out;
    if(h<t){t=h;object=p}
  }
  for(const b of cover){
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
for(const z of [-spawn.z,-FIRST_FACE-.7,0,FIRST_FACE+.7,spawn.z])nodes.push({x:0,z});
for(const s of [-1,1])for(const e of [-1,1]){
  for(const [x,z] of [[4.72,GROUP],[4.72,FIRST_FACE+.64],[4.41,1.28],[1.4,FIRST_FACE+.75],[1.4,.97],[11.81,18.6],[11.81,12.9],[7.1,18.6],[7.1,12.9]]){
    if(isFree(s*x,e*z,R+.08))nodes.push({x:s*x,z:e*z});
  }
}
const count=nodes.length, cost=new Float32Array(count*count).fill(Infinity), route=new Int16Array(count*count).fill(-1);
for(let i=0;i<count;i++)for(let j=0;j<count;j++){
  if(i===j||pathFree(nodes[i],nodes[j])){cost[i*count+j]=dist(nodes[i],nodes[j]);route[i*count+j]=j}
}
for(let k=0;k<count;k++)for(let i=0;i<count;i++)for(let j=0;j<count;j++){
  const t=cost[i*count+k]+cost[k*count+j];
  if(t<cost[i*count+j]-.0001){cost[i*count+j]=t;route[i*count+j]=route[i*count+k]}
}
export function findPath(a,b){
  if(pathFree(a,b,R-.008))return [b];
  const starts=[],ends=[];
  for(let i=0;i<count;i++){
    if(pathFree(a,nodes[i],R-.01))starts.push(i);
    if(pathFree(b,nodes[i],R-.01))ends.push(i);
  }
  let min=Infinity,x=-1,y=-1;
  for(const i of starts)for(const j of ends){
    const t=dist(a,nodes[i])+cost[i*count+j]+dist(b,nodes[j]);if(t<min){min=t;x=i;y=j}
  }
  if(x===-1){
    let near=null;
    for(const n of nodes)if(pathFree(a,n,R*.77)){
      const d=dist(a,n)+dist(n,b);if(d<min){min=d;near=n}
    }
    return near?[near,b]:[b];
  }
  const p=[nodes[x]];
  while(x!==y&&p.length<count){x=route[x*count+y];p.push(nodes[x])}
  p.push(b);
  return p;
}

