import {hulls,X,Z,U,R,EYE,MAX,LIMIT,clamp,lerp,hypot,polygonContact,circleBox,rayWorld} from './arena.js';
export const STEP=.001, DEG=Math.PI/180, RELOAD=2.467, ROUND=30;
export const DEFAULT_RECOIL=.5;
export const KNIFE_SPEED=250,KNIFE_DRAW=.32,AK_DRAW=.55,SLASH=.44;
export const guns={
  ak:{name:'AK-47',size:30,reload:RELOAD,interval:.100,draw:AK_DRAW,speed:MAX,tip:[0,.012,-.586]},
  deagle:{name:'沙鹰',size:7,reload:2.18,interval:.225,draw:.42,speed:230,tip:[0,.028,-.275]},
  awp:{name:'AWP',size:10,reload:3.65,interval:1.455,draw:.95,speed:200,tip:[0,.016,-.865]},
  knife:{name:'匕首',size:0,reload:0,draw:KNIFE_DRAW,speed:KNIFE_SPEED}
};
export const zoomScale=p=>p.zoom===2?6.5:p.zoom===1?2.75:1;
export const topSpeed=p=>p.zoom?100:guns[p.weapon].speed;
export const speed=p=>hypot(p.vx,p.vz);
export const eye=p=>p.y+EYE-.46*p.duck;
// Use a single threshold for the shot, training hint and movement statistics.
export const overLimit=v=>v>LIMIT+1e-8;
export const steady=p=>p.ground&&!overLimit(speed(p));
export const stanceLabel=p=>!p.ground?'空中':!steady(p)?'移动中':p.duck===1?'蹲姿稳定':'已停稳';
export function person(id,name,x,z,yaw,primary='ak'){
  return {id,name,x,z,y:0,vx:0,vz:0,vy:0,yaw,pitch:0,ground:true,duck:0,hp:100,tag:0,land:0,
    recoil:id===0?DEFAULT_RECOIL:1,weapon:primary,primary,previous:'knife',zoom:0,rescope:0,focus:0,
    holster:id===0?{deagle:{mag:7,reserve:3,cool:0}}:null,draw:0,slash:0,strike:false,hand:1,
    mag:guns[primary].size,reserve:3,reload:0,cool:0,idle:3,seq:0,phase:0,startX:0,startY:0,goalX:0,goalY:0,rx:0,ry:0,camX:0,camY:0,bloom:0,flash:0,bob:0,
    stride:0,facing:0,lean:0,step:0,kick:0,hurt:0,dead:0,moveHeat:0,jumpWait:0,trigger:false};
}
export function clearScope(p){p.zoom=p.rescope=p.focus=0}
export function equip(p,next){
  // Each firearm has its own magazine, spares and action timer. No
  // ammunition or faster bolt cycle from switching away and back.
  const prev=p.weapon;
  if(prev!=='knife')p.holster[prev]={mag:p.mag,reserve:p.reserve,cool:p.cool};
  if(next!=='knife'){
    const slot=p.holster[next];
    p.mag=slot.mag;p.reserve=slot.reserve;p.cool=slot.cool;
    delete p.holster[next];
  }else p.cool=0;
  clearScope(p);
  p.previous=prev;p.weapon=next;p.draw=guns[next].draw;
  p.strike=false;p.trigger=false;p.idle=3;
  for(const key of ['reload','slash','flash','kick','seq','phase','bloom','rx','ry','camX','camY','startX','startY','goalX','goalY'])p[key]=0;
}
export function reload(p){
  if(p.weapon==='knife'||p.draw>0||p.reload>0||p.reserve<=0||p.mag>=guns[p.weapon].size||p.hp<=0)return false;
  clearScope(p);p.reload=guns[p.weapon].reload;return true;
}
export function updateGun(p,dt){
  if(p.id===0){
    const other=p.holster.awp||p.holster.ak;
    if(other?.cool>0)other.cool=Math.max(0,other.cool-dt);
    if(p.holster.deagle?.cool>0)p.holster.deagle.cool=Math.max(0,p.holster.deagle.cool-dt);
  }
  p.draw=Math.max(0,p.draw-dt);
  p.slash=Math.max(0,p.slash-dt);
  p.cool=Math.max(0,p.cool-dt);
  p.focus=Math.max(0,p.focus-dt);
  if(p.rescope&&p.cool===0&&p.mag>0&&!p.reload){p.zoom=p.rescope;p.rescope=0;p.focus=.085}
  p.idle+=dt;
  p.kick*=Math.exp(-dt*24);
  p.hurt=Math.max(0,p.hurt-dt*4.6);
  p.flash=Math.max(0,p.flash-dt);
  p.tag=Math.max(0,p.tag-dt);
  p.land=Math.max(0,p.land-dt);
  p.jumpWait=Math.max(0,p.jumpWait-dt);
  if(p.reload>0){
    p.reload=Math.max(0,p.reload-dt);
    if(p.reload<1e-9){p.reload=0;p.mag=guns[p.weapon].size;p.reserve--}
  }
  const rec=p.weapon==='deagle'?.55*(1-.25*p.duck):p.weapon==='awp'?.68:lerp(.368,.506,clamp((p.seq-2)/3,0,1))*(1-p.duck*.17);
  p.bloom*=Math.exp(-dt*2.42/rec);
  if(p.seq&&p.idle<=.122){
    // The view and bore move during the interval BETWEEN shots. Don't
    // jump straight to the following bullet while displaying the last one.
    const t=Math.min(1,p.idle/.096),f=t*(1.35-.35*t);
    p.rx=lerp(p.startX,p.goalX,f);p.ry=lerp(p.startY,p.goalY,f);
  }else if(p.seq){
    const decay=Math.exp(-dt*4.55/rec);
    p.rx*=decay;p.ry*=decay;p.phase*=decay;
    if(p.idle>=rec){p.seq=0;p.phase=0;p.rx=0;p.ry=0;p.bloom=0}
  }
  // Mouse motion is applied immediately and independently of the kick.
  p.camX=.46*p.rx;p.camY=.46*p.ry;
}
// Horizontal velocity remains in game units per second. Convert once when integrating position.
export function brake(p){
  const v=speed(p);return v>8?[-p.vx/v,-p.vz/v]:[0,0];
}
export function accelerate(p,dx,dz,walking,dt){
  const v=speed(p);
  const limit=topSpeed(p);
  const duckCap=p.id===0&&p.weapon!=='knife';
  // During the stance transition the speed envelope shrinks gradually.
  // At full crouch the AK's *vector* speed may reach the accuracy boundary.
  const cap=duckCap?lerp(limit,Math.min(LIMIT,limit*.34),p.duck):limit*(p.pace||1);
  const wish=duckCap?Math.min(cap,walking?limit*.52:limit):cap*(walking?.52:1)*(1-.66*p.duck);
  const top=wish*(1-.62*clamp(p.tag/.24,0,1));
  const len=hypot(dx,dz);
  if(len>0){dx/=len;dz/=len}
  if(p.ground){
    if(v>0){
      const after=Math.max(0,v-Math.max(v,80)*5.2*dt);
      p.vx*=after/v;p.vz*=after/v;
    }
    if(len){
      const inc=Math.min(5.5*limit*dt,Math.max(0,top-(p.vx*dx+p.vz*dz)));
      p.vx+=dx*inc;p.vz+=dz*inc;
    }
    const end=speed(p);
    if(end>cap){p.vx*=cap/end;p.vz*=cap/end}
  }else if(len){
    const inc=Math.min(limit*12*dt,Math.max(0,30-p.vx*dx-p.vz*dz));
    p.vx+=dx*inc;p.vz+=dz*inc;
  }
}
function resolve(p,b){
  if(b.edges){
    const hit=polygonContact(p.x,p.z,R,b);
    if(!hit)return false;
    p.x+=hit.x*hit.push;p.z+=hit.z*hit.push;
    const d=Math.min(0,p.vx*hit.x+p.vz*hit.z);
    p.vx-=d*hit.x;p.vz-=d*hit.z;
    return true;
  }
  const u=(p.x-b.x)*b.c-(p.z-b.z)*b.s,v=(p.x-b.x)*b.s+(p.z-b.z)*b.c;
  let x=u-clamp(u,-b.w/2,b.w/2),z=v-clamp(v,-b.d/2,b.d/2);
  const len=hypot(x,z);
  if(len>=R)return;
  let push=R-len;
  if(len===0){
    const a=b.w/2-Math.abs(u),d=b.d/2-Math.abs(v);
    x=a<d?(u>=0?1:-1):0;z=a<d?0:(v>=0?1:-1);
    push+=Math.min(a,d);
  }else{x/=len;z/=len}
  const nx=x*b.c+z*b.s,nz=z*b.c-x*b.s;
  p.x+=nx*push;p.z+=nz*push;
  const dot=Math.min(0,p.vx*nx+p.vz*nz);p.vx-=dot*nx;p.vz-=dot*nz;
}
export function constrain(p){
  if(Math.abs(p.x)>X-R){p.x=Math.sign(p.x)*(X-R);if(p.vx*p.x>0)p.vx=0}
  if(Math.abs(p.z)>Z-R){p.z=Math.sign(p.z)*(Z-R);if(p.vz*p.z>0)p.vz=0}
  // Solve the two contacts at a narrow throat together. Cancel pressure
  // into the corner, without letting the order of the walls choose a side.
  let count=0;
  for(const b of hulls){
    if(p.y>=b.h-.0001||Math.abs(p.x-b.x)>b.extX+R||Math.abs(p.z-b.z)>b.extZ+R)continue;
    if(resolve(p,b))count++;
  }
  // A push from the second cheek can make the previously tested first
  // cheek a new contact. Do one check even after a single initial hit.
  if(count){
    for(let pass=0;pass<64;pass++){
      const x=p.x,z=p.z;
      for(const b of hulls){
        if(p.y<b.h-.0001&&Math.abs(p.x-b.x)<=b.extX+R&&Math.abs(p.z-b.z)<=b.extZ+R)resolve(p,b);
      }
      if(Math.abs(p.x-x)+Math.abs(p.z-z)<1e-9)break;
    }
  }
}
export function move(p,dx,dz,walk,duck,jump,dt,emit){
  p.duck=clamp(p.duck+(duck?1:-1)*dt*6.3,0,1);
  if(jump&&p.ground&&p.jumpWait<=0){
    p.vy=301.99;p.ground=false;p.jumpWait=.39;
    emit?.('jump',p);
  }
  accelerate(p,dx,dz,walk,dt);
  p.x+=p.vx*U*dt;p.z+=p.vz*U*dt;
  const prevY=p.y;
  p.y+=(p.vy-400*dt)*dt*U;
  p.vy-=800*dt;
  let floor=0;
  for(const b of hulls)if(prevY>=b.h-.00001&&circleBox(p.x,p.z,R-.001,b))floor=Math.max(floor,b.h);
  if(p.y<=floor){
    if(!p.ground&&p.vy<-80){p.land=.185;emit?.('land',p)}
    p.y=floor;p.vy=0;p.ground=true;
  }else p.ground=false;
  constrain(p);
  const v=speed(p);
  const rate=clamp(v/MAX,0,1);
  p.bob+=v*U*dt*3.47;
  p.stride+=(rate-p.stride)*(1-Math.exp(-dt*20));
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  p.facing+=(clamp((s*p.vx-c*p.vz)/MAX,-1,1)-p.facing)*(1-Math.exp(-dt*13));
  p.lean+=(clamp((c*p.vx+s*p.vz)/MAX,-1,1)-p.lean)*(1-Math.exp(-dt*15));
  if(p.ground&&v>119&&p.duck<.1&&!walk){
    p.step+=v*U*dt;if(p.step>=1.68){p.step-=1.68;emit?.('step',p)}
  }
  if(overLimit(v))p.moveHeat=.46;else p.moveHeat=Math.max(0,p.moveHeat-dt);
}
export function separate(actors){
  for(let i=0;i<actors.length;i++)for(let j=i+1;j<actors.length;j++){
    const a=actors[i],b=actors[j];
    if(a.hp<=0||b.hp<=0||Math.abs(a.y-b.y)>1.5)continue;
    const dx=b.x-a.x,dz=b.z-a.z,d=hypot(dx,dz);
    if(d>R*2)continue;
    // A bot crossing the rear row yields to a guard still waiting for
    // the lane to open. Otherwise share the separation symmetrically.
    const k=(2*R-d)/(d||1);
    const wa=a.ai?.lane!=null?0:b.ai?.lane!=null?1:.5;
    a.x-=dx*k*wa;a.z-=dz*k*wa;b.x+=dx*k*(1-wa);b.z+=dz*k*(1-wa);
    constrain(a);constrain(b);
  }
}
// Degree-space fit to measured AK group centres. Preserve the reference's
// rise / right / left / right shape, using demo timing for the reversals.
// https://fpstools.net/cs2/spray-patterns/ak47
// https://op.gg/zh-cn/cs2/spray-patterns/ak47
// +X right, +Y up. Entry 0 is the first shot. Entry 30 is follow-through.
const climbs=[
  [0,0],[.08,.25],[0,1.3],[.12,2.9],[.15,4.65],
  [-.45,6.3],[-.93,7.8],[-1.6,8.9],[-.8,9.7],[1.5,9.55],
  [2.7,9.75],[2.1,10.3],[2.85,10.35],[4.2,10.05],[4.45,10.2],
  [2.45,10.45],[1.3,10.8],[.45,11.1],[-.9,11.15],[-2.75,10.65],
  [-1.8,10.7],[-2,10.8],[-1.6,11.1],[-1.2,11.35],[-2.15,11.2],
  [-2.5,11.3],[-1.45,11.4],[.35,11.25],[2.75,10.4],[3.65,10.3],
  [3.83,10.42]
];
// Speed at the instant of the shot. Never store movement in the burst penalty.
export function spread(p){
  const v=speed(p),run=overLimit(v)?clamp((v-LIMIT)/(MAX*.95-LIMIT),0,1):0;
  const air=p.ground?0:.022+.112*Math.sqrt(Math.abs(p.vy)/302);
  // At the opposite spawn, a compensated burst still has
  // several cm of noise. Motion and landing are independent of this cone.
  if(p.weapon==='awp'){
    const cone=p.zoom?.00064+.025*p.focus/.15:.075;
    return cone+.19*run+air+.044*p.land/.185;
  }
  if(p.weapon==='deagle')return .0036-.0012*p.duck+p.bloom+.155*run*(2-run)+air+.024*p.land/.185;
  const settled=.0028-.00065*p.duck+p.bloom;
  return settled+.18*run*(2-run)+air+.012*p.land/.185;
}
// Optional training reticle. Project the next shot axis into the camera frame,
// accounting for view kick, vertical aim, and the horizontal field of view.
export function sight(p,f){
  const yaw=p.rx-p.camX,pitch=p.pitch+p.ry,cam=p.pitch+p.camY-p.hurt*.003;
  const x=Math.cos(pitch)*Math.sin(yaw),y=Math.sin(pitch),z=Math.cos(pitch)*Math.cos(yaw);
  const scale=f/Math.max(.2,z*Math.cos(cam)+y*Math.sin(cam));
  return [scale*x,scale*(z*Math.sin(cam)-y*Math.cos(cam))];
}
export function fire(p,rng,dt=0){
  if(p.weapon==='knife'||p.draw>0||p.mag<=0||p.cool>1e-7||p.reload>0||p.hp<=0)return null;
  const a=rng()*Math.PI*2,r=rng()*spread(p),b=rng()*Math.PI*2,s=rng()*.0006;
  const yaw=p.yaw+p.rx+Math.cos(a)*r+Math.cos(b)*s;
  const pitch=p.pitch+p.ry+Math.sin(a)*r+Math.sin(b)*s;
  const ray={x:p.x,y:eye(p),z:p.z,dx:Math.sin(yaw)*Math.cos(pitch),dy:Math.sin(pitch),dz:-Math.cos(yaw)*Math.cos(pitch)};
  // Decay the recoil phase only during a pause in fire. Reversing strafe
  // with the trigger down must never restart the sequence.
  if(p.weapon==='awp'||p.weapon==='deagle'){
    const sniper=p.weapon==='awp';
    p.startX=p.rx;p.startY=p.ry;
    p.goalX=p.rx+(sniper?.24:(p.seq%2?-.32:.27))*DEG;
    p.goalY=p.ry+(sniper?3.35:2.45)*DEG;
    p.bloom=sniper?0:Math.min(.079,p.bloom+.047);
    p.seq++;p.phase=p.seq;p.cool=guns[p.weapon].interval-dt;
    p.idle=0;p.mag--;p.kick=sniper?1.48:1;p.flash=.045;
    if(sniper){p.rescope=p.mag?p.zoom:0;p.zoom=0;p.focus=0}
    return ray;
  }
  const prev=Math.floor(p.phase),fraction=p.phase-prev;
  const a0=climbs[prev],a1=climbs[prev+1],a2=climbs[Math.min(30,prev+2)];
  // Scale only the pattern and the gun impulse. The view follows the
  // scaled offset, while mouse angles, spread and recovery remain independent.
  p.startX=p.rx;p.startY=p.ry;
  p.goalX=p.rx+lerp(a1[0]-a0[0],a2[0]-a1[0],fraction)*DEG*p.recoil;
  p.goalY=p.ry+lerp(a1[1]-a0[1],a2[1]-a1[1],fraction)*DEG*p.recoil;
  p.phase+=1;
  p.seq++;
  p.bloom=Math.min(.003,p.bloom+.00112);
  p.cool=.1-dt;p.idle=0;p.mag--;p.kick=p.recoil;p.flash=.042;
  return ray;
}
// Training damage is measured between actor origins. Hitting an extended
// arm near the breakpoint must not shorten the effective distance.
export const BOT_NEAR=15;
export function damage(zone,d,playerShot=true,weapon='ak'){
  if(playerShot&&weapon==='awp')return zone==='head'?420:zone==='leg'?85:zone==='gut'?137:111;
  if(playerShot&&weapon==='deagle')return zone==='head'?154:zone==='leg'?37:zone==='gut'?60:d<18?51:44;
  if(playerShot)return zone==='head'?108:27;
  if(zone==='head')return 87;
  return d<=BOT_NEAR?25:20;
}
// The renderer and ray tests share this articulated pose, including crouch, strafe and jump.
export function pose(p){
  const d=p.duck,st=p.stride,w=Math.sin(p.bob),up=Math.cos(2*p.bob)*.019*st,offset=up-d*.46;
  const tilt=p.lean*.049;
  const head=[tilt+.029, EYE+.014+offset,-.093-d*.089];
  const chest=[tilt*.6,1.279+offset,-.015-d*.06];
  const hip=[0,.904+offset*.79,.019+d*.102];
  const legs=[],arms=[];
  for(const s of [-1,1]){
    const thigh=[.104*s,hip[1],hip[2]];
    const ankle=[s*.158+w*p.lean*.201*s,.102+(p.ground?Math.max(0,Math.cos(p.bob)*s)*st*.174:.132+s*.092),s*.123-w*p.facing*.288*s-d*.03];
    const knee=[(thigh[0]+ankle[0])*.5+.029*s,(ankle[1]+thigh[1])*.49,(ankle[2]+thigh[2])*.5-.087-.20*d-(ankle[1]-.1)*.64];
    legs.push([thigh,knee,ankle]);
    const shoulder=[s*.195+tilt*.63,1.373+offset,chest[2]+.059*s];
    const elbow=[s*(s===1?.317:.235)+tilt,1.15+offset+(s===1?0:.031),chest[2]-(s===1?.13:.259)];
    const hand=[(s===1?.105:.012)+tilt,1.385+offset+(s===1?0:.039)+p.pitch*(s===1?.21:.43),chest[2]-(s===1?.28:.54)+p.kick*.026];
    arms.push([shoulder,elbow,hand]);
  }
  const gun=[tilt+.082,1.475+offset+.29*p.pitch,chest[2]-.296+p.kick*.032];
  return {head,chest,hip,legs,arms,gun};
}
function sphere(ox,oy,oz,dx,dy,dz,x,y,z,r){
  const a=ox-x,b=oy-y,c=oz-z;
  const dot=a*dx+b*dy+c*dz,disc=dot*dot-a*a-b*b-c*c+r*r;
  if(disc<0)return Infinity;
  const t=-dot-Math.sqrt(disc);
  return t>=0?t:Infinity;
}
function capsule(ox,oy,oz,dx,dy,dz,a,b,r){
  const ax=b[0]-a[0],ay=b[1]-a[1],az=b[2]-a[2],x=ox-a[0],y=oy-a[1],z=oz-a[2];
  const l=ax*ax+ay*ay+az*az,d=ax*dx+ay*dy+az*dz,m=ax*x+ay*y+az*z,n=x*dx+y*dy+z*dz;
  const A=l-d*d,B=l*n-m*d,C=l*(x*x+y*y+z*z-r*r)-m*m;
  const det=B*B-A*C;
  if(det>=0&&A>1e-9){
    const t=(-B-Math.sqrt(det))/A,h=m+t*d;
    if(t>=0&&h>0&&h<l)return t;
  }
  return Math.min(sphere(ox,oy,oz,dx,dy,dz,...a,r),sphere(ox,oy,oz,dx,dy,dz,...b,r));
}
export function hitBody(ray,p,maxT=Infinity){
  const {dx,dy,dz}=ray,xx=ray.x-p.x,zz=ray.z-p.z;
  if(Math.abs(dx*zz-dz*xx)>.82||xx*xx+zz*zz>(maxT+1)*(maxT+1))return null;
  const s=Math.sin(p.yaw),c=Math.cos(p.yaw);
  const args=[c*xx+s*zz,ray.y-p.y,c*zz-s*xx,c*dx+s*dz,dy,c*dz-s*dx];
  const {head,chest,hip,legs,arms}=pose(p);
  let zone='',t=maxT;
  function check(dist,part){if(dist<t){zone=part;t=dist}}
  check(sphere(...args,...head,.1515),'head');
  check(capsule(...args,[chest[0],chest[1]+.06,chest[2]],[chest[0],chest[1]-.151,chest[2]],.191),'chest');
  check(capsule(...args,hip,[hip[0],chest[1]-.238,chest[2]],.168),'gut');
  for(const [a,b,c] of arms){
    check(capsule(...args,a,b,.086),'arm');check(capsule(...args,b,c,.074),'arm');
  }
  for(const [a,b,c] of legs){
    check(capsule(...args,a,b,.104),'leg');check(capsule(...args,b,c,.089),'leg');
    check(capsule(...args,c,[c[0],c[1]-.01,c[2]-.11],.082),'leg');
  }
  return zone?{t,zone}:null;
}
export function trace(ray,targets){
  const {x,y,z,dx,dy,dz}=ray;
  let hit=rayWorld(x,y,z,dx,dy,dz);
  for(const p of targets){
    if(p.hp<=0)continue;
    const h=hitBody(ray,p,hit.t);
    if(h)hit={...h,target:p,x:x+dx*h.t,y:y+dy*h.t,z:z+dz*h.t};
  }
  return hit;
}
