import {hulls,X,Z,U,R,EYE,MAX,LIMIT,clamp,lerp,hypot,polygonContact,circleBox,rayWorld,surfaceNormal,impactMaterial} from './arena.js';
import {ballistics,MAX_PASSES,downrange,through,armoredHit} from './ballistics.js';
export const STEP=.001, DEG=Math.PI/180, RELOAD=2.466667, ROUND=30;
export const KNIFE_SPEED=250,KNIFE_DRAW=.32,AK_DRAW=1,SLASH=.44;
export const TURN_THRESHOLD=10*DEG;
// Firearms use seconds, units/s and tangent-space radii from
// GameTracking-CS2 game/csgo/pak01_dir/scripts/weapons.vdata.
// Paired fields use index 1 for suppressed USP-S and scoped AWP.
export const guns={
  ak:{name:'AK-47',size:30,spares:3,reload:RELOAD,interval:.100,draw:AK_DRAW,speed:MAX,tip:[0,.012,-.586],
    spread:.0006,stand:.00641,crouch:.00481,move:.17506,fire:.0078,recover:.368,lowRecover:.305257,
    jump:.14076,takeoff:.10094,land:.000242,tag:[.4,.55]},
  usp:{name:'USP-S',size:12,spares:2,reload:2.2,interval:.170,draw:1,speed:240,tip:[0,.028,-.405],
    spread:.0015,stand:.0049,crouch:.00368,move:.01387,fire:.052,recover:.349532,lowRecover:.291277,
    jump:.09448,takeoff:.0966,land:.000198,kick:23,variance:0,angle:0,tag:[.5,.65]},
  deagle:{name:'沙鹰',size:7,spares:3,reload:2.2,interval:.225,draw:1,speed:230,tip:[0,.028,-.275],
    spread:.002,stand:.0042,crouch:.00218,move:.0481,fire:.07223,recover:.8112,lowRecover:.449927,
    jump:.04055,takeoff:.54882,apex:.33155,land:.000043,kick:48.2,variance:18,angle:60,tag:[.4,.55]},
  awp:{name:'AWP',size:5,spares:2,reload:3.666667,interval:1.455,draw:1.266667,speed:200,tip:[0,.016,-.865],
    spread:.0002,stand:.0808,crouch:.0606,move:.17648,fire:.05385,recover:.34539,lowRecover:.24671,
    jump:.13383,takeoff:.17286,land:.000307,kick:78,variance:15,angle:20,tag:[.35,.4]},
  knife:{name:'匕首',size:0,reload:0,draw:KNIFE_DRAW,speed:KNIFE_SPEED}
};
export function recoveryTime(p){
  const gun=guns[p.weapon];
  if(!p.ground)return gun.lowRecover*4;
  const base=lerp(gun.recover,gun.lowRecover,p.duck);
  return p.weapon!=='ak'||p.seq<=2?base:lerp(base,lerp(.506,.419728,p.duck),Math.min(1,(p.seq-2)/3));
}
// Scope projection and mouse gain use the same instantaneous 4:3 FOV.
export const FOCUS=.100;
export const scopeFov=p=>p.zoom===2?10:p.zoom===1?40:90;
function zoomBlend(p){
  const k=clamp((p.zoomTime||0)/.05,0,1);
  return k*k*(3-2*k);
}
export function currentFov(p){
  return lerp(scopeFov(p),p.zoomFrom||90,zoomBlend(p));
}
// Keep the two multipliers independent, including interrupted transitions.
// Returning from zoom 2 to the hip must never apply zoom 1's multiplier.
function zoomWeight(p,n,k){
  const start=n===1?p.fromOne:p.fromTwo;
  return lerp(p.zoom===n?1:0,start||0,k);
}
export const zoomScale=p=>!p.zoom&&!p.zoomTime?1:1/Math.tan(currentFov(p)*DEG*.5);
// Relative angular sensitivity. Keep gain continuous during scope changes.
export function mouseGain(p,settings){
  if(!p.zoom&&!p.zoomTime)return 1;
  const k=zoomBlend(p),f=lerp(scopeFov(p),p.zoomFrom||90,k);
  const one=zoomWeight(p,1,k),two=zoomWeight(p,2,k);
  const a=settings?.scope1??1,b=settings?.scope2??1;
  // Use the actual projection through the entire 50 ms zoom animation.
  // Only contributing scopes matter, including during an interrupted zoom.
  if((!one||a===MATCH_1)&&(!two||b===MATCH_2))return Math.tan(f*DEG*.5);
  return (f+one*40*(a-1)+two*10*(b-1))/90;
}
// Equal small screen displacement near the crosshair for the same physical input.
export const centerRatio=fov=>Math.tan(fov*DEG/2)*90/fov;
const MATCH_1=centerRatio(40),MATCH_2=centerRatio(10);
export function turnView(p,x,y,settings,scene){
  const k=.022*DEG*settings.sensitivity*mouseGain(p,settings);
  const dx=x*k,dy=y*k;
  if(p.balls){
    const yaw=p.balls.free?1.32:.84;
    p.yaw=clamp(p.yaw+dx,-yaw,yaw);p.pitch=clamp(p.pitch-dy,-.48,p.balls.free?.72:.48);return;
  }
  p.yaw=Math.atan2(Math.sin(p.yaw+dx),Math.cos(p.yaw+dx));
  p.pitch=clamp(p.pitch-dy,-1.547,1.547);
  scene.sway(dx,dy);
}
export function setScope(p,zoom){
  const k=zoomBlend(p);
  p.fromOne=zoomWeight(p,1,k);p.fromTwo=zoomWeight(p,2,k);
  p.zoomFrom=currentFov(p);p.zoomTime=.05;p.zoom=zoom;p.focus=zoom?FOCUS:0;
}
export function focusStep(p,dt){
  p.focus=Math.max(0,p.focus-dt);p.zoomTime=Math.max(0,(p.zoomTime||0)-dt);
}
export const speedLimit=p=>topSpeed(p)*.34;
export const topSpeed=p=>p.zoom?100:guns[p.weapon].speed;
export const speed=p=>hypot(p.vx,p.vz);
export const eye=p=>p.y+EYE-.46*p.duck;
// Use a single threshold for the shot, training hint and movement statistics.
export const overLimit=(v,p)=>v>(p?speedLimit(p):LIMIT)+1e-8;
export const steady=p=>p.ground&&!overLimit(speed(p),p);
export const scopeBlur=p=>clamp(Math.max(p.focus/FOCUS,p.land/(p.landDuration||.185),
  p.ground?(speed(p)-speedLimit(p))/(topSpeed(p)-speedLimit(p)):1),0,1);
