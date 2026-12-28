import {horizontalScale} from './view.js';
import {clamp,randomStream,U} from './arena.js';
import {accelerate,eye,steady,STEP} from './physics.js';

// Fixed world coordinates. Turning the camera never moves the other targets.
export const ROUND_MS=30000, BALL_BASE=258, BALL_RECORDS=18;
const lane=3.65;
export const counts=[1,3,5],radii=[.34,.53,.70],sizeNames=['小','中','大'];
export const ballIndex=o=>BALL_BASE+9*+o.ballStop+counts.indexOf(o.ballCount)*3+o.ballSize;
export const ballLabel=o=>o.ballStop?'急停点球':'静态点球';
export const ballPoints=g=>Math.max(0,125*g.stats.hits-25*g.stats.shots);
export const accuracy=g=>g.stats.shots?Math.round(100*g.stats.hits/g.stats.shots)+'%':'—';
export const pace=g=>g.clock?Math.round(60*g.stats.hits/g.clock):0;
export function saveBallScore(g,p){
  const i=ballIndex(g),score=ballPoints(g);
  if(score<=(p.best[i]||0))return false;
  p.best[i]=score;return true;
}
export function ballOptions(o){
  return {ballMode:!!o.ballMode,ballStop:!!o.ballStop,
    ballCount:counts.includes(o.ballCount)?o.ballCount:3,ballSize:[0,1,2].includes(o.ballSize)?o.ballSize:1};
}
function spawn(b){
  // Include the just-hit target in the clearance test. The gap also covers
  // the change of apparent radius at the ends of the lateral lane.
  const gap=2.7*b.r+.52;
  for(;;){
    const x=(b.rng()-.5)*13.8,y=b.center+(b.rng()-.5)*7.3;
    if(b.ticks===0&&Math.hypot(x,y-b.center)<1.3)continue;
    if(b.targets.every(q=>(q.x-x)**2+(q.y-y)**2>gap*gap))return {x,y,z:-12};
  }
}
export function startBalls(g){
  const p=g.player;
  Object.assign(p,{x:0,z:0,yaw:0,pitch:0,draw:0});
  const b=p.balls={targets:[],r:radii[g.ballSize],center:eye(p),rng:randomStream(g.roundSeed^0x481d5),
    ticks:0,streak:0,longest:0,badStop:0,misses:0,last:-1,message:'',hit:false};
  while(b.targets.length<g.ballCount)b.targets.push(spawn(b));
}
export function stepBalls(g){
  const p=g.player,b=p.balls;
  if(g.ballStop){
    // Fixed left/right lane with the same friction, acceleration, speed limit
    // and reversal detector as the AK. No warehouse walls in this drill.
    const s=g.input.s;
    g.trackStop(p,s,0);
    accelerate(p,s,0,false,STEP);
    p.x=clamp(p.x+p.vx*U*STEP,-lane,lane);
    if(Math.abs(p.x)===lane&&p.vx*p.x>0){p.vx=0;g.attempt=null}
    g.recordStop(p);
  }
  g.clock=++b.ticks/1000;
  if(b.ticks>=ROUND_MS)g.finish(true);
}
function stopState(g){
  const a=g.attempt;
  if(!a?.opposite||a.scored)return 0;
  if(!a.reached)return -1;
  if(!steady(g.player)||g.clock-a.ready>.1+1e-9)return -2;
  return 1;
}
// A large flick can leave the entire field outside the camera, especially
// with a single target. Give a direction only while no centre is visible.
export function findBalls(g){
  const p=g.player,b=p.balls;
  const s=Math.sin(p.yaw),c=Math.cos(p.yaw),u=Math.sin(p.pitch),v=Math.cos(p.pitch);
  let closest=Infinity,tip='';
  for(const q of b.targets){
    const x=q.x-p.x,y=q.y-b.center,z=q.z-p.z,forward=s*x-c*z;
    const depth=Math.max(.001,forward*v+y*u);
    const h=(c*x+s*z)/(depth*(g.halfWidth||1)),k=(v*y-u*forward)/(depth*(g.halfHeight||.75));
    if(Math.abs(h)<.97&&k<.82&&k>-.94)return '';
    const d=h*h+k*k;
    if(d<closest){
      closest=d;
      tip=Math.abs(h)>Math.abs(k)?(h<0?'向左':'向右'):(k<0?'向下':'向上');
    }
  }
  return tip+'找球';
}
export function ballTip(g){
  const b=g.player.balls;
  if(g.freeze||g.ended)return '';
  const direction=findBalls(g);
  if(direction)return direction;
  if(!g.ballStop)return !b.hit&&g.clock-b.last<.26?'脱靶':'';
  const state=stopState(g);
  if(state===1)return '停稳  ·  点击';
  if(g.clock-b.last<.32)return b.message;
  if(state===-1)return '减速中';
  if(state===-2)return '已超时  ·  重新横移';
  if(Math.abs(g.player.x)===lane)return g.player.x>0?'按 A 向左移动':'按 D 向右移动';
  return steady(g.player)?'A / D 横移  ·  反向急停':g.player.vx>0?'按 A 急停':'按 D 急停';
}
export function shootBall(g){
  const p=g.player,b=p.balls,k=g.stats;
  k.shots++;
  let valid=true;
  if(g.ballStop){
    g.trackStop(p,g.input.s,0);
    const state=stopState(g);
    if(g.attempt)g.attempt.scored=true;
    valid=state===1;
    if(valid)k.braked++;
    else{
      b.badStop++;
      b.message=state===-1?'开火过早':state===-2?'开火过晚':'需要反向急停';
    }
  }
  // Project the sphere centre onto the actual camera ray. The hit test
  // stays aligned under 4:3 stretch, including off-axis silhouettes.
  const c=Math.cos(p.pitch),dx=Math.sin(p.yaw)*c,dy=Math.sin(p.pitch),dz=-Math.cos(p.yaw)*c;
  const index=valid?b.targets.findIndex(q=>{
    const x=q.x-p.x,y=q.y-eye(p),z=q.z-p.z,d=x*dx+y*dy+z*dz;
    const side=x*Math.cos(p.yaw)+z*Math.sin(p.yaw);
    return d>0&&x*x+y*y+z*z-d*d+(horizontalScale(g.viewMode??0)**2-1)*side*side<=b.r*b.r;
  }):-1;
  b.last=g.clock;b.hit=index>=0;
  if(b.hit){
    k.hits++;
    b.longest=Math.max(b.longest,++b.streak);
    b.targets[index]=spawn(b);
    b.message=g.ballStop?'命中  ·  '+Math.round((g.clock-g.attempt.ready)*1000)+' ms':'';
  }else{
    b.streak=0;
    if(valid){b.misses++;b.message='脱靶'}
  }
  g.emit('ball',b.hit);
}
// Use the live attempt, including its one-click limit, for both HUDs.
export function ballStance(g){
  const state=stopState(g);
  return state===1?'可点击':state===-1?'减速中':state===-2?'已超时':steady(g.player)?'待横移':'移动中';
}
export function ballValues(g,s){
  const hits=g.stats.hits,shots=g.stats.shots,score=ballPoints(g),high=s.best[ballIndex(g)]||0;
  const left=ROUND_MS-g.player.balls.ticks;
  return {hits,shots,score,high,rate:pace(g),accuracy:accuracy(g),
    time:Math.ceil(left/100)/10,remaining:left/ROUND_MS,
    ratio:shots?hits/shots:0,progress:high?Math.min(1,score/high):0};
}
export function ballResult(g){
  const b=g.player.balls;
  return ['命中 '+g.stats.hits+' / '+g.stats.shots+'    命中率 '+accuracy(g)+'    每分钟 '+pace(g),
    '最高连中 '+b.longest+'    脱靶 '+b.misses+(g.ballStop?'    急停失误 '+b.badStop:'')];
}
