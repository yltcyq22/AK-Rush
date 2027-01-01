// Flat-shaded geometry shared by the WebGL2 and Metal renderers.
// Vertex layout is packed XYZ, RGB, transform index. No UVs, material maps or lights.
import {mat4,vec3,quat} from 'gl-matrix';
import {X,Z,R,U,ROOM,banks,cover,clamp,lerp,BAND,isFree} from './arena.js';
import {Trails,TRAILS,streakMesh} from './trails.js';
import {ballFloor} from './balls.js';
import {panels,MAX_TARGETS} from './placement.js';
import {STEP,speedLimit,rangeX,rangeZ,eye,pose,poseBuffer,person,RELOAD,guns,zoomScale,KNIFE_DRAW,SLASH} from './physics.js';
import {horizontalScale,frameScale} from './view.js';
const TAU=Math.PI*2;
const STRIDE=20,VM=121,IMPACT=138,SPARK=194;
const fragments=[[-3.1,1.4],[-1.46,3.4],[-.55,2.3],[1.25,3.75],[3.35,1.95],[2.15,.46],[2.88,-1.19],[-2.4,-.82]];
const TRACE=SPARK+2*fragments.length;
export const SLOTS=TRACE+TRAILS, FOV=2*Math.atan(.75), HORIZON=[.686,.816,.909,1];
// Tagged cloth stores a negative green channel. Slot 20 is the unused last
// transform of the first rig. Its first two lanes specify the player's
// half-open slot range, including after a replay camera change.
const KIT=0x1000000;
const shade=(col,s)=>[Math.min(1,((col>>16)&255)*s/255),(col&KIT?-1:1)*Math.min(1,((col>>8)&255)*s/255),Math.min(1,(col&255)*s/255)];
const VISOR=0x151e29,JERSEY=KIT|0xf53c34,ARMOR=KIT|0xa6282b,AK=0x222b37,AKHI=0x394756,WOOD=0xb35a2d;
// The two renderers consume the same packed [count, start, length, ...] list.
const BALL_MASK=128,FLOOR_MASK=BALL_MASK+5;
export const RANGE_MASK=FLOOR_MASK+5;
function span(calls,from,to){
  if(to<=from)return;
  const i=1+2*calls[0]++;
  calls[i]=from;calls[i+1]=to-from;
}
// Ordinary bots use slots 0..17 of each 20-matrix rig. Standing
// targets 7..10 fit into the spare slots with one body and one head
// transform each. Slot 20 remains reserved for the player's team color.
const extraRoot=i=>19+STRIDE*i,extraHead=i=>40+STRIDE*i;
const panelSlot=delta=>delta>0?120:119;
// The two render paths use the same stationary pose. Derive its local
// transforms from the live rig once, without baking a player's camera.
let standing;
function standingRig(){
  if(!standing){
    const rig=new FlatScene(),target=person(1,'',0,0,0);
    rig.actor(target,0);
    standing={m:rig.m.slice(0,18),body:rig.data.subarray(3*16,18*16),head:pose(target).head};
  }
  return standing;
}
function addRange(base,coverStart,bodyStart,effectStart,bodyStep,effectStep){
  const v=[];
  function grid(cols,rows,point){
    const at=(i,j)=>point(i/cols,j/rows);
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
      const a=at(i,j),b=at(i+1,j),c=at(i+1,j+1),d=at(i,j+1);
      v.push(...a,...b,...c,...a,...c,...d);
    }
  }
  const meshStart=base.length/7,offset=()=>meshStart+v.length/7;
  // A clip-space backdrop and an unobstructed plane. Both precede the
  // shared spheres, so a moving drill needs only one indexed draw.
  grid(1,1,(u,t)=>[2*u-1,2*t-1,.99998,.95-.35*t,.97-.29*t,1-.23*t,0]);
  grid(1,1,(u,t)=>[(2*u-1)*64,0,(2*t-1)*64,.32,.37,.435,6]);
  const {halfWidth:w,halfDepth:d}=ballFloor;
  const mark=(x,z,width,depth,color)=>grid(1,1,(u,t)=>
    [x+(u-.5)*width,.005,z+(t-.5)*depth,...color,6]);
  const edge=[.21,.64,1],tick=[.49,.56,.635];
  for(const side of [-1,1]){
    mark(0,side*d,2*w,.065,edge);
    mark(side*w,0,.065,2*d,edge);
  }
  // Sparse ground references make strafing visible without a wall or grid.
  for(let z=-d+2;z<d;z+=2)for(let x=-10;x<=10;x+=2)
    mark(x,z,.065,.065,tick);
  const ballsStart=offset();
  for(let slot=1;slot<=5;slot++){
    grid(36,24,(u,t)=>{
      const az=u*TAU,el=(t-.5)*Math.PI;
      const x=Math.sin(az)*Math.cos(el),y=Math.sin(el),z=Math.cos(az)*Math.cos(el);
      const l=Math.max(0,-.45*x+.75*y+.48*z);
      const highlight=Math.pow(Math.max(0,-.27*x+.45*y+.85*z),33);
      const rim=(1-Math.abs(z))**4;
      return [x,y,z,.015+.093*l+.34*highlight+.06*rim,
        .27+.32*l+.23*highlight+.14*rim,Math.min(1,.76+.28*l+.18*rim),slot];
    });
    const floor=new Uint32Array(32),room=new Uint32Array(32);
    span(floor,meshStart,offset());
    span(room,0,coverStart);
    span(room,ballsStart,offset());
    base.batches[FLOOR_MASK+slot-1]=floor;
    base.batches[BALL_MASK+slot-1]=room;
  }
  // Firing line and metre arcs use the world transform, and exist only
  // in the open gallery. No per-frame geometry allocation.
  const rail=offset();
  const blue=[.19,.62,1],paint=[.54,.59,.65];
  for(const z of [10.8,13.6])grid(1,1,(u,t)=>[-2.54+5.08*u,.006,z+.08*t-.04,...blue,0]);
  for(const x of [-2.5,2.5])grid(1,1,(u,t)=>[x+.08*u-.04,.006,10.8+2.8*t,...blue,0]);
  const arcs=offset();
  for(const r of [10,15,20,25]){
    const max=Math.asin(Math.min(.83,10.45/r));
    grid(32,1,(u,t)=>{
      const a=(2*u-1)*max,radius=r+t*.056;
      return [Math.sin(a)*radius,.005,12.2-Math.cos(a)*radius,...paint,0];
    });
    for(let j=-8;j<=8;j++){
      const a=j*max/8;
      grid(1,1,(u,t)=>[Math.sin(a)*(r-t*(j%4?.22:.43))+.055*(u-.5),.005,12.2-Math.cos(a)*(r-t*(j%4?.22:.43)),...paint,0]);
    }
  }
  for(let n=BALL_MASK;n<FLOOR_MASK;n++)span(base.batches[n],arcs,offset());
  // Project the front face of each switch onto the very plane used
  // for bullets. The rear supports terminate inside the sloped wall.
  for(const {x,y,z,size,delta} of panels){
    const slot=panelSlot(delta),h=size/2;
    const face=(a,b,w,l,off,color,s=slot)=>grid(1,1,(u,t)=>[x+a+(u-.5)*w,y+b+(t-.5)*l,z+off,...color,s]);
    const trim=[.095,.15,.23],white=[.97,.99,1],bright=[.21,.64,1];
    for(const sign of [-1,1]){
      grid(1,1,(u,t)=>[x+h*sign,y+size*(t-.5),z+1.05*u,...trim,0]);
      grid(1,1,(u,t)=>[x+size*(u-.5),y+h*sign,z+1.05*t,...(sign>0?[.32,.41,.54]:trim),0]);
    }
    face(0,0,size,size,0,trim);
    face(0,0,size-.035,size-.035,-.004,delta>0?bright:[.43,.53,.64]);
    face(0,0,size-.063,size-.063,-.008,delta>0?[.025,.42,.95]:[.11,.19,.29]);
    face(0,.377,size-.066,.022,-.01,delta>0?[.33,.72,1]:[.29,.37,.47]);
    face(0,0,.43,.084,-.012,white);
    if(delta>0)face(0,0,.084,.43,-.013,white);
    for(const s of [-1,1])for(const t of [-1,1])face(.327*s,.327*t,.026,.026,-.013,trim);
  }
  // A segmented blue meter above the two tiles is readable with HUD off.
  // The fill uses spare matrix 99. Its left edge stays fixed as it grows.
  const bar=(x,w,z,col,slot=0)=>grid(1,1,(u,t)=>[x-w*u,2.16+.115*t,z,...col,slot]);
  bar(1.04,2.08,14.625,[.075,.12,.19]);
  bar(0,1,14.619,[.14,.61,1],99);
  for(let i=0;i<=10;i++)bar(1.04-.206*i,.02,14.607,[.075,.12,.19]);
  const panelEnd=offset();
  // Bake only the stationary part of the existing rig. Its articulated
  // neutral pose is the exact one used by hitBody. Heads retain hit flinch.
  const rig=standingRig();
  const copy=(start,len,i)=>{
    const pos=vec3.create();
    for(let j=start*7;j<(start+len)*7;j+=7){
      const part=base[j+6];
      if(part===18)continue; // Stationary targets never fire.
      vec3.set(pos,base[j],base[j+1],base[j+2]);
      if(part!==2)vec3.transformMat4(pos,pos,rig.m[part]);
      v.push(...pos,base[j+3],base[j+4],base[j+5],part===2?extraHead(i):extraRoot(i));
    }
  };
  const bodies=[panelEnd],shadows=[];
  for(let i=0;i<MAX_TARGETS-6;i++){
    copy(bodyStart,bodyStep,i);bodies.push(offset());
  }
  shadows.push(offset());
  for(let i=0;i<MAX_TARGETS-6;i++){
    copy(base.leanCount+effectStart,effectStep,i);shadows.push(offset());
  }
  // Preserve every character/weapon draw span, subtract only cover and
  // its footprint. Ball masks 128..132 keep their old meaning.
  for(let mask=0;mask<128;mask++){
    const src=base.batches[mask],dst=new Uint32Array(32);
    for(let i=0;i<src[0];i++){
      const a=src[1+2*i],b=a+src[2+2*i];
      span(dst,a,Math.min(b,coverStart));
      span(dst,Math.max(a,bodyStart),Math.min(b,base.leanCount));
      span(dst,Math.max(a,base.leanCount+effectStart),b);
    }
    for(let n=0;n<bodies.length;n++){
      const calls=dst.slice();
      span(calls,rail,bodies[n]);
      if(!(mask&64))span(calls,shadows[0],shadows[n]);
      base.batches[RANGE_MASK+mask+n*128]=calls;
    }
  }
  const out=new Float32Array(base.length+v.length);
  out.set(base);out.set(v,base.length);out.batches=base.batches;out.leanCount=base.leanCount;
  return out;
}
export function vertices(range=false){
  // A single draw can skip the whole effects tail, including the footprints
  // under static cover. Build the two ranges only when creating the mesh.
  const data=[],effects=[];
  let slot=0,footprint=false;
  function tri(a,b,c,rgb){
    const actor=slot>0&&slot<VM?(slot-1)%STRIDE:-1;
    const optional=footprint||actor===0||actor===17||slot===VM+4||slot>=IMPACT;
    (optional?effects:data).push(...a,...rgb,slot,...b,...rgb,slot,...c,...rgb,slot);
  }
  function quad(a,b,c,d,col,k=1){
    const rgb=shade(col,k);tri(a,b,c,rgb);tri(a,c,d,rgb);
  }
  function box(x,y,z,w,h,d,col,angle=0){
    const ca=Math.cos(angle),sa=Math.sin(angle);
    const p=(i,j,k)=>[x+i*w*.5,y+(j*h*ca-k*d*sa)*.5,z+(k*d*ca+j*h*sa)*.5];
    const a=p(-1,-1,-1),b=p(1,-1,-1),c=p(1,1,-1),e=p(-1,1,-1),f=p(-1,-1,1),g=p(1,-1,1),m=p(1,1,1),n=p(-1,1,1);
    quad(a,e,c,b,col,.91);quad(f,g,m,n,col,1);
    quad(a,f,n,e,col,.81);quad(b,c,m,g,col,.71);
    quad(n,m,c,e,col,1.129);quad(f,a,b,g,col,.56);
  }
  // Elliptical rings, along the local Y axis. Limbs use a unit length.
  function shape(x,y,z,col,rings,n=8,alongZ=false){
    let prev=null;
    for(let ix=0;ix<rings.length;ix++){
      const [h,rx,rz=rx]=rings[ix],points=[];
      for(let j=0;j<n;j++){
        const a=(j+.5)*TAU/n,u=Math.cos(a)*rx,w=Math.sin(a)*rz;
        points.push(alongZ?[x+u,y+w,z-h]:[x+u,y+h,z+w]);
      }
      if(prev){
        const slope=clamp((rings[ix-1][1]-rx)*3,-.16,.2);
        for(let j=0;j<n;j++){
          const k=(j+1)%n,lit=.873+.12*Math.cos((j+1)*TAU/n+.72)+slope;
          quad(prev[j],points[j],points[k],prev[k],col,lit);
        }
      }
      if(!prev||ix===rings.length-1){
        const rgb=shade(col,prev?1.1:.7);
        for(let j=1;j<n-1;j++)tri(points[0],points[j],points[j+1],rgb);
      }
      prev=points;
    }
  }
  function disk(x,y,z,rx,rz,col,count=10,vertical=false){
    const at=j=>{
      const u=Math.sin(j*TAU/count)*rx,w=Math.cos(j*TAU/count)*rz;
      return vertical?[x+u,y+w,z]:[x+u,y,z+w];
    };
    const rgb=shade(col,1);
    for(let i=0;i<count;i++)tri([x,y,z],at(i),at(i+1),rgb);
  }
  function rifle(detail=false){
    box(0,.001,-.038,.05,.069,.27,AK);
    shape(0,.029,0,AKHI,[[-.092,.022,.021],[.137,.022,.021]],8,true);
    box(0,.024,-.158,.044,.045,.079,AK);
    box(0,.05,-.132,.032,.015,.09,VISOR);
    for(const s of [-1,1])box(s*.011,.061,-.095,.009,.011,.01,AKHI);
    shape(0,-.005,0,WOOD,[[.17,.024,.031],[.201,.028,.034],[.325,.024,.024]],8,true);
    shape(0,.029,0,0xc06a37,[[.195,.022,.019],[.31,.021,.017]],8,true);
    box(0,.011,-.422,.023,.023,.284,AK);
    box(0,.033,-.347,.024,.025,.078,AKHI);
    box(0,.024,-.394,.022,.019,.053,AK,-.745);
    box(0,.01,-.545,.031,.029,.042,AK);
    box(0,.031,-.494,.018,.058,.019,AK);
    box(0,.057,-.494,.029,.008,.014,AK);
    for(const s of [-1,1])box(.012*s,.065,-.495,.004,.015,.009,VISOR);
    box(0,.065,-.495,.003,.013,.005,VISOR);
    box(0,-.079,.029,.041,.127,.046,0x713e2a,-.31);
    box(0,-.033,.213,.044,.087,.238,WOOD,-.16);
    box(0,-.053,.343,.046,.111,.039,0x472d28);
    if(detail){
      box(0,-.005,-.337,.048,.051,.011,AK);
      box(0,.029,-.316,.042,.038,.011,AK);
      box(-.024,.005,-.009,.008,.019,.137,AKHI);
      box(.033,.016,-.073,.023,.012,.018,AKHI);
      box(0,-.007,-.41,.006,.006,.175,VISOR);
      for(const z of [-.194,-.312])box(0,.03,z,.044,.035,.01,AK);
      for(let i=0;i<4;i++)box(0,.013,-.215-i*.026,.047,.005,.016,0x3c221c);
      for(let i=0;i<3;i++)box(-.022,.025,-.054+i*.063,.004,.009,.008,0x53606d);
    }
  }
  function mag(){
    box(0,-.076,-.088,.041,.106,.073,AK,-.176);
    box(0,-.152,-.115,.041,.095,.079,AK,-.49);
    box(0,-.21,-.168,.041,.079,.079,AK,-.901);
  }
  // The collision and render data are sourced from the same boxes.
  const floor=0x56585c,warm=0xa37b61,steel=0x444955,frame=0x747674;
  const {eave,ridge,toe,slopeHeight}=ROOM;
  quad([-X,0,-Z],[-X,0,Z],[X,0,Z],[X,0,-Z],floor);
  // Each sloping panel ends before the corner bay. Cap its exposed ends
  // and draw the inclined faces using the same profile as bullet traces.
  for(const b of banks){
    const lateral=b.axis==='x',left=lateral?b.z0:b.x0,right=lateral?b.z1:b.x1;
    const depth=lateral?X:Z;
    const wall=(a,y,off=0)=>{
      const d=b.sign*(b.base+Math.max(0,y-toe)*b.rise+off);
      return lateral?[d,y,a]:[a,y,d];
    };
    const top=(a,y)=>lateral?[b.sign*depth,y,a]:[a,y,b.sign*depth];
    for(const [lo,hi,color] of [[0,toe,0xb1b1ae],[toe,slopeHeight,0xd9d6ce],[slopeHeight,b.h,0x949694]]){
      const strip=(l,r,c,off=0)=>quad(wall(l,lo,off),wall(r,lo,off),wall(r,hi,off),wall(l,hi,off),c,b.sign>0?.91:1);
      strip(left,right,color);
      for(const end of [left,right])quad(wall(end,lo),wall(end,hi),top(end,hi),top(end,lo),0xadafac);
      if(lo===toe)for(let j=1;j<(lateral?6:4);j++){
        const a=lerp(left,right,j/(lateral?6:4));
        strip(a-.021,a+.021,0xb0afaa,-.003);
      }
    }
    quad(wall(left,b.h),wall(right,b.h),top(right,b.h),top(left,b.h),0x9ea09f);
  }
  for(const s of [-1,1]){
    for(let z=-Z+.45;z<Z-.7;z+=1.19){
      const x=s*6.68;
      quad([x-.105,.001,z],[x+.105,.001,z],[x+.105,.001,z+.78],[x-.105,.001,z+.78],0xb0b1af);
    }
    const x2=s*X;
    quad([x2,0,-Z],[x2,0,Z],[x2,2.6,Z],[x2,2.6,-Z],0xc6c5bf);
    box(x2,2.53,0,.28,.36,Z*2,0x878685);
    if(s>0){
      for(const y of [3.04,3.46])box(x2-.18,y,0,.05,.055,Z*2,0xdeddd0);
      for(let j=-6;j<=6;j++)box(x2-.18,3.06,2.48*j,.06,.86,.06,0xe5e3d8);
    }
    quad([x2,2.6,-Z],[x2,2.6,Z],[x2,eave,Z],[x2,eave,-Z],warm,s<0?1:.85);
    box(0,1.31,s*(Z+.11),2*X,2.62,.22,0xcccac4);
    box(0,2.59,s*Z,2*X,.23,.17,0x747476);
    box(0,(eave+2.6)/2,s*(Z+.11),2*X,eave-2.6,.22,warm);
    tri([-X,eave-.03,s*Z],[X,eave-.03,s*Z],[0,ridge,s*Z],shade(warm,.76));
    function windowPane(v,alongSide){
      const rect=(a,y,w,h,d,col)=>alongSide?
        box(x2-s*d,y,a,.035,h,w,col):box(a,y,s*(Z-d),w,h,.035,col);
      rect(v,5.16,2.01,3.94,.028,steel);
      rect(v,5.16,1.79,3.74,.062,0x94a5b8);
      rect(v,5.16,.056,3.76,.096,steel);
      for(const j of [-1,0,1])rect(v,5.16+j*.936,1.8,.046,.095,steel);
    }
    for(let k=-3;k<=3;k++)windowPane(k*4.69,true);
    for(let k=-2;k<=2;k++)windowPane(k*4.6,false);
    quad([0,ridge,-Z],[x2,eave,-Z],[x2,eave,Z],[0,ridge,Z],s<0?0x979698:0x898889);
    const roof=(v,z)=>[s*v,ridge-.016-(ridge-eave)*v/X,z];
    for(const z of [-13.8,-8.24,-2.72,2.72,8.24,13.8]){
      quad(roof(4.72,z-1.34),roof(6.27,z-1.34),roof(6.27,z+1.34),roof(4.72,z+1.34),0xc0ced7);
    }
    box(x2-s*.06,eave,0,.22,.23,2*Z,steel);
  }
  function girder(a,b,z,r=.065){

    const P=(p,h,f)=>[p[0],p[1]+r*h,z+.056*f];
    for(const s of [-1,1]){
      quad(P(a,1,s),P(b,1,s),P(b,-1,s),P(a,-1,s),steel);
      quad(P(a,s,1),P(b,s,1),P(b,s,-1),P(a,s,-1),steel,.79);
    }
  }
  for(let i=-2;i<=2;i++){
    const z=i*5.56;
    box(0,eave-.14,z,2*X,.16,.16,steel);
    for(const s of [-1,1]){
      girder([s*X,eave-.055],[0,ridge-.052],z,.114);
      girder([s*7.55,eave-.08],[s*3.7,ridge-.58],z,.049);
      girder([s*3.7,ridge-.58],[0,eave-.08],z,.049);
      box(s*6.1,eave-.45,z,3.18,.125,.63,steel);
      box(s*6.1,eave-.542,z,3.02,.063,.542,0xfffcef);
    }
  }
  const coverStart=data.length/7;
  for(const b of cover){
    const {x,z,w,h,d}=b,start=data.length;
    if(b.edges){
      for(const e of b.edges){
        const pt=(u,y,scale=1)=>[x+(e.x+e.dx*u-x)*scale,y,z+(e.z+e.dz*u-z)*scale];
        const strip=(a,c,y0,y1,col,k)=>quad(pt(a,y0),pt(c,y0),pt(c,y1),pt(a,y1),col,k);
        const k=.86+.126*e.nz-.093*e.nx;
        const rim=b.rim*Math.sqrt(e.inv);
        strip(0,1,0,BAND,frame,1);
        strip(0,1,h-BAND,h,frame,1);
        for(const u of [0,1-rim])strip(u,u+rim,BAND,h-BAND,frame,.95);
        strip(rim,1-rim,BAND,h*.5-.01,0xe2e1dc,k);
        strip(rim,1-rim,h*.5-.01,h*.5+.01,0xc7c7c2,k);
        strip(rim,1-rim,h*.5+.01,h-BAND,0xe2e1dc,k);
        tri([x,h,z],pt(0,h),pt(1,h),shade(0xf1efe9,1));
        footprint=true;
        tri([x,.003,z],pt(0,.003,1.057),pt(1,.003,1.057),shade(0x434651,1));
        footprint=false;
      }
      continue;
    }
    box(x,h*.5,z,w,h,d,0xe2e1dc);
    for(const j of [-1,1]){
      box(x,h/2+j*((h-BAND)/2),z,w+.004,BAND,d+.004,frame);
      for(const k of [-1,1])box(x+j*(w-b.rim)/2,h/2,z+k*(d-b.rim)/2,b.rim+.003,h,b.rim+.003,frame);
    }
    // Single central mould line and footprint are geometry, never textures.
    box(x,h*.5,z,w+.003,.02,d+.003,0xc7c7c2);
    footprint=true;
    quad([x-w/2-.094,.003,z-d/2-.085],[x+w/2+.064,.003,z-d/2-.085],[x+w/2+.064,.003,z+d/2+.05],[x-w/2-.094,.003,z+d/2+.05],0x434651);
    footprint=false;
    if(b.rot)for(let i=start;i<data.length;i+=7){
      const u=data[i]-x,v=data[i+2]-z;
      data[i]=x+b.c*u+b.s*v;data[i+2]=z+b.c*v-b.s*u;
    }
  }
  const bodyStart=data.length/7,effectStart=effects.length/7;
  for(let id=0;id<6;id++){
    const base=1+id*STRIDE;
    slot=base;disk(0,.008,0,.334,.289,0x404350);
    slot=base+1;
    shape(0,0,0,0x262e3a,[[-.148,.079,.081],[-.08,.119,.122],[.091,.133,.143],[.15,.094,.088]],8);
    shape(0,0,0,JERSEY,[[.039,.157,.163],[.113,.149,.153],[.179,.096,.101]],8);
    box(0,.012,-.126,.228,.056,.063,0x17202a);
    box(0,.016,-.159,.176,.022,.006,0xffac3e);
    slot=base+2;
    shape(0,0,0,JERSEY,[[-.317,.17,.147],[-.214,.198,.154],[.106,.231,.168],[.191,.148,.134]]);
    box(0,-.023,-.029,.368,.35,.289,ARMOR);
    box(0,.097,-.179,.25,.056,.024,JERSEY);
    box(0,.012,.128,.303,.315,.095,KIT|0x98262a);
    slot=base+3;
    shape(0,0,0,KIT|0x922529,[[-.128,.184,.132],[.053,.216,.164],[.105,.18,.141]]);
    box(0,.075,0,.405,.06,.281,VISOR);
    for(let s=0;s<2;s++){
      slot=base+4+s*6;
      shape(0,0,0,JERSEY,[[-.2,.073],[.121,.109],[.97,.078]],6);
      slot++;shape(0,0,0,ARMOR,[[-.19,.081],[.17,.089],[1,.061]],6);
      box(0,.941,0,.114,.234,.12,0x19202a);
      slot++;shape(0,0,0,KIT|0xbc2e30,[[-.03,.116],[.47,.117],[1.058,.088]],6);
      slot++;shape(0,0,0,KIT|0x8e2228,[[-.138,.09],[.246,.096],[.94,.071]],6);
      slot++;box(0,-.023,-.049,.157,.162,.288,VISOR);
      slot++;box(0,.01,-.042,.139,.166,.145,0x283441);
    }
    slot=base+16;rifle();mag();
    slot=base+17;
    for(let i=0;i<7;i++){
      const a=i*TAU/7,b=a+.48;
      tri([Math.cos(a)*.043,Math.sin(a)*.043,0],[Math.cos(b)*.049,Math.sin(b)*.049,0],[Math.cos(b-.22)*.116,Math.sin(b-.22)*.116,-.052],shade(0xffab30,1));
    }
    disk(0,0,.011,.053,.058,0xffec9a,8,true);
  }
  const bodyStep=(data.length/7-bodyStart)/6,effectStep=(effects.length/7-effectStart)/6;
  slot=VM;rifle(true);
  box(.026,-.093,.032,.095,.126,.118,0x1c2832,-.27);
  shape(.061,-.148,0,KIT|0xac2c2b,[[-.45,.111],[-.153,.073],[.024,.048]],7,true);
  slot=VM+1;mag();
  slot=VM+2;
  box(-.01,-.048,-.257,.088,.052,.118,KIT|0x86242b,.048);
  box(-.043,-.009,-.245,.037,.079,.087,KIT|0x9b272c,-.49);
  box(-.028,.011,-.279,.028,.036,.071,0x202b36,.245);
  box(.03,-.013,-.257,.026,.073,.087,0x18222c);
  slot=VM+3;shape(0,0,0,KIT|0xcd302d,[[0,.08],[.73,.069],[.91,.062],[1.03,.047]],8);
  shape(0,0,0,0x192530,[[.813,.071],[.946,.065],[1,.054]],8);
  slot=VM+4;
  for(let i=0;i<7;i++){
    const a=i*TAU/7,b=a+.66;
    tri([Math.cos(a)*.021,Math.sin(a)*.021,0],[Math.cos(b)*.021,Math.sin(b)*.021,0],[Math.cos(a+.32)*(.042+i%3*.018),Math.sin(a+.32)*(.042+i%3*.018),-.047],shade(i%2?0xffd94c:0xffa220,1));
  }
  disk(0,0,.003,.031,.031,0xffefa1,7,true);
  // Right hand, guard and a faceted clip-point blade. Local +Y runs
  // along the spine. The two bevels share an edge rather than a flat decal.
  const grip=0x252e39,glove=KIT|0x89242b,trim=0xcf742b;
  slot=VM+5;
  shape(0,0,0,grip,[[-.146,.02,.018],[-.14,.024,.021],[-.114,.02,.017],[-.014,.021,.018],[0,.023,.02]],10);
  shape(0,0,0,trim,[[-.14,.025,.022],[-.132,.025,.022]],10);
  box(0,0,0,.086,.015,.033,0x202a36);
  box(.003,.008,0,.057,.006,.028,trim);
  const edges=[[-.025,.012,.023],[-.025,.047,.025],[-.023,.143,.024],[-.018,.19,.021],[-.004,.223,.015],[.012,.252,.012]];
  for(const side of [1,-1]){
    const strip=(i,k)=>{
      const [a,y,b]=edges[i],q=[a,a+(b-a)*.29,b-.012,b-.004,b][k];
      return [i===edges.length-1?a:q,y,i===edges.length-1?0:side*[0,.005,.005,.004,0][k]];
    };
    for(let j=0;j<edges.length-1;j++)for(let k=0;k<4;k++){
      const color=[0xe1edf0,0x8da1b1,0x455a6b,0xc1d2dc][k];
      quad(strip(j,k),strip(j+1,k),strip(j+1,k+1),strip(j,k+1),color,j>2?1.09:1);
    }
    for(let i=0;i<5;i++)box(.023,.076+i*.010,.0,.007,.005,.009,0x405262);
    box(.003,.089,.0053*side,.005,.087,.001,0x596e7b);
    box(.003,.028,.0056*side,.014,.005,.001,trim);
  }
  box(.025,-.074,-.004,.081,.111,.067,0x192635);
  for(let i=0;i<4;i++){
    const y=-.029-.024*i;
    box(-.009+i*.003,y,.018,.067,.022,.042,glove,.053*i);
    box(-.029+i*.003,y,.003,.029,.022,.037,0x18232e);
    box(.018+i*.003,y,.035,.028,.021,.019,0x344355);
  }
  box(.026,-.04,.045,.033,.07,.029,0x263442,-.32);
  box(.031,-.061,.050,.031,.026,.025,0x3b4957,-.48);
  slot=VM+6;
  // Open support glove, with articulated finger silhouettes.
  box(0,0,0,.093,.051,.099,glove,.10);
  box(.002,.024,-.004,.075,.012,.065,0x162431,.10);
  for(let j=0;j<4;j++){
    const len=[.054,.066,.072,.066][j];
    const x=-.036+.024*j;
    box(x,.002,-.045-len*.39,.021,.024,len,glove,.16);
    box(x,-.005,-.04-len*.92,.020,.023,.039,0x17212c,-.61);
    box(x,.016,-.038,.018,.009,.027,0x405162,.14);
  }
  box(.057,0,-.016,.036,.03,.061,0x172332,.49);
  box(.074,.017,-.045,.028,.034,.053,glove,.33);
  for(let i=7;i<=8;i++){
    slot=VM+i;
    shape(0,0,0,KIT|0xb52b28,[[0,.076],[.58,.066],[.86,.053],[1,.043]],9);
    shape(0,0,0,0x1b2734,[[.74,.058],[.81,.059],[1.07,.046]],9);
    shape(0,0,0,JERSEY,[[.79,.060],[.835,.059]],9);
  }
  // Sidearm. A chamfered steel slide rides above the frame and trigger guard.
  const silver=0xa9b1b8,steelBlue=0x758493,black=0x17212a;
  slot=VM+9;
  box(0,-.005,-.10,.044,.035,.229,steelBlue);
  box(0,-.075,.009,.046,.134,.066,black,-.21);
  for(const s of [-1,1]){
    box(.024*s,-.075,.013,.007,.102,.059,0x39424b,-.21);
    for(let j=0;j<5;j++)box(.028*s,-.054-j*.011,.009+.002*j,.002,.003,.042,0x242f3a);
  }
  box(0,-.04,-.065,.013,.037,.011,black,.33);
  box(0,-.052,-.048,.018,.008,.081,steelBlue);
  box(0,-.034,-.086,.018,.036,.009,steelBlue,-.15);
  box(0,.01,.05,.018,.04,.021,black,.57);
  box(.026,-.077,.02,.079,.104,.088,glove,-.14);
  for(let i=0;i<3;i++)box(-.013,-.061-i*.022,-.016+i*.004,.069,.021,.039,0x222e39,-.1);
  box(-.023,-.046,.018,.045,.049,.076,glove,.25);
  box(-.027,-.074,-.016,.064,.071,.091,0x22303e,-.18);
  for(let i=0;i<3;i++)box(-.006,-.061-i*.023,-.052,.073,.020,.03,KIT|0x93282c);
  box(.039,-.023,-.055,.019,.025,.108,glove,.05);
  box(0,-.142,.025,.056,.012,.08,0x151b23,-.21);
  slot=VM+10;
  box(0,.02,-.105,.046,.029,.287,silver);
  shape(0,.036,0,0xbfc9ce,[[-.031,.024,.017],[.075,.024,.017],[.091,.021,.017],[.258,.019,.013]],8,true);
  box(0,.052,-.178,.024,.006,.153,0x929fae);
  box(0,.052,-.06,.027,.006,.053,black);
  box(0,.053,-.06,.019,.006,.047,steelBlue);
  for(const s of [-1,1]){
    for(let j=0;j<7;j++)box(s*.023,.024,.027-j*.008,.003,.023,.003,0x465263,-.24);
    box(s*.014,.057,.011,.014,.018,.021,black);
    box(s*.014,.058,.022,.005,.005,.003,0xf2e7b4);
  }
  box(0,.06,-.236,.006,.013,.012,black);
  box(0,.061,-.229,.004,.008,.002,0xe8aa4f);
  shape(0,.028,0,black,[[.253,.015],[.271,.015]],9,true);
  // Original matte sidearm. Fixed barrel, knurled can and separate moving upper.
  slot=VM+14;
  const graphite=0x253344,edge=0x465972,rail=0x121c29;
  box(0,-.006,-.082,.044,.032,.195,graphite);
  box(0,-.075,.009,.044,.132,.066,rail,-.20);
  box(0,-.038,-.06,.012,.032,.009,black,.22);
  box(0,-.053,-.047,.016,.007,.08,graphite);
  box(0,-.032,-.084,.016,.043,.011,graphite,-.12);
  box(.025,-.078,.018,.076,.100,.083,glove,-.14);
  box(-.023,-.046,.018,.045,.049,.076,glove,.25);
  box(-.027,-.074,-.016,.064,.071,.091,0x22303e,-.18);
  for(let i=0;i<3;i++)box(-.005,-.061-i*.022,-.052,.072,.020,.03,KIT|0x93282c);
  box(.037,-.023,-.054,.018,.024,.103,glove,.05);
  box(0,-.141,.024,.051,.012,.076,rail,-.2);
  box(-.024,0,.001,.006,.01,.044,edge);
  shape(0,.028,0,rail,[[.105,.012],[.236,.012]],12,true);
  shape(0,.028,0,graphite,[[.219,.016],[.226,.021],[.391,.021],[.404,.018]],12,true);
  for(const z of [.227,.238,.366,.39])shape(0,.028,0,rail,[[z,.022],[z+.004,.022]],12,true);
  shape(0,.028,0,0x4195c8,[[.246,.0215],[.249,.0215]],12,true);
  slot=VM+15;
  box(0,.019,-.085,.042,.027,.216,graphite);
  shape(0,.032,0,0x38495e,[[-.024,.022,.017],[.105,.022,.017],[.194,.020,.016]],8,true);
  box(0,.048,-.077,.024,.004,.054,rail);
  box(.004,.05,-.077,.015,.002,.046,edge);
  for(const s of [-1,1]){
    for(let j=0;j<6;j++)box(s*.021,.026,.017-j*.008,.003,.024,.003,rail,-.2);
    box(s*.012,.052,.008,.012,.016,.016,rail);
    box(s*.012,.054,.017,.004,.004,.003,0xc9e7e1);
  }
  box(0,.053,-.18,.006,.013,.012,rail);
  box(0,.055,-.173,.004,.006,.002,0x70e7ff);
  // Compact third-person silhouette used in an opponent's killcam.
  slot=VM+16;
  box(0,0,-.097,.047,.056,.236,graphite);
  box(0,-.064,.009,.04,.122,.065,rail,-.2);
  shape(0,.006,0,rail,[[.18,.012],[.24,.012],[.25,.022],[.412,.022]],8,true);
  // Bolt action rifle. Separate scope housing, turrets, rings, bolt and box mag.
  const olive=0x758052,oliveHi=0x939b68,greenDark=0x47523a;
  slot=VM+11;
  box(0,-.011,-.148,.066,.07,.524,olive);
  box(0,-.037,-.22,.062,.045,.382,greenDark);
  box(0,-.049,.194,.068,.077,.203,olive,-.13);
  box(0,-.014,.175,.063,.05,.173,greenDark);
  box(0,-.098,.035,.052,.136,.058,olive,-.26);
  box(0,-.077,-.003,.13,.115,.098,glove,-.19);
  shape(.068,-.132,0,KIT|0xb52b28,[[-.4,.105],[-.16,.07],[.018,.046]],7,true);
  for(const s of [-1,1]){
    box(s*.034,-.004,-.15,.003,.032,.451,oliveHi);
    for(const z of [-.363,-.302,-.18,-.06,.05])box(.036*s,.001,z,.006,.011,.011,greenDark);
    for(let j=0;j<4;j++)box(.035*s,.003,-.213-j*.027,.005,.009,.017,greenDark);
  }
  shape(0,.016,0,0x313946,[[-.091,.031],[.202,.031],[.288,.024],[.735,.015],[.803,.015]],10,true);
  shape(0,.016,0,black,[[.781,.019],[.795,.024],[.854,.024]],10,true);
  for(let i=0;i<3;i++)box(0,.019,-.804-i*.016,.048,.014,.008,0x545e67);
  box(0,.048,-.068,.043,.013,.259,black);
  for(let i=0;i<13;i++)box(0,.057,.05-i*.019,.049,.006,.01,0x424b58);
  for(const z of [-.017,-.16]){
    box(0,.072,z,.041,.044,.037,black);
    shape(0,.105,z,0x19202a,[[-.017,.04],[.017,.04]],12,true);
    for(const s of [-1,1])box(.037*s,.105,z,.014,.018,.024,AKHI);
  }
  shape(0,.105,0,0x303946,[[-.067,.042],[-.032,.042],[-.021,.032],[.20,.032],[.253,.053],[.341,.053]],12,true);
  shape(0,.105,0,0x161f28,[[-.089,.046],[-.069,.046],[-.062,.041]],14,true);
  disk(0,.105,.090,.037,.037,0x1a3137,16,true);
  disk(0,.11,.091,.029,.029,0x23464d,16,true);
  disk(-.012,.125,.092,.011,.006,0x587177,9,true);
  for(const z of [.056,.042,-.295,-.33])shape(0,.105,z,black,[[-.004,z>0?.044:.055],[.004,z>0?.044:.055]],14,true);
  shape(0,.108,-.098,black,[[.004,.027],[.041,.024],[.044,.03],[.067,.03]],12);
  for(let i=0;i<3;i++)box(0,.157+i*.006,-.097,.051,.002,.045,0x4d5660);
  box(-.034,.105,-.098,.041,.042,.045,black);
  box(.041,.105,-.098,.046,.049,.049,0x202b37);
  slot=VM+12;
  box(.048,.028,.012,.069,.015,.016,steelBlue);
  box(.085,.028,.012,.029,.027,.028,black);
  slot=VM+13;
  box(0,-.095,-.119,.052,.095,.09,0x232b32);
  box(0,-.145,-.119,.057,.012,.094,0x39434a);
  for(let i=IMPACT;i<SPARK;i++){slot=i;disk(0,0,0,.024,.024,0x393d42,7,true)}
  for(let i=SPARK;i<TRACE;i++){
    slot=i;
    const col=i%3===0?0xffad38:0xfff1bc;
    quad([-.004,0,0],[.004,0,0],[.014,1,0],[-.014,1,0],col);
    quad([0,0,-.004],[0,0,.004],[0,1,.014],[0,1,-.014],col);
  }
  for(let i=TRACE;i<SLOTS;i++){slot=i;streakMesh(i-TRACE,quad)}
  const mesh=new Float32Array(data.length+effects.length);
  mesh.set(data);mesh.set(effects,data.length);
  mesh.leanCount=data.length/7;
  // Six characters use contiguous and equal spans. Precompute draw calls for
  // every visibility mask so ordinary frames never build a new draw list.
  mesh.batches=Array.from({length:128},(_,mask)=>{
    const calls=new Uint32Array(32),end=mask&64?mesh.leanCount:mesh.length/7;
    let from=0;
    for(const [start,step] of [[bodyStart,bodyStep],[mesh.leanCount+effectStart,effectStep]]){
      if(start>=end)break;
      for(let i=0;i<6;i++)if(!(mask&(1<<i))){
        const first=start+i*step;span(calls,from,first);from=first+step;
      }
    }
    span(calls,from,end);return calls;
  });
  return range?addRange(mesh,coverStart,bodyStart,effectStart,bodyStep,effectStep):mesh;
}
// The first-person parts form a contiguous block before the effects.
// Keep original index order. Build a list only when a new combination of
// weapon and visible actors occurs, then reuse it even after a round reset.
const heldParts={ak:[0,1,2,3],knife:[5,6,7,8],deagle:[7,8,9,10],usp:[7,8,14,15],awp:[2,3,11,12,13],scope:[]};
function weaponGroups(source){
  let start=source.leanCount;
  while(start>0&&source[(start-1)*7+6]>=VM)start--;
  const groups=Object.create(null);
  for(const [gun,parts] of Object.entries(heldParts)){
    const skips=[];
    for(let i=start;i<source.leanCount;i+=3){
      if(parts.includes(source[i*7+6]-VM))continue;
      const last=skips[skips.length-1];
      if(last&&last[1]===i)last[1]+=3;
      else skips.push([i,i+3]);
    }
    groups[gun]={skips,lists:[]};
  }
  const batches=source.batches;
  return (mask,gun)=>{
    const group=groups[gun];
    if(!group||mask>=BALL_MASK&&mask<RANGE_MASK)return batches;
    const {lists,skips}=group;
    if(!lists[mask]){
      const src=batches[mask],out=new Uint32Array(32);
      for(let j=0;j<src[0];j++){
        let from=src[1+2*j];
        const end=from+src[2+2*j];
        for(const [a,b] of skips){
          if(a>=end)break;
          if(b<=from)continue;
          span(out,from,a);from=b;
        }
        span(out,from,end);
      }
      // Preserve the native command packet's 15-draw limit.
      lists[mask]=out[0]>15?src:out;
    }
    return lists;
  };
}
// Identical float bits are the only vertices eligible for deduplication.
export function indexScene(source,compact=false){
  const n=source.length/7,capacity=1<<Math.ceil(Math.log2(2*n));
  const bits=new Uint32Array(source.buffer,source.byteOffset,source.length);
  const bank=new Uint32Array(bits.length),table=new Uint32Array(capacity);
  const indices=new Uint32Array(n);
  let used=0;
  for(let i=0;i<n;i++){
    const k=i*7;
    let h=0;
    for(let j=0;j<7;j++)h=Math.imul(h^bits[k+j],16777619);
    let slot=(h^(h>>>16))&(capacity-1);
    probe:while(table[slot]){
      const at=(table[slot]-1)*7;
      for(let j=0;j<7;j++)if(bits[k+j]!==bank[at+j]){
        slot=(slot+1)&(capacity-1);continue probe;
      }
      break;
    }
    if(!table[slot]){
      for(let j=0;j<7;j++)bank[used*7+j]=bits[k+j];
      table[slot]=++used;
    }
    indices[i]=table[slot]-1;
  }
  const mesh=new Float32Array(bank.buffer,0,used*7).slice();
  // WebGL2 reserves 0xffff for primitive restart. Metal keeps 32-bit
  // offsets because some triangle ranges start on odd index boundaries.
  const elements=compact&&used<=65535?new Uint16Array(indices):indices;
  return {mesh,indices:elements,batches:source.batches,groups:weaponGroups(source),leanCount:source.leanCount};
}
const up=[0,1,0],forward=[0,0,1];
const q=quat.create(),delta=vec3.create(),pivot=vec3.create(),stretch=vec3.create();
function local(out,x,y,z,rx=0,ry=0,rz=0){
  // All local poses start at identity. Write the Y and X columns in
  // place, keeping the Float32 rounding of the original Y → X → Z path.
  const c=ry?Math.fround(Math.cos(ry)):1,s=ry?Math.fround(Math.sin(ry)):0;
  out[0]=c;out[1]=0;out[2]=-s;out[3]=0;
  if(rx){
    const u=Math.sin(rx),v=Math.cos(rx);
    out[4]=s*u;out[5]=v;out[6]=c*u;
    out[8]=s*v;out[9]=-u;out[10]=c*v;
  }else{
    out[4]=0;out[5]=1;out[6]=0;
    out[8]=s;out[9]=0;out[10]=c;
  }
  out[7]=0;out[11]=0;out[12]=x;out[13]=y;out[14]=z;out[15]=1;
  if(rz)mat4.rotateZ(out,out,rz);
  return out;
}
function eased(t,a,b){
  const x=clamp((t-a)/(b-a),0,1);return x*x*(3-2*x);
}
function bone(out,a,b){
  vec3.subtract(delta,b,a);
  const d=vec3.length(delta);
  vec3.set(stretch,1,d,1);
  // Length is already needed for the scale. Reuse it to rotate +Y
  // toward this limb, with the library handling antiparallel vectors.
  vec3.scale(delta,delta,d?1/d:0);
  if(Math.abs(delta[1])>.999999)quat.rotationTo(q,up,delta);
  else{
    quat.set(q,delta[2],0,-delta[0],1+delta[1]);
    quat.normalize(q,q);
  }
  mat4.fromRotationTranslationScale(out,q,a,stretch);
}
function newRig(){
  const data=new Float32Array(16*16);
  return {data,parts:Array.from({length:17},(_,i)=>i?data.subarray((i-1)*16,i*16):null)};
}
function updateRig(rig,a,joints){
  rig.duck=a.duck;rig.stride=a.stride;rig.bob=a.bob;rig.lean=a.lean;
  rig.facing=a.facing;rig.ground=a.ground;rig.pitch=a.pitch;rig.kick=a.kick;
  rig.weapon=a.weapon;rig.reload=a.reload;rig.hurt=a.hurt;rig.headHit=a.headHit;
  const {head,chest,hip,legs,arms,gun}=pose(a,joints),parts=rig.parts;
  local(parts[1],head[0],head[1],head[2],a.pitch*.658+a.hurt*(a.headHit?.38:.10),-.036,-a.lean*.048);
  local(parts[2],chest[0],chest[1],chest[2],-.056,-.186,-a.lean*.063);
  local(parts[3],hip[0],hip[1],hip[2],0,-.16);
  const reload=a.reload?Math.sin(a.reload/RELOAD*Math.PI):0;
  for(let i=0;i<2;i++){
    const arm=arms[i],leg=legs[i],j=4+i*6,foot=leg[2],knee=leg[1];
    arm[2][1]-=reload*(i?.17:.242);
    bone(parts[j],arm[0],arm[1]);bone(parts[j+1],arm[1],arm[2]);
    bone(parts[j+2],leg[0],knee);bone(parts[j+3],knee,foot);
    local(parts[j+4],foot[0],foot[1],foot[2],0,i?-.12:.099);
    local(parts[j+5],knee[0],knee[1],knee[2]);
  }
  local(parts[16],gun[0],gun[1]-.139*reload,gun[2],a.pitch+.072*a.kick-reload*.47,.08,-.025-reload*.58);
}
// A vertical screen through the centre of each solid crate, narrower
// than its inscribed circle. No sight or hit rule depends on this test.
// A live grounded AK rig fits inside a 1.18 m horizontal radius including
// its barrel, hands, boots and contact shadow. Exclude flashes and falls.
const rigRadius=1.18;
const blockers=cover.map(b=>({
  x:b.x,z:b.z,
  r:(b.edges?Math.min(...b.edges.map(e=>e.k-e.nx*b.x-e.nz*b.z)):Math.min(b.w,b.d)/2)-.06
}));
class CoverView{
  constructor(){this.planes=new Float64Array(4*blockers.length)}
  prepare(x,z){
    if(this.x===x&&this.z===z)return;
    this.x=x;this.z=z;
    const planes=this.planes;
    let n=0;
    for(let i=0;i<blockers.length;i++){
      const box=blockers[i],bx=box.x-x,bz=box.z-z,d=Math.sqrt(bx*bx+bz*bz);
      if(d<=box.r)continue;
      const k=box.r/d;
      planes[n++]=bx;planes[n++]=bz;
      planes[n++]=d*(d+rigRadius);
      planes[n++]=k;
    }
    this.n=n;
  }
  hides(x,z){
    x-=this.x;z-=this.z;
    const p=this.planes;
    for(let i=0;i<this.n;i+=4){
      const bx=p[i],bz=p[i+1],along=x*bx+z*bz;
      if(along<=p[i+2])continue;
      // Both tangent half-planes must contain the entire disk, beyond
      // the screen. Squaring only after checking the sign keeps the test
      // conservative even for a target right on the edge.
      const k=p[i+3],side=k*along-Math.abs(x*bz-z*bx);
      if(side>0&&side*side>rigRadius*rigRadius*(1+k*k)*(bx*bx+bz*bz))return true;
    }
    return false;
  }
}
// A frame at 360 Hz spans either two or three whole physics ticks.
// Use only the remaining fraction for fast ground motion. Return to the
// exact shot origin before the speed enters the accurate firing window.
// Nothing here changes simulation state, mouse angles or the replay.
function viewTravel(p,remaining){
  if(!(remaining>0)||!p.ground||p.dead||p.zoom||p.zoomTime||(!p.vx&&!p.vz))return 0;
  const v2=p.vx*p.vx+p.vz*p.vz,limit=speedLimit(p),min=limit*limit;
  if(v2<=min)return 0;
  return Math.min(remaining,STEP)*U*Math.min(1,(v2-min)/min);
}
export class FlatScene{
  constructor(){
    this.data=new Float32Array(SLOTS*16);
    this.m=Array.from({length:SLOTS},(_,i)=>this.data.subarray(i*16,(i+1)*16));
    this.camera=mat4.create();this.world=mat4.create();this.projection=mat4.create();this.view=mat4.create();
    this.model=mat4.create();this.temp=mat4.create();this.temp2=mat4.create();this.viewmodel=mat4.create();
    this.joints=poseBuffer();this.rigs=[];this.coverView=new CoverView();
    this.trails=new Trails();this.sparks=[];this.from=vec3.create();this.to=vec3.create();this.clear();
  }
  clear(){
    this.sx=this.sy=0;this.time=0;this.mark=0;this.marks?.fill(0);this.trails.clear();this.sparks.length=this.sparkIndex=0;
    this.data.fill(0);
  }
  // Ball drills use matrices 0..6 (the last is the floor). Lean frames
  // never reference the impact and tracer slots. Units are Float32 elements.
  get uploadFloats(){return (this.mask>=BALL_MASK&&this.mask<RANGE_MASK?7:this.leanMode?IMPACT:SLOTS)*16}
  setLean(enabled){
    if(this.leanMode===!!enabled)return;
    this.leanMode=!!enabled;this.mark=0;this.marks?.fill(0);this.trails.clear();this.sparks.length=this.sparkIndex=0;
    this.data.fill(0,IMPACT*16);
  }
  relaxSway(dt){
    const decay=Math.exp(-dt*27);
    this.sx*=decay;this.sy*=decay;
  }
  sway(x,y){
    this.sx=clamp(this.sx+x*.24,-.082,.082);
    this.sy=clamp(this.sy+y*.24,-.082,.082);
  }
  paintSparks(dt){
    for(let i=0;i<this.sparks.length;i++){
      const s=this.sparks[i];
      if(!s)continue;
      const first=SPARK+i*fragments.length;
      if(s.age>=.11){
        this.data.fill(0,first*16,(first+fragments.length)*16);
        this.sparks[i]=null;
        continue;
      }
      const t=s.age+.019,tail=t-.025*(1-s.age/.11);
      s.age+=dt;
      for(let j=0;j<fragments.length;j++){
        const [u,v]=fragments[j],vx=(-s.dz*u-.77*s.dx)*s.scale,vz=(s.dx*u-.77*s.dz)*s.scale;
        vec3.set(this.from,s.x+vx*tail,s.y+(v*s.scale-5*tail)*tail,s.z+vz*tail);
        vec3.set(this.to,s.x+vx*t,s.y+(v*s.scale-5*t)*t,s.z+vz*t);
        this.segment(this.m[first+j],this.world,this.from,this.to);
      }
    }
  }
  segment(out,base,a,b){
    bone(out,a,b);
    mat4.multiply(out,base,out);
  }
  shot(p,hit,ray,enabled=true,left=false){
    if(this.leanMode)return;
    // Keep the flash in world space so cover hides it. Two bursts can
    // overlap during an AK spray, even when tracers are off.
    const h=hit.helmet;
    if(h){
      this.sparks[this.sparkIndex++%2]={x:h.x-.035*ray.dx,y:h.y,z:h.z-.035*ray.dz,
        dx:ray.dx,dz:ray.dz,scale:h.target.hp<=0?1:.67,age:0};
    }
    for(const face of hit.marks||[hit]){
      if(face.target||face.t>=53)continue;
      const n=face.normal,i=this.mark++%(SPARK-IMPACT);
      const point=[face.x+n[0]*.008,face.y+n[1]*.008,face.z+n[2]*.008];
      quat.rotationTo(q,forward,n);
      if(!this.scars){
        this.marks=new Float32Array((SPARK-IMPACT)*16);
        this.scars=Array.from({length:SPARK-IMPACT},(_,j)=>this.marks.subarray(j*16,j*16+16));
      }
      const mark=this.scars[i];
      mat4.fromRotationTranslation(mark,q,point);
    }
    if(enabled)this.trails.enqueue(p,hit.end||hit,ray,this,this.m[VM+(p.weapon==='awp'?11:p.weapon==='usp'?14:p.weapon==='deagle'?10:0)],left);
  }
  // On Metal the native helper composes a contiguous group in a single
  // call. The WebGL path keeps the same matrices and multiplication order.
  projectGroup(parent,first,locals,count){
    if(!this.project)return false;
    this.data.set(locals,first*16);
    return this.project(this.data,parent,first,count);
  }
  standingActor(a,id,extra){
    const {m,model:root,temp}=this,rig=standingRig();
    local(root,a.x,a.y,a.z,0,-a.yaw);
    mat4.multiply(root,this.world,root);
    const base=1+id*STRIDE;
    if(id<6){
      mat4.copy(m[base],root);
      if(!this.projectGroup(base,base+2,rig.body,15))
        for(let i=2;i<=16;i++)mat4.multiply(m[base+i],root,rig.m[1+i]);
      if(this.leanMode)m[base].fill(0);
      m[base+17].fill(0);
    }else mat4.copy(m[extraRoot(extra)],root);
    const head=m[id<6?base+1:extraHead(extra)];
    if(a.hurt){
      local(temp,...rig.head,a.hurt*(a.headHit?.38:.10),-.036,0);
      mat4.multiply(head,root,temp);
    }else mat4.multiply(head,root,rig.m[2]);
  }
  actor(a,id){
    const root=this.model,base=1+id*STRIDE,m=this.m;
    if(a.hidden||a.dead>.61){this.data.fill(0,base*16,(base+STRIDE)*16);return}
    const f=clamp(a.dead/.418,0,1),down=f*(2-f);
    const snap=a.headHit&&a.dead<.19?.21*Math.sin(Math.PI*a.dead/.19):0;
    local(root,a.x,a.y+down*.169-Math.max(0,a.dead-.418)*3.34,a.z,down*1.401+snap,-a.yaw,(id%2?.44:-.35)*down);
    mat4.multiply(root,this.world,root);
    mat4.copy(m[base],root);
    const rig=this.rigs[id]??=newRig();
    // Pose lives in the character's coordinates. Camera, position, facing
    // direction and the death rotation still update on every rendered frame.
    if(rig.duck!==a.duck||rig.stride!==a.stride||rig.bob!==a.bob||rig.lean!==a.lean||
       rig.facing!==a.facing||rig.ground!==a.ground||rig.pitch!==a.pitch||rig.kick!==a.kick||
       rig.weapon!==a.weapon||rig.reload!==a.reload||rig.hurt!==a.hurt||rig.headHit!==a.headHit)
      updateRig(rig,a,this.joints);
    if(!this.projectGroup(base,base+1,rig.data,16))
      for(let n=1;n<=16;n++)mat4.multiply(m[base+n],root,rig.parts[n]);
    if(down||this.leanMode)m[base].fill(0);
    if(!this.leanMode&&a.flash>0&&a.hp>0)mat4.translate(m[base+17],m[base+16],[0,.012,-.608]);
    else m[base+17].fill(0);
  }
  blade(p,proj,side,w){
    const m=this.m,root=this.viewmodel,draw=clamp(p.draw/KNIFE_DRAW,0,1);
    const raise=eased(draw,0,1),bob=p.stride*Math.sin(p.bob);
    const u=1-p.slash/SLASH,reach=eased(u,0,.31)-eased(u,.43,1);
    const arc=(eased(u,.04,.43)-eased(u,.49,1))*p.hand;
    const swing=Math.sin(u*Math.PI*2)*reach;
    const idle=Math.sin(this.time*2.8)*.002;
    local(root,side*(.223*w+.014*bob+this.sx*.034+.143*arc-.081*reach+.066*raise),
      -.128+idle+.009*bob-.275*raise+.028*reach+.064*swing-.68*p.dead,
      -.532+.027*bob-.172*reach+.129*raise,
      -.37-.69*raise-.88*reach-.046*bob,
      side*(-.36+1.46*raise-.62*arc),
      side*(.81-.97*raise-.73*arc+.066*bob-.23*swing));
    if(side<0)mat4.scale(root,root,[-1,1,1]);
    mat4.multiply(m[VM+5],proj,root);
    vec3.set(pivot,.039,-.103,-.005);vec3.transformMat4(pivot,pivot,root);
    this.segment(m[VM+7],proj,[.337*side,-.34-.7*p.dead,-.234],pivot);
    local(root,side*(-.197*w-.021*bob-.062*reach),-.179+idle-.012*bob-.186*raise-.057*reach-.68*p.dead,
      -.54-.045*bob+.032*reach,.33+.12*bob,-.49*side,.46*side);
    if(side<0)mat4.scale(root,root,[-1,1,1]);
    mat4.multiply(m[VM+6],proj,root);
    vec3.set(pivot,0,-.006,.045);vec3.transformMat4(pivot,pivot,root);
    this.segment(m[VM+8],proj,[-.306*side,-.355-.7*p.dead,-.222],pivot);
  }