// A cadence cue only. Never mark a valid movement stop as failed because of a previous tap.
const settling=p=>(p.weapon==='usp'||p.weapon==='deagle')&&p.bloom>guns[p.weapon].fire*.1;
// The HUD reports the current action. Stop scoring still uses steady() alone.
function aimBlock(p){
  if(!p.ground)return '空中';
  if(p.draw)return '切枪中';
  if(p.reload)return '换弹中';
  if(p.weapon!=='knife'&&!p.mag)return '空弹匣';
  if(p.weapon==='awp'&&p.cool)return '拉栓中';
  return p.land?'落地恢复':p.focus?'开镜恢复':!steady(p)?'移动中':settling(p)?'点射恢复':'';
}
export const readyToAim=p=>!aimBlock(p);
export const stanceLabel=p=>aimBlock(p)||(p.duck===1?'蹲姿稳定':'已停稳');
// Bolt readiness and scope accuracy are separate. A negative value hides
// the strip, including while reloading or looking at the round summary.
export const boltProgress=p=>p.weapon==='awp'&&p.cool>0&&p.mag>0&&!p.reload&&!p.draw
  ?clamp(1-p.cool/guns.awp.interval,0,1):-1;
export function person(id,name,x,z,yaw,primary='ak',secondary='deagle'){
  const primaryGun=guns[primary];
  return {id,name,x,z,tagScale:.4,walk:false,impact:0,landDuration:0,y:0,vx:0,vz:0,vy:0,yaw,pitch:0,ground:true,duck:0,hp:100,tag:0,land:0,
    weapon:primary,primary,previous:'knife',zoomTime:0,zoom:0,rescope:0,focus:0,
    secondary,holster:id===0?{[secondary]:{mag:guns[secondary].size,reserve:guns[secondary].spares,cool:0}}:null,draw:0,slash:0,strike:false,hand:1,
    mag:primaryGun.size,reserve:primaryGun.spares,reload:0,cool:0,idle:3,seq:0,phase:0,startX:0,startY:0,goalX:0,goalY:0,rx:0,ry:0,camX:0,camY:0,bloom:0,flash:0,bob:0,
    stride:0,facing:0,lean:0,step:0,kick:0,hurt:0,headHit:false,dead:0,moveHeat:0,jumpWait:0,carry:0,airTurn:null,trigger:false};
}
export function clearScope(p){p.zoom=p.rescope=p.focus=p.zoomTime=0}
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
  p.previous=prev;p.weapon=next;p.draw=guns[p.weapon].draw;
  p.strike=false;p.trigger=false;p.idle=3;
  for(const key of ['reload','slash','flash','kick','seq','phase','bloom','rx','ry','camX','camY','startX','startY','goalX','goalY'])p[key]=0;
}
export function reload(p){
  if(p.infinite||p.weapon==='knife'||p.draw>0||p.reload>0||p.reserve<=0||p.mag>=guns[p.weapon].size||p.hp<=0)return false;
  clearScope(p);p.reload=guns[p.weapon].reload;return true;
}
export function updateHitFeedback(p,dt){
  p.hurt=Math.max(0,p.hurt-dt*4.6);
  p.tag=Math.max(0,p.tag-dt);
}
// STEP is the 1 ms simulation step. Retain the continuous formulas
// for callers advancing a weapon or a pose by a different duration.
const kickDecay=Math.exp(-STEP*24);
export function updateGun(p,dt){
  p.idle+=dt;
  if(p.id===0){
    const other=p.holster.awp||p.holster.ak;
    if(other?.cool>0)other.cool=Math.max(0,other.cool-dt);
    const sidearm=p.holster[p.secondary];
    if(sidearm?.cool>0)sidearm.cool=Math.max(0,sidearm.cool-dt);
  }
  // Shared by every actor at 1 kHz. Only tick active timers.
  if(p.draw)p.draw=Math.max(0,p.draw-dt);
  if(p.slash)p.slash=Math.max(0,p.slash-dt);
  if(p.cool){
    p.cool-=dt;
    if(p.cool<1e-9)p.cool=0; // exact end of a 1455-tick bolt cycle
  }
  if(p.focus||p.zoomTime)focusStep(p,dt);
  if(p.rescope&&p.cool===0&&p.mag>0&&!p.reload){setScope(p,p.rescope);p.rescope=0}
  if(p.kick)p.kick*=dt===STEP?kickDecay:Math.exp(-dt*24);
  if(p.hurt||p.tag)updateHitFeedback(p,dt);
  if(p.flash)p.flash=Math.max(0,p.flash-dt);
  // Keep elapsed recovery as a fraction when the player changes stance.
  // The landing penalty keeps decaying even while the knife is out.
  if(p.land||p.impact){
    const rec=p.weapon==='knife'?(p.landDuration||.185):recoveryTime(p);
    p.land=Math.max(0,p.land/(p.landDuration||rec)*rec-dt);
    if(p.land<1e-9)p.land=0;
    p.landDuration=rec;
    p.impact*=Math.exp(-dt*Math.LN10/rec);
    if(p.impact<1e-7)p.impact=0;
  }
  if(p.jumpWait)p.jumpWait=Math.max(0,p.jumpWait-dt);
  if(p.reload>0){
    p.reload=Math.max(0,p.reload-dt);
    if(p.reload<1e-9){p.reload=0;p.mag=guns[p.weapon].size;p.reserve--}
  }
  if(p.weapon==='knife'||!p.seq&&!p.bloom)return;
  // One recovery interval removes 90% of the extra firing penalty.
  // Decay separately from the recoil animation and instantaneous movement.
  const rec=recoveryTime(p),decay=Math.exp(-dt*Math.LN10/rec);
  p.bloom*=decay;
  if(p.bloom<1e-7)p.bloom=0;
  if(p.seq&&p.idle<=.122){
    // The view and bore move during the interval BETWEEN shots. Don't
    // jump straight to the following bullet while displaying the last one.
    const t=Math.min(1,p.idle/.096),f=t*(2-t);
    p.rx=lerp(p.startX,p.goalX,f);p.ry=lerp(p.startY,p.goalY,f);
  }else if(p.seq){
    const decay=Math.exp(-dt*4.55/rec);
    // Fade the last part to zero instead of a one-tick snap. The
    // pattern index still recovers on the original cadence.
    const left=rec-p.idle,tail=Math.min(.09,rec*.25);
    let gain=decay;
    if(left>0&&left<tail){
      const u=left/tail,v=Math.min(1,(left+dt)/tail);
      gain*=u*u*(3-2*u)/(v*v*(3-2*v));
    }
    p.rx*=gain;p.ry*=gain;p.phase*=decay;
    if(p.idle>=rec){p.seq=0;p.phase=0;p.rx=0;p.ry=0}
  }
  // Mouse motion is applied immediately and independently of the kick.
  p.camX=.46*p.rx;p.camY=.46*p.ry;
}
// Horizontal velocity remains in game units per second. Convert once when integrating position.
export function brake(p){
  const v=speed(p);return v>8?[-p.vx/v,-p.vz/v]:[0,0];
}
// The 30 u/s cap applies to the component *along* the requested direction.
// The perpendicular component survives. Looking around without a movement
// key changes the camera alone. The gain uses the unprojected wish speed.
export const AIR_ACCEL=12,AIR_WISH_CAP=30,JUMP_IMPULSE=301.99338;
function airAccelerate(p,dx,dz,wish,dt){
  const along=p.vx*dx+p.vz*dz;
  const room=Math.min(wish,AIR_WISH_CAP)-along;
  if(room<=0)return;
  const push=Math.min(room,AIR_ACCEL*wish*dt);
  p.vx+=dx*push;p.vz+=dz*push;
}
export function accelerate(p,dx,dz,walking,dt){
  const v=speed(p);
  const limit=topSpeed(p);
  const duckCap=p.id===0&&p.weapon!=='knife';
  // During the stance transition the speed envelope shrinks gradually.
  // At full crouch the AK's *vector* speed may reach the accuracy boundary.
  const cap=duckCap?lerp(limit,speedLimit(p),p.duck):limit*(p.pace||1);
  const wish=duckCap?Math.min(cap,walking?limit*.52:limit):cap*(walking?.52:1)*(1-.66*p.duck);
  const top=wish*(1-(1-p.tagScale)*clamp(p.tag/.24,0,1));
  const len=hypot(dx,dz);
  if(len>0){dx/=len;dz/=len}
  if(p.ground){
    const after=Math.max(0,v-Math.max(v,80)*5.2*dt);
    if(v>0){
      p.vx*=after/v;p.vz*=after/v;
    }
    // A curved jump can land above the running limit. Let friction bleed
    // the surplus instead of deleting it on the first frame on the ground.
    p.carry=p.carry&&after>cap?Math.min(p.carry,after):0;
    if(len){
      // Ground traction is independent of the running speed cap. Keep
      // braking, creeping, scoped movement and bot timings as before.
      const along=p.vx*dx+p.vz*dz;
      const drive=p.id===0&&!walking&&!p.zoom&&along>=0?lerp(KNIFE_SPEED,limit,p.duck):limit;
      const inc=Math.min(5.5*drive*dt,Math.max(0,top-along));
      p.vx+=dx*inc;p.vz+=dz*inc;
    }
    const end=speed(p);
    const ceiling=Math.max(cap,p.carry);
    if(end>ceiling){p.vx*=ceiling/end;p.vz*=ceiling/end}
  }else if(len)airAccelerate(p,dx,dz,top,dt);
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
// Index the static hulls in one-metre cells. Keep the original solver
// order and include a full player radius at the cell boundaries.
const lowestTop=Math.min(...hulls.map(b=>b.h))-.00001;
const cx=Math.ceil(X),cz=Math.ceil(Z),cols=2*cx+1;
const allHulls=hulls.map((_,i)=>i);
const nearby=Array.from({length:cols*(2*cz+1)},(_,cell)=>{
  const x=cell%cols-cx+.5,z=Math.floor(cell/cols)-cz+.5;
  return allHulls.filter(i=>{
    const b=hulls[i];
    return Math.abs(b.x-x)<=b.extX+R+.500001&&Math.abs(b.z-z)<=b.extZ+R+.500001;
  });
});
// Pushing into a narrow opening often cycles through several slightly
// different contact states. Index only expensive solutions to the static
// world by X, then check every remaining input before using one.
const tightCorners=new Map();
function divider(p){
  if(p.half*p.x<R){
    p.x=p.half*R;
    if(p.half*p.vx<0)p.vx=0;
  }
}
// Against the centre divider a sloping face can push the player back into
// the divider on every pass. Identify isolated contacts once, using only
// the static geometry. Keep the full solver near vertices and other boxes.
const strips=[],band=.04;
for(const b of hulls)for(const e of b.edges||[]){
  if(Math.abs(e.nx)<.9||Math.abs(e.nz)<.1)continue;
  const x=-Math.sign(e.nx)*R,z=(e.k+R-e.nx*x)/e.nz;
  if(hulls.some(a=>a!==b&&Math.abs(x-a.x)<a.extX+R+2*band&&Math.abs(z-a.z)<a.extZ+R+2*band))continue;
  // Both endpoints project strictly inside the face. The perpendicular
  // projection is linear, so this holds throughout the strip.
  const f=((x-e.x)*e.dx+(z-e.z)*e.dz)*e.inv;
  const margin=Math.abs(e.dz)*e.inv*band+1e-5;
  if(f>margin&&f<1-margin)strips.push({x,z,h:b.h,edge:e});
}
// Project only the known edge. The divider returns x to its starting
// value after each push while z approaches the contact monotonically.
// Keep the operation order of polygonContact, including the final pass
// below 1e-9, so velocity and position remain bit-for-bit reproducible.
function slideDivider(p,face){
  const e=face.edge,x=p.x,u=x-e.x,ux=u*e.dx,side=u*e.nx;
  let z=p.z,vx=p.vx,vz=p.vz;
  for(let pass=1;pass<64;pass++){
    const v=z-e.z;
    if(side+v*e.nz>=R)break;
    const f=(ux+e.dz*v)*e.inv;
    const dx=u-f*e.dx,dz=v-f*e.dz,q=dx*dx+dz*dz;
    if(q>=R*R)break;
    const d=Math.sqrt(q),nx=dx/d,nz=dz/d,push=R-d;
    const dot=Math.min(0,vx*nx+vz*nz);
    vx-=dot*nx;vz-=dot*nz;
    if(p.half*(x+nx*push)<R&&p.half*vx<0)vx=0;
    const prev=z;
    z+=nz*push;
    if(Math.abs(z-prev)<1e-9)break;
  }
  p.z=z;p.vx=vx;p.vz=vz;
}
export const rangeX=x=>clamp(x,-2.5,2.5),rangeZ=z=>clamp(z,10.8,13.6);
export function constrain(p){
  if(p.range){
    const x=rangeX(p.x),z=rangeZ(p.z);
    if(x!==p.x){p.x=x;p.vx=0}
    if(z!==p.z){p.z=z;p.vz=0}
    return;
  }
  if(p.half)divider(p);
  const px=p.x,pz=p.z,py=p.y,vx=p.vx,vz=p.vz;
  if(Math.abs(p.x)>X-R){p.x=Math.sign(p.x)*(X-R);if(p.vx*p.x>0)p.vx=0}
  if(Math.abs(p.z)>Z-R){p.z=Math.sign(p.z)*(Z-R);if(p.vz*p.z>0)p.vz=0}
  // Solve the two contacts at a narrow throat together. Cancel pressure
  // into the corner, without letting the order of the walls choose a side.
  if(!resolveNearby(p))return;
  // Check before iterating. Open ground never visits the cache.
  if(tightCorners.size){
    const q=tightCorners.get(px);
    if(q&&q.half===p.half&&q.pz===pz&&q.py===py&&Object.is(q.vx,vx)&&Object.is(q.vz,vz)){
      p.x=q.x;p.z=q.z;p.vx=q.outX;p.vz=q.outZ;return;
    }
  }
  // A push from the second cheek can make the previously tested first
  // cheek a new contact. Do one check even after a single initial hit.
  for(let pass=0;pass<64;pass++){
    const x=p.x,z=p.z;
    if(pass===1&&p.half&&x===p.half*R){
      for(const face of strips)if(face.x===x&&Math.abs(z-face.z)<band&&p.y<face.h-.0001)return slideDivider(p,face);
    }
    resolveNearby(p);
    if(p.half)divider(p);
    if(Math.abs(p.x-x)+Math.abs(p.z-z)<1e-9){
      if(pass>8){
        if(tightCorners.size>=96)tightCorners.delete(tightCorners.keys().next().value);
        tightCorners.set(px,{half:p.half,pz,py,vx,vz,x:p.x,z:p.z,outX:p.vx,outZ:p.vz});
      }
      break;
    }
  }
}
function resolveNearby(p){
  const x=Math.floor(p.x),z=Math.floor(p.z);
  let candidates=nearby[(z+cz)*cols+x+cx]||allHulls,angled=false;
  for(let i=0;i<candidates.length;i++){
    const index=candidates[i],b=hulls[index];
    if(p.y>=b.h-.0001||Math.abs(p.x-b.x)>b.extX+R||Math.abs(p.z-b.z)>b.extZ+R)continue;
    if(resolve(p,b))angled=true;
    // Sliding past the cell's boundary can add a contact later in this
    // same pass. Continue with the remaining hulls in solver order.
    if(candidates!==allHulls&&(p.x<x||p.x>=x+1||p.z<z||p.z>=z+1)){candidates=allHulls;i=index}
  }
  return angled;
}
const strideBlend=1-Math.exp(-STEP*20),facingBlend=1-Math.exp(-STEP*13),leanBlend=1-Math.exp(-STEP*15);
function settlePose(p,stride,facing,lean,dt){
  p.stride+=(stride-p.stride)*(dt===STEP?strideBlend:1-Math.exp(-dt*20));
  p.facing+=(facing-p.facing)*(dt===STEP?facingBlend:1-Math.exp(-dt*13));
  p.lean+=(lean-p.lean)*(dt===STEP?leanBlend:1-Math.exp(-dt*15));
}
export function move(p,dx,dz,walk,duck,jump,dt,emit){
  p.walk=walk;
  p.duck=clamp(p.duck+(duck?1:-1)*dt*6.3,0,1);
  if(jump&&p.ground&&p.jumpWait<=0){
    // Repeated jumps cannot stack an unlimited take-off boost.
    const v=speed(p),takeoff=Math.min(v,topSpeed(p)*1.1);
    if(takeoff<v){p.vx*=takeoff/v;p.vz*=takeoff/v}
    p.carry=0;p.vy=JUMP_IMPULSE;p.ground=false;p.jumpWait=.39;
    if(!p.id)p.airTurn={start:takeoff,heading:takeoff>1?Math.atan2(p.vx,-p.vz):p.yaw,angle:0,gain:0,hold:0,
      base:0,peak:0,previous:0};
    emit?.('jump',p);
  }
  // Crouch and contact resolution still run at rest.
  if(!dx&&!dz&&p.ground&&p.y===0&&!p.vx&&!p.vy&&!p.vz&&!p.carry&&!p.airTurn){
    constrain(p);
    // Keep the pose settling even after velocity has reached zero.
    if(p.stride||p.facing||p.lean)settlePose(p,0,0,0,dt);
    p.moveHeat=Math.max(0,p.moveHeat-dt);
    return;
  }
  accelerate(p,dx,dz,walk,dt);
  p.x+=p.vx*U*dt;p.z+=p.vz*U*dt;
  const wasAir=!p.ground;
  // Horizontal movement on the warehouse floor cannot change elevation.
  if(wasAir||p.y!==0||p.vy!==0){
    const prevY=p.y;
    p.y+=(p.vy-400*dt)*dt*U;
    p.vy-=800*dt;
    let floor=0;
    if(prevY>=lowestTop)for(const b of hulls){
      if(prevY>=b.h-.00001&&circleBox(p.x,p.z,R-.001,b))floor=Math.max(floor,b.h);
    }
    if(p.y<=floor){
      if(!p.ground&&p.vy<-80){
        p.land=.185;
        if(p.weapon!=='knife'){
          const gun=guns[p.weapon];
          p.impact=Math.min(1,p.impact-p.vy*(p.zoom?.0001:gun.land));
          p.land=lerp(gun.recover,gun.lowRecover,p.duck);
        }
        p.landDuration=p.land;
        emit?.('land',p);
      }
      p.y=floor;p.vy=0;p.ground=true;
    }else p.ground=false;
  }
  constrain(p);
  const v=speed(p);
  if(wasAir&&p.ground)p.carry=v>topSpeed(p)?v:0;
  const a=p.airTurn;
  if(a&&wasAir){
    if(v>1){
      const heading=Math.atan2(p.vx,-p.vz),turn=heading-a.heading;
      a.angle+=(turn>Math.PI?turn-2*Math.PI:turn<-Math.PI?turn+2*Math.PI:turn);
      a.heading=heading;
      // Track direction of travel, not the camera. Require a full reversal
      // threshold from the last extremum before opening another leg.
      const leg=a.angle-a.base;
      if(Math.abs(a.peak)<TURN_THRESHOLD||leg*Math.sign(a.peak)>Math.abs(a.peak)){
        a.peak=leg;
      }else if((a.peak-leg)*Math.sign(a.peak)>=TURN_THRESHOLD){
        a.previous=a.peak;
        a.base+=a.peak;
        a.peak=a.angle-a.base;
      }
    }
    a.gain=v-a.start;
    if(p.ground)a.hold=.68;
  }else if(a&&(a.hold-=dt)<=0)p.airTurn=null;
  const rate=clamp(v/MAX,0,1);
  p.bob+=v*U*dt*3.47;
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  settlePose(p,rate,clamp((s*p.vx-c*p.vz)/MAX,-1,1),clamp((c*p.vx+s*p.vz)/MAX,-1,1),dt);
  if(p.ground&&v>119&&p.duck<.1&&!walk){
    p.step+=v*U*dt;if(p.step>=1.68){p.step-=1.68;emit?.('step',p)}
  }
  if(overLimit(v,p))p.moveHeat=.46;else p.moveHeat=Math.max(0,p.moveHeat-dt);
}
export function separate(actors,playerOnly=false){
  const limit=playerOnly?1:actors.length;
  for(let i=0;i<limit;i++)for(let j=i+1;j<actors.length;j++){
    const a=actors[i],b=actors[j];
    if(a.hidden||b.hidden||a.hp<=0||b.hp<=0||Math.abs(a.y-b.y)>1.5)continue;
    const dx=b.x-a.x,dz=b.z-a.z;
    if(Math.abs(dx)>2*R||Math.abs(dz)>2*R)continue;
    const d=hypot(dx,dz);
    if(d>R*2)continue;
    // A bot crossing the rear row yields to a guard still waiting for
    // the lane to open. Otherwise share the separation symmetrically.
    const k=(2*R-d)/(d||1);
    const wa=a.fixed||a.ai?.lane!=null?0:b.fixed||b.ai?.lane!=null?1:.5;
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
  [0,0],[.11,.21],[0,1.27],[.15,2.87],[.20,4.62],
  [-.46,6.27],[-.90,7.76],[-1.61,8.88],[-.80,9.74],[1.49,9.53],
  [2.71,9.75],[2.08,10.28],[2.85,10.37],[4.22,10.03],[4.46,10.23],
  [2.47,10.46],[1.30,10.79],[.47,11.12],[-.92,11.15],[-2.77,10.67],
  [-1.78,10.69],[-1.99,10.81],[-1.61,11.10],[-1.17,11.37],[-2.15,11.22],
  [-2.50,11.28],[-1.45,11.40],[.36,11.24],[2.74,10.38],[3.65,10.29],
  [3.83,10.42]
];
const loopStart=14,loopLength=climbs.length-loopStart;
const recoilStep=i=>climbs[i>=climbs.length?i-loopLength:i];
// Speed at the instant of the shot. Never store movement in the burst penalty.
export function spread(p){
  const v=speed(p),run=overLimit(v,p)?clamp((v-speedLimit(p))/(topSpeed(p)*.95-speedLimit(p)),0,1):0;
  const gun=guns[p.weapon];
  if(p.weapon==='knife')return 0;
  const base=lerp(gun.stand,gun.crouch,p.duck);
  const floor=p.zoom?lerp(lerp(.002,.0015,p.duck),base,clamp(p.focus/FOCUS,0,1)):base;
  // The running/walking and vertical-velocity curves are approximations.
  // Velocity alone determines the movement penalty. The slope is zero
  // at both endpoints, including the instant the stop threshold is crossed.
  const motion=gun.move*run*run*(3-2*run);
  const jump=p.ground?0:gun.jump+lerp(gun.apex||0,gun.takeoff,Math.min(1,Math.sqrt(Math.abs(p.vy)/JUMP_IMPULSE)));
  return Math.min(1,floor+motion+jump+p.impact+p.bloom)+gun.spread;
}
// Optional training reticle. Project the next shot axis into the camera frame,
// accounting for view kick, vertical aim, and the horizontal field of view.
export function sight(p,f){
  const yaw=p.rx-p.camX,pitch=p.pitch+p.ry,cam=p.pitch+p.camY-p.hurt*.003;
  const x=Math.cos(pitch)*Math.sin(yaw),y=Math.sin(pitch),z=Math.cos(pitch)*Math.cos(yaw);
  const scale=f/Math.max(.2,z*Math.cos(cam)+y*Math.sin(cam));
  return [scale*x,scale*(z*Math.sin(cam)-y*Math.cos(cam))];
}
export function fire(p,rng,dt=0,testControl=null){
  if(p.weapon==='knife'||p.draw>0||p.mag<=0||p.cool>1e-7||p.reload>0||p.hp<=0)return null;
  const gun=guns[p.weapon];
  const a=rng()*Math.PI*2,r=rng()*(spread(p)-gun.spread),b=rng()*Math.PI*2,s=rng()*gun.spread;
  const x=Math.cos(a)*r+Math.cos(b)*s,y=Math.sin(a)*r+Math.sin(b)*s;
  // Two independent polar errors on the plane perpendicular to the bore.
  const yaw=p.yaw+p.rx,pitch=p.pitch+p.ry;
  const sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
  const inv=1/Math.sqrt(1+x*x+y*y),forward=cp-y*sp;
  const ray={x:p.x,y:eye(p),z:p.z,dx:(sy*forward+cy*x)*inv,dy:(sp+cp*y)*inv,dz:(-cy*forward+sy*x)*inv};
  // A control hit uses the same physical ray but consumes no shot state.
  if(testControl){
    const control=testControl(ray);
    if(control){ray.control=control;return ray}
  }
  if(!p.infinite)p.mag--;
  // Decay the recoil phase only during a pause in fire. Reversing strafe
  // with the trigger down must never restart the sequence.
  if(p.weapon!=='ak'){
    const sniper=p.weapon==='awp',usp=p.weapon==='usp';
    p.startX=p.rx;p.startY=p.ry;
    // Map the data's impulse to the game's own camera spring.
    const angle=gun.angle?(rng()*2-1)*gun.angle*DEG:0;
    const kick=((p.zoom?25:gun.kick)+(gun.variance?(rng()*2-1)*(p.zoom?2:gun.variance):0))*.04*DEG;
    p.goalX=p.rx+Math.sin(angle)*kick;p.goalY=p.ry+Math.cos(angle)*kick;
    p.bloom=Math.min(1,p.bloom+gun.fire);
    p.seq++;p.phase=p.seq;p.cool=guns[p.weapon].interval-dt;
    p.idle=0;p.kick=sniper?1.48:usp?.56:1;p.flash=usp?0:.045;
    if(sniper){p.rescope=p.mag?p.zoom:0;setScope(p,0)}
    return ray;
  }
  // After the first magazine loop the lateral section at its rightmost
  // turn. Keep the accumulated kick, timing and spread between cycles.
  const prev=Math.floor(p.phase),fraction=p.phase-prev;
  const a0=climbs[prev],a1=recoilStep(prev+1),a2=recoilStep(prev+2);
  // Recorded shot centers already include the weapon recoil scale.
  p.startX=p.rx;p.startY=p.ry;
  // Scale both axes of the player's AK at the impulse. Recoil recovery,
  // camera follow and shot directions all consume this same displacement.
  const impulse=DEG*(p.id===0?.7:1);
  p.goalX=p.rx+lerp(a1[0]-a0[0],a2[0]-a1[0],fraction)*impulse;
  p.goalY=p.ry+lerp(a1[1]-a0[1],a2[1]-a1[1],fraction)*impulse;
  p.phase+=1;
  if(p.phase>=climbs.length)p.phase-=loopLength;
  p.seq++;
  p.bloom=Math.min(1,p.bloom+gun.fire);
  p.cool=gun.interval-dt;p.idle=0;p.kick=1;p.flash=.042;
  return ray;
}
// Side never modifies damage. The third argument is retained for callers
// using the previous (zone, metres, playerShot, weapon) function signature.
export function damage(zone,d,playerShot=true,weapon='ak'){
  const w=ballistics[weapon];
  return d>=w.range*U?0:armoredHit(w,downrange(w,w.base,d),zone);
}
// The renderer and ray tests share this articulated pose, including crouch, strafe and jump.
export function poseBuffer(){
  const point=()=>[0,0,0],limb=()=>[point(),point(),point()];
  return {head:point(),chest:point(),hip:point(),legs:[limb(),limb()],arms:[limb(),limb()],gun:point()};
}
function joint(out,x,y,z){
  out[0]=x;out[1]=y;out[2]=z;
  return out;
}
// A caller that retains the result gets its own set. Hot, synchronous paths
// supply their own storage so rendering can never mutate a hit test or replay.
export function pose(p,out=poseBuffer()){
  const d=p.duck,st=p.stride,w=Math.sin(p.bob),cos=Math.cos(p.bob);
  const offset=Math.cos(2*p.bob)*.019*st-d*.46,tilt=p.lean*.049;
  joint(out.head,tilt+.029,EYE+.014+offset,-.093-d*.089);
  const chest=joint(out.chest,tilt*.6,1.279+offset,-.015-d*.06);
  const hip=joint(out.hip,0,.904+offset*.79,.019+d*.102);
  for(let i=0;i<2;i++){
    const s=2*i-1,leg=out.legs[i],arm=out.arms[i];
    const thigh=joint(leg[0],.104*s,hip[1],hip[2]);
    const ankle=joint(leg[2],s*.158+w*p.lean*.201*s,.102+(p.ground?Math.max(0,cos*s)*st*.174:.132+s*.092),s*.123-w*p.facing*.288*s-d*.03);
    joint(leg[1],(thigh[0]+ankle[0])*.5+.029*s,(ankle[1]+thigh[1])*.49,(ankle[2]+thigh[2])*.5-.087-.20*d-(ankle[1]-.1)*.64);
    joint(arm[0],s*.195+tilt*.63,1.373+offset,chest[2]+.059*s);
    joint(arm[1],s*(i?.317:.235)+tilt,1.15+offset+(i?0:.031),chest[2]-(i?.13:.259));
    if(p.weapon==='usp')joint(arm[2],tilt+(i?.087:.039),1.404+offset+p.pitch*.395,chest[2]-(i?.401:.441)+p.kick*.026);
    else joint(arm[2],(i?.105:.012)+tilt,1.385+offset+(i?0:.039)+p.pitch*(i?.21:.43),chest[2]-(i?.28:.54)+p.kick*.026);
  }
  const gun=joint(out.gun,tilt+.082,1.475+offset+.29*p.pitch,chest[2]-.296+p.kick*.032);
  if(p.weapon==='usp'){gun[0]=tilt+.076;gun[1]+=p.pitch*.11;gun[2]-=.115}
  return out;
}
const hitPose=poseBuffer();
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
// Measure the camera centre against the posed head, before spread and kick.
// Use signed offsets on the plane normal to the viewing direction.
export function aimError(p,b,scoped=p.zoom){
  const [hx,hy,hz]=pose(b).head,bs=Math.sin(b.yaw),bc=Math.cos(b.yaw);
  const x=b.x-p.x+bc*hx-bs*hz,z=p.z-b.z-bs*hx-bc*hz,y=b.y+hy-eye(p);
  const yaw=p.yaw+(scoped?p.rx:p.camX),pitch=p.pitch+(scoped?p.ry:p.camY-p.hurt*.003);
  const s=Math.sin(yaw),c=Math.cos(yaw),forward=x*s+z*c;
  return {x:Math.round((z*s-x*c)*1000)/10,y:Math.round((Math.sin(pitch)*forward-Math.cos(pitch)*y)*1000)/10};
}
export function hitBody(ray,p,maxT=Infinity,minT=0,measure=false){
  const {dx,dy,dz}=ray,xx=ray.x-p.x,zz=ray.z-p.z;
  if(Math.abs(dx*zz-dz*xx)>.82||xx*xx+zz*zz>(maxT+1)*(maxT+1))return null;
  const s=Math.sin(p.yaw),c=Math.cos(p.yaw);
  const args=[c*xx+s*zz,ray.y-p.y,c*zz-s*xx,c*dx+s*dz,dy,c*dz-s*dx];
  const {head,chest,hip,legs,arms}=pose(p,hitPose);
  let zone='',t=maxT;
  // For a penetrating round intersect each struck shape in reverse too.
  // The second origin is beyond the entire pose even for a vertical shot.
  const far=measure?Math.max(0,-args[0]*args[3]-args[1]*dy-args[2]*args[5])+2.5:0;
  const spans=measure?[]:null;
  function check(part,a,b,r){
    const front=b?capsule(...args,a,b,r):sphere(...args,...a,r);
    if(front<minT||front>=maxT)return;
    if(front<t){zone=part;t=front}
    if(!measure)return;
    const back=[args[0]+far*args[3],args[1]+far*dy,args[2]+far*args[5],-args[3],-dy,-args[5]];
    const end=far-(b?capsule(...back,a,b,r):sphere(...back,...a,r));
    if(end>=front)spans.push([front,Math.min(maxT,end)]);
  }
  check('head',head,null,.1515);
  check('chest',[chest[0],chest[1]+.06,chest[2]],[chest[0],chest[1]-.151,chest[2]],.191);
  check('gut',hip,[hip[0],chest[1]-.238,chest[2]],.168);
  for(const [a,b,c] of arms){
    check('arm',a,b,.086);check('arm',b,c,.074);
  }
  for(const [a,b,c] of legs){
    check('leg',a,b,.104);check('leg',b,c,.089);
    check('leg',c,[c[0],c[1]-.01,c[2]-.11],.082);
  }
  if(!zone)return null;
  if(!measure)return {t,zone};
  // Merge overlaps and exclude air gaps between a hand and the torso.
  let last=t,depth=0;
  for(const [enter,exit] of spans.sort((a,b)=>a[0]-b[0])){
    depth+=Math.max(0,exit-Math.max(enter,last));
    last=Math.max(last,exit);
  }
  return {t,zone,depth};
}
export function trace(ray,targets,openFloor=false){
  const {x,y,z,dx,dy,dz}=ray;
  let hit=rayWorld(x,y,z,dx,dy,dz,null,openFloor);
  for(const p of targets){
    if(p.hidden||p.hp<=0)continue;
    const h=hitBody(ray,p,hit.t);
    if(h)hit={...h,target:p,x:x+dx*h.t,y:y+dy*h.t,z:z+dz*h.t};
  }
  return hit;
}

export function traceBullet(ray,targets,weapon,playerShot=true,openFloor=false,shooter=null){
  const {x,y,z,dx,dy,dz}=ray,profile=ballistics[weapon];
  const layers=[],marks=[],contacts=[];
  const wall=rayWorld(x,y,z,dx,dy,dz,layers,openFloor);
  const boxes=layers.length;
  for(const target of targets){
    if(target===shooter||target.hidden||target.hp<=0)continue;
    let h=hitBody(ray,target,wall.t,0,playerShot);
    // A posed hand can extend into a box. Ignore embedded parts and
    // retest the rest of this pose beyond that box's far face.
    for(let i=0;h&&i<boxes;i++){
      const box=layers[i];
      if(h.t>=box.t&&h.t<box.exit){
        h=hitBody(ray,target,wall.t,box.exit,playerShot);
        i=-1;
      }
    }
    if(h)layers.push({...h,target});
  }
  layers.sort((a,b)=>a.t-b.t);
  const point=(t,object)=>{
    const px=x+dx*t,py=y+dy*t,pz=z+dz*t;
    return {t,x:px,y:py,z:pz,object,normal:object&&surfaceNormal(object,px,py,pz),
      material:object?impactMaterial(object,px,py,pz):'flesh'};
  };
  let raw=profile.base,previous=0,passes=0,end=wall,coverDepth=0;
  for(const layer of layers){
    const {t,target,object,exit}=layer;
    if(t>=wall.t||t>=profile.range*U)break;
    const at=point(t,object);
    // Travel each section once. Keep fractional damage until the final
    // health hit. Apply the same armour and range curve on both sides.
    const next=downrange(profile,raw,t-previous);
    if(next<1){
      // Below the damage threshold in free flight. End the trail before
      // the next object and avoid a false decal or hit indicator.
      const until=previous+500*U*Math.log(1/raw)/Math.log(profile.falloff);
      end=point(until,null);
      break;
    }
    raw=next;
    previous=t;
    if(target){
      Object.assign(at,{target,zone:layer.zone,raw,passes,depth:layer.depth});
      if(passes){
        at.penetratedDamage=armoredHit(profile,raw,layer.zone);
        at.coverDepth=coverDepth;
        at.directDamage=damage(layer.zone,t,playerShot,weapon);
        at.lost=Math.max(0,at.directDamage-at.penetratedDamage);
      }
      if(playerShot||target.id===0||target.friend)contacts.push(at);
      if(!playerShot||passes>=MAX_PASSES){end=at;break}
      raw=through(profile,raw,layer.depth,'flesh');
      if(!raw){end=at;break}
    }else{
      if(passes>=MAX_PASSES||exit>=wall.t){end=at;break}
      const out=point(exit,object);
      raw=through(profile,raw,exit-t,at.material,out.material);
      if(!raw){end=at;break}
      coverDepth+=exit-t;marks.push(at,out);
    }
    passes++;
  }
  if(end.object)marks.push(end);
  return {contacts,end,marks};
}
