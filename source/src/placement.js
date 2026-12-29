import {angle,dist,randomStream} from './arena.js';

export const MAX_TARGETS=10;
export const placementCount=n=>Number.isInteger(n)&&n>=1&&n<=MAX_TARGETS?n:5;
// The player faces +Z at the control wall, so positive X is screen left.
// Square extent and front plane are shared with the actual bullet test.
export const panels=[-1,1].map(delta=>({delta,x:-delta*.61,y:1.64,z:14.59,size:.86}));
export function panelHit(ray){
  if(ray.dz<=0)return;
  for(const {x,y,z,size,delta} of panels){
    const t=(z-ray.z)/ray.dz;
    if(t<=0)continue;
    const u=ray.x+ray.dx*t,v=ray.y+ray.dy*t;
    if(Math.abs(u-x)<=size/2&&Math.abs(v-y)<=size/2)
      return {t,x:u,y:v,z,delta,normal:[0,0,-1],material:'metal'};
  }
}
export const placementGoal=n=>[30,100].includes(n)?n:0;
export const placementPace=g=>g.clock>=.001?Math.round(60*g.stats.kills/g.clock):0;
export const progress=g=>g.stats.kills+(g.goal?' / '+g.goal:'')+' 杀';
export const placementLine=g=>g.count+' 人   ·   '+progress(g)+'   ·   爆头 '+g.stats.hs+'   ·   '+placementPace(g)+' 杀/分';
export const placementResult=g=>{
  const {hits,shots,kills,hs}=g.stats;
  const rate=(a,b)=>b?Math.round(100*a/b)+'%':'—';
  return '命中率 '+rate(hits,shots)+'   ·   爆头率 '+rate(hs,kills)+'   ·   '+placementPace(g)+' 杀/分';
};

// Sample in front of the firing line. Measure apparent body widths from
// the current player position, including while strafing. Do not move live
// targets or allow a replacement on top of the just-cleared sightline.
function place(g,i,linked=true){
  const p=g.player,rng=g.placementRandom,old=g.bots[i];
  let best,score=-Infinity;
  const crowded=g.count>6;
  // A candidate search takes place at one instant. Compute each live
  // silhouette only once, relative to the player's current position.
  const oldAngle=old?.placed?angle(p,old):null;
  const live=[];
  for(const b of g.bots)if(b.hp)live.push({b,a:angle(p,b),half:.36/dist(p,b)});
  for(let j=0;j<(crowded?192:96);j++){
    const z=p.z-(7.6+rng()*(p.z+13.35-7.6));
    const width=.74*(p.z-z);
    const lo=Math.max(-10.1,p.x-width),hi=Math.min(10.1,p.x+width);
    const q={x:lo+(hi-lo)*rng(),z},a=angle(p,q),r=dist(p,q);
    let gap=oldAngle==null?1:Math.abs(oldAngle-a)-(crowded?.09:.147);
    const half=.36/r;
    for(let k=0;k<live.length&&gap>score;k++){
      const other=live[k],distance=dist(other.b,q);
      if(distance<1){gap=-Infinity;break}
      gap=Math.min(gap,Math.abs(other.a-a)-other.half-half-(crowded?.024:.055),(distance-1.45)/10);
    }
    if(gap>score){score=gap;best=q}
    if(score>=0)break;
  }
  if(!best){
    // Even if the RNG repeatedly draws the same position, there are
    // more separated candidates along this row than targets.
    for(let k=-10;k<=10;k+=2){
      const q={x:k,z:-8};
      if(g.bots.every(b=>!b.hp||dist(q,b)>=1)){best=q;break}
    }
  }
  const b=g.makeGuard(best,0,1,i);b.placed=true;
  b.yaw=angle(b,p);
  g.bots[i]=b;
  if(linked)g.actors[i+1]=b;
}
export function startPlacement(g){
  Object.assign(g.player,{x:0,z:12.2,yaw:0,pitch:0,range:true});
  g.origin={x:0,z:12.2};
  g.placementRandom=randomStream(g.roundSeed^0x518da246);
  g.drill={pending:0};
  for(let i=0;i<g.count;i++)place(g,i,false);
  g.player.rangeCount=g.count;
}
export function placementDown(g,b){
  b.hidden=true;
  b.returnAt=g.clock+.145;
  if(!g.drill.pending)g.drill.nextRefill=b.returnAt;
  g.drill.pending++;
}
export function updatePlacement(g){
  if(g.player.panelTime>0)g.player.panelTime-=.001;
  const d=g.drill;
  if(!d.pending||g.clock<d.nextRefill)return;
  d.nextRefill=Infinity;
  for(let i=0;i<g.count;i++){
    const b=g.bots[i];
    if(b.returnAt==null)continue;
    if(g.clock<b.returnAt){d.nextRefill=Math.min(d.nextRefill,b.returnAt);continue}
    delete b.returnAt;
    g.drill.pending--;
    if(!g.goal||g.stats.kills+g.bots.filter(bot=>bot.hp>0).length<g.goal)place(g,i);
  }
}

// Change the capacity in place. Prefer dropping a pending/empty slot so
// reducing the count between a kill and its replacement keeps live marks.
export function resizePlacement(g,delta){
  if(g.practice!==5||g.ended||g.freeze||Math.abs(delta)!==1)return false;
  return changeSlots(g,delta);
}
// Apply once on resume. The pause screen is only a snapshot on Metal.
// During countdown only this settings path may resize the line-up.
export function resumePlacement(g,n){
  if(g.practice!==5||g.ended||n==null)return;
  const wanted=placementCount(n);
  if(wanted!==g.count){
    g.drill.messageUntil=0;
    g.player.panelTime=0;
  }
  while(g.count!==wanted){
    if(!changeSlots(g,Math.sign(wanted-g.count),false))return;
  }
}
function changeSlots(g,delta,notify=true){
  const count=g.count+delta;
  if(count<1||count>MAX_TARGETS)return false;
  const slots=g.bots;
  g.count=g.player.rangeCount=count;
  if(delta>0){
    if(!g.goal||g.stats.kills+slots.filter(b=>b.hp>0).length<g.goal)place(g,count-1);
    else{
      // The configured capacity may exceed remaining kills in 30/100.
      const empty=g.makeGuard(g.origin,0,1,count-1);
      empty.hp=0;empty.hidden=true;slots.push(empty);g.actors.push(empty);
    }
  }else{
    let i=slots.findIndex(b=>!b.hp&&b.returnAt==null);
    if(i<0)i=slots.findIndex(b=>!b.hp);
    if(i<0)i=count;
    if(slots[i].returnAt!=null)g.drill.pending--;
    const last=slots.pop();g.actors.pop();
    if(i<count){
      last.id=i+1;last.name=slots[i].name;
      slots[i]=g.actors[i+1]=last;
    }
  }
  if(notify)g.emit('placementCount',count);
  return true;
}