  weapon(p,aspect,t,dt,left,menu){
    this.data.fill(0,VM*16,IMPACT*16);
    if(p.zoom){this.sx=this.sy=0;return}
    const profile=guns[p.weapon],usp=p.weapon==='usp',pistol=usp||p.weapon==='deagle',sniper=p.weapon==='awp';
    const side=left?-1:1,k=p.kick,run=p.stride,r=p.reload>0?1-p.reload/profile.reload:0;
    const draw=eased(p.draw/profile.draw,0,1);
    const roll=eased(r,0,.195)-eased(r,.714,.992)+.51*draw;
    const pull=eased(r,.196,.396)-eased(r,.413,.60);
    const grab=eased(r,.043,.21)-eased(r,.61,.789);
    const w=Math.min(1,aspect/1.52);
    const root=this.viewmodel;
    local(root,(.183*w+run*Math.sin(p.bob)*.0043+this.sx*.033-roll*.051)*side,
      -.206-.285*draw+run*Math.cos(2*p.bob)*.0028+this.sy*.029+roll*.014+k*.003+p.duck*.006-p.dead*.74,-.39+k*.039+roll*.009,
      .059+k*.033+roll*.177+this.sy*.039+(p.ry-p.camY)*.56,(.12*w+roll*.27+this.sx*.061)*side-(p.rx-p.camX)*.66,(-.046+p.lean*.026-roll*.81)*side);
    if(pistol){
      local(root,side*(.139*w+run*Math.sin(p.bob)*.005+.052*roll+this.sx*.04),
        -.162+.011*k-.26*draw-.075*pull+run*Math.cos(2*p.bob)*.004+p.duck*.005-p.dead*.74,
        -.471+.052*k+.09*roll,.055+.23*k+.21*roll+(p.ry-p.camY)*.55,side*(.14*w+.31*roll+this.sx*.06),side*(-.095-.64*roll));
    }else if(sniper){
      root[12]-=.036*side;root[13]-=.004;root[14]-=.074;
    }
    if(left)mat4.scale(root,root,[-1,1,1]);
    mat4.perspective(this.temp2,.90757,aspect,.012,3.82);
    // Reserve a narrow slice of the depth buffer for the viewmodel.
    const proj=this.temp2;
    for(const i of [2,6,10,14])proj[i]=proj[i]*.013-proj[i+1]*.987;
    const m=this.m;

    if(p.weapon==='knife'){
      this.blade(p,proj,side,w);
      this.relaxSway(dt);
      return;
    }
    const body=m[VM+(sniper?11:usp?14:pistol?9:0)];
    mat4.multiply(body,proj,root);
    if(pistol){
      let slide=p.mag===0&&r<.63?.044:Math.max(0,.048*(1-p.idle/.102));
      mat4.translate(m[VM+(usp?15:10)],body,[0,0,usp?slide*.77:slide]);
      for(const d of [-1,1]){
        vec3.set(pivot,.038*d,-.098,d<0?.008:.048);vec3.transformMat4(pivot,pivot,root);
        this.segment(m[VM+(d<0?7:8)],proj,[d*.245*side,-.33,-.195],pivot);
      }
      if(!this.leanMode&&p.flash>.007)mat4.translate(m[VM+4],body,profile.tip);
      this.relaxSway(dt);
      return;
    }
    if(sniper){
      const bolt=eased(p.idle,.24,.54)-eased(p.idle,.74,1.12);
      const lift=eased(p.idle,.14,.31)-eased(p.idle,1,1.21);
      local(this.temp,0,0,.123*bolt,0,0,.74*lift);
      mat4.multiply(m[VM+12],body,this.temp);
    }
    local(this.temp,-.078*pull,-.292*pull,.104*pull,-.417*pull,0,pull*.238);
    mat4.multiply(m[VM+(sniper?13:1)],body,this.temp);
    const dx=-.011*grab-.071*pull,dy=-.094*grab-.282*pull,dz=.119*grab+.14*pull;
    local(this.temp,dx,dy,dz,-.064*grab,0,.123*grab);mat4.multiply(m[VM+2],body,this.temp);
    vec3.set(pivot,dx-.034,dy-.057,dz-.212);vec3.transformMat4(pivot,pivot,root);
    this.segment(m[VM+3],proj,[-.125*side,-.371,-.217],pivot);
    if(!this.leanMode&&p.flash>.007)mat4.translate(m[VM+4],body,profile.tip);
    else m[VM+4].fill(0);
    this.relaxSway(dt);
  }
  update(p,actors,aspect,dt,t,mirrored=false,menu=false,mode=0,replay=false,remaining=0){
    this.time+=dt;
    this.held=p.zoom?'scope':p.weapon;
    const m=this.m,cam=this.camera;
    const fall=clamp(p.dead/.438,0,1);
    const drop=fall*(2-fall);
    // Under magnification even a small camera-only damage kick displaces
    // the reticle. Keep the optical centre on the pre-spread shot axis.
    const pitch=p.pitch+(p.zoom?p.ry:p.camY-p.hurt*.003)+drop*.178;
    const yaw=p.yaw+(p.zoom?p.rx:p.camX);
    let cx=p.x,cz=p.z;
    const travel=menu||replay?0:viewTravel(p,remaining);
    if(travel){
      const x=cx+p.vx*travel,z=cz+p.vz*travel;
      if(p.balls){
        if(p.balls.free){
          cx=clamp(x,-ballFloor.halfWidth,ballFloor.halfWidth);
          cz=clamp(z,-ballFloor.halfDepth,ballFloor.halfDepth);
        }
      }else if(p.range){
        cx=rangeX(x);cz=rangeZ(z);
      }else if((!p.half||x*p.half>=R)&&isFree(x,z,R-1e-7)){
        cx=x;cz=z;
      }
    }
    local(cam,cx,eye(p)-drop*.935,cz,pitch,-yaw,-drop*.186);
    mat4.invert(this.view,cam);
    const scale=frameScale(aspect,mode),source=aspect/(horizontalScale(mode)*scale);
    mat4.perspective(this.projection,menu?1.073:FOV,source,.047,98);
    const zoom=menu?1:zoomScale(p);
    this.projection[0]*=zoom;this.projection[5]*=scale*zoom;
    mat4.multiply(this.world,this.projection,this.view);
    if(p.balls){
      const {r,targets,free}=p.balls;
      this.mask=(free?FLOOR_MASK:BALL_MASK)+targets.length-1;
      if(free){
        mat4.identity(m[0]);
        mat4.copy(m[6],this.world);
      }else{
        vec3.set(delta,0,0,-ballFloor.origin);
        mat4.translate(m[0],this.world,delta);
      }
      // Cancel just the target's horizontal stretch in camera space.
      // Centres still follow the user's projection and aim sensitivity.
      vec3.set(stretch,r/horizontalScale(mode),r,r);
      for(let i=0;i<targets.length;i++){
        const q=targets[i];
        vec3.transformMat4(delta,vec3.set(delta,q.x,q.y,q.z),this.view);
        mat4.translate(m[1+i],this.projection,delta);
        mat4.scale(m[1+i],m[1+i],stretch);
      }
      return this.data;
    }
    mat4.copy(m[0],this.world);
    // Conservative world-space bound encloses crouch, rifle and falling pose.
    // Never cull just because a wall hides the centre of a player's body.
    const v=this.view,fx=this.projection[0],fy=this.projection[5];
    const mx=2.35*Math.sqrt(1+fx*fx),my=2.35*Math.sqrt(1+fy*fy);
    this.mask=this.leanMode?64:0;
    const occlude=!p.range&&!menu&&!replay&&!p.dead&&cam[13]>.5&&cam[13]<2.3;
    if(occlude)this.coverView.prepare(cam[12],cam[14]);
    let extras=0;
    for(let i=0;i<actors.length;i++){
      const a=actors[i],x=a.x,y=a.y+.9,z=a.z;
      const depth=-(x*v[2]+y*v[6]+z*v[10]+v[14]);
      if(a.hidden||a.dead>.61||depth< -2.35||
        Math.abs(x*v[0]+y*v[4]+z*v[8]+v[12])*fx>depth+mx||
        Math.abs(x*v[1]+y*v[5]+z*v[9]+v[13])*fy>depth+my||
        (occlude&&a.ground&&a.y===0&&a.hp>0&&!a.dead&&!a.flash&&a.weapon==='ak'&&
         Math.abs(a.pitch)<.65&&this.coverView.hides(x,z))){
        if(i>=6)continue;
        const offset=(1+i*STRIDE)*16;this.data.fill(0,offset,offset+STRIDE*16);
        continue;
      }
      if(i<6)this.mask|=1<<i;
      if(p.range){
        this.standingActor(a,i,extras);
        if(i>=6)extras++;
      }else if(i<6)this.actor(a,i);
    }
    if(actors.length<6)this.data.fill(0,(1+actors.length*STRIDE)*16,VM*16);
    if(p.range){
      this.mask+=RANGE_MASK+128*extras;
      local(this.temp,1.03,0,0,0,0,0);
      this.temp[0]=.206*p.rangeCount;
      mat4.multiply(m[99],this.world,this.temp);
      for(const {delta} of panels){
        const face=m[panelSlot(delta)];
        if(p.panelTime>0&&p.panelPulse===delta){
          vec3.set(stretch,0,0,.055*Math.sin(p.panelTime*Math.PI/.19));
          mat4.translate(face,this.world,stretch);
        }else mat4.copy(face,this.world);
      }
    }
    this.weapon(p,source,t,dt,mirrored,menu);
    // Two blue slot intervals for the player and the optional support partner.
    const kit=m[STRIDE],ally=actors.at(-1)?.friend?actors.length-1:-1;
    kit[2]=ally<0?0:1+ally*STRIDE;kit[3]=ally<0?0:kit[2]+STRIDE;
    if(!p.id){kit[0]=VM;kit[1]=IMPACT}
    else{
      const own=actors.findIndex(a=>a.id===0);
      if(replay&&own>=0&&actors[own].weapon==='usp'){
        const rifle=m[1+own*STRIDE+16];
        // An enemy replay can also show a third-person USP in slot 16.
        this.held=null;
        mat4.copy(m[VM+16],rifle);rifle.fill(0);
      }
      kit[0]=own<0?0:1+own*STRIDE;kit[1]=own<0?0:kit[0]+STRIDE;
    }
    if(this.leanMode)return this.data;
    if(replay){
      this.sparks.length=this.sparkIndex=0;
      if(this.trails.own||this.trails.other)this.trails.clear();
      this.data.fill(0,IMPACT*16);return this.data;
    }
    if(this.sparks.length)this.paintSparks(dt);
    const marks=Math.min(this.mark,SPARK-IMPACT);
    if(marks>0&&!(marks>=8&&this.projectGroup(0,IMPACT,this.marks,marks)))
      for(let i=0;i<marks;i++)mat4.multiply(m[IMPACT+i],this.world,this.scars[i]);
    this.trails.paint(m,TRACE,this.world,aspect,dt);
    return this.data;
  }
}
