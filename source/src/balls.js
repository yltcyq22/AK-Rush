import {horizontalScale} from './view.js';
import {clamp,randomStream,U} from './arena.js';
import {accelerate,eye,steady,speed,STEP} from './physics.js';

// Fixed world coordinates. Turning the camera never moves the other targets.
export const ROUND_MS=30000, BALL_BASE=258, BALL_RECORDS=18;
// The firing line is eight metres into the home half. Local coordinates
// retain a 12 m initial shot and stay clear of the sloping warehouse walls.
export const ballFloor={halfWidth:10.8,halfDepth:6,origin:8};
const {halfWidth,halfDepth}=ballFloor;
export const counts=[1,3,5],radii=[.34,.53,.70],sizeNames=['小','中','大'];
export const ballIndex=o=>BALL_BASE+9*+o.ballStop+counts.indexOf(o.ballCount)*3+o.ballSize;
export const ballLabel=o=>o.ballStop?'急停点球':'静态点球';
export const ballPoints=g=>Math.max(0,125*g.stats.hits-25*g.stats.shots);
export const accuracy=g=>g.stats.shots?Math.round(100*g.stats.hits/g.stats.shots)+'%':'—';
export const pace=g=>g.clock?Math.round(60*g.stats.hits/g.clock):0;
export function saveBallScore(g,p){
  if(g.run===3)return false;
  const i=ballIndex(g),score=ballPoints(g);
  if(score<=(p.best[i]||0))return false;
  p.best[i]=score;return true;
}
export function ballOptions(o){
  return {ballMode:!!o.ballMode,ballStop:!!o.ballStop,
    ballCount:counts.includes(o.ballCount)?o.ballCount:3,ballSize:[0,1,2].includes(o.ballSize)?o.ballSize:1};
}
function spawn(b){
  // Keep targets separate at oblique angles from either end of the floor.
  // Keep the entire sphere above the gallery floor even in static mode.
  const gap=2.7*b.r+.52;
  const gapX=b.free?Math.max(gap,5.95*b.r+.18):gap;
  for(let attempt=0;;attempt++){
    const x=(b.rng()-.5)*13.8;
    const y=b.r+.18+b.rng()*(5.55-b.r);
    if((b.ticks>0||Math.hypot(x,y-b.center)>=1.3)&&b.targets.every(q=>((q.x-x)/gapX)**2+((q.y-y)/gap)**2>1))return {x,y,z:-12};
    if(attempt===63){
      // A dense five-ball layout should never stall the render thread.
      // Choose the widest gap if the initial random candidates all miss.
      let best=null,clearance=0;
      for(let i=0;i<20;i++)for(let j=0;j<9;j++){
        const x=(i/19-.5)*13.8,y=b.r+.18+j*(5.55-b.r)/8;
        if(!b.ticks&&Math.hypot(x,y-b.center)<1.3)continue;
        const space=Math.min(...b.targets.map(q=>((q.x-x)/gapX)**2+((q.y-y)/gap)**2));
        if(space>clearance){best={x,y,z:-12};clearance=space}
      }
      return best;
    }
  }
}
export function startBalls(g){
  const p=g.player;
  Object.assign(p,{x:0,z:0,yaw:0,pitch:0,draw:0});
  const b=p.balls={targets:[],free:g.ballStop,ready:null,slowing:false,timed:0,r:radii[g.ballSize],center:eye(p),rng:randomStream(g.roundSeed^0x481d5),
    ticks:0,streak:0,longest:0,badStop:0,misses:0,early:0,noBrake:0,delaySum:0,last:-1,message:'',hit:false};
  while(b.targets.length<g.ballCount)b.targets.push(spawn(b));
}
export function stepBalls(g){
  const p=g.player,b=p.balls;
  if(g.ballStop){
    // Use the same camera-relative wish vector and ground physics as AK
    // combat. Resolve each floor edge independently to allow sliding.
    const {s,f,walk}=g.input,c=Math.cos(p.yaw),sn=Math.sin(p.yaw);
    const dx=c*s+sn*f,dz=sn*s-c*f;
    const wasMoving=!steady(p),prior=speed(p);
    accelerate(p,dx,dz,walk,STEP);
    const slowed=steady(p);
    p.x=clamp(p.x+p.vx*U*STEP,-halfWidth,halfWidth);
    p.z=clamp(p.z+p.vz*U*STEP,-halfDepth,halfDepth);
    if(Math.abs(p.x)===halfWidth&&p.vx*p.x>0)p.vx=0;
    if(Math.abs(p.z)===halfDepth&&p.vz*p.z>0)p.vz=0;
    // A wall collision alone doesn't earn a stop. An actual brake stays
    // valid while the combined ground speed remains inside the AK gate.
    const pressingEdge=(Math.abs(p.x)===halfWidth&&p.x*dx>0)||(Math.abs(p.z)===halfDepth&&p.z*dz>0);
    b.edge=!slowed&&steady(p);
    if(!slowed)b.ready=null;
    else if(wasMoving){b.ready=b.ticks+1;b.clicked=false}
    if(pressingEdge&&b.ready==null&&speed(p)===0)b.edge=true;
    b.slowing=!steady(p)&&speed(p)<prior-1e-8;
  }
  g.clock=++b.ticks/1000;
  if(g.run!==3&&b.ticks>=ROUND_MS)g.finish(true);
}
function stopState(g){
  const p=g.player,b=p.balls;
  if(!steady(p))return b.slowing?-1:0;
  return b.ready==null?0:1;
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
  if(state===1)return g.clock-b.last<.24&&b.message==='脱靶'?'脱靶  ·  可继续点击':'停稳  ·  点击';
  if(b.edge)return '到达边界  ·  反向移动';
  if(state===-1)return '减速中';
  if(g.clock-b.last<.32&&!b.hit&&b.message==='移动中  ·  等停稳'&&!steady(g.player))return b.message;
  return steady(g.player)?'WASD 移动  ·  停稳后点击':'松键或反向急停';
}
export function shootBall(g){
  const p=g.player,b=p.balls,k=g.stats;
  k.shots++;
  const valid=!g.ballStop||stopState(g)===1;
  if(g.ballStop){
    if(valid){
      k.braked++;
      if(!b.clicked){
        b.delaySum+=b.ticks-b.ready;b.timed++;b.clicked=true;
      }
    }else{
      b.badStop++;
      if(!steady(p)){b.early++;b.message='移动中  ·  等停稳'}
      else{b.noBrake++;b.message='先移动再急停'}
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
    b.message='';
  }else{
    b.streak=0;
    if(valid){b.misses++;b.message='脱靶'}
  }
  g.emit('ball',b.hit);
}
// Both HUDs use the same instantaneous speed check as scoring.
export function ballStance(g){
  const state=stopState(g);
  return state===1?'可点击':state===-1?'减速中':g.player.balls.edge?'边界':steady(g.player)?'待移动':'移动中';
}
export function ballValues(g,s){
  const hits=g.stats.hits,shots=g.stats.shots,score=ballPoints(g),high=s.best[ballIndex(g)]||0;
  if(g.run===3){
    const b=g.player.balls;
    return {hits,shots,score,high:b.longest,rate:pace(g),accuracy:accuracy(g),
      time:g.clock,remaining:0,ratio:shots?hits/shots:0,progress:b.longest?b.streak/b.longest:0};
  }
  const left=ROUND_MS-g.player.balls.ticks;
  return {hits,shots,score,high,rate:pace(g),accuracy:accuracy(g),
    time:Math.ceil(left/100)/10,remaining:left/ROUND_MS,
    ratio:shots?hits/shots:0,progress:high?Math.min(1,score/high):0};
}
// Completed rounds only. Keep ball counters distinct from combat and
// preserve all 18 configurations without retaining individual click data.
export const ballGroup=o=>o.ballStop?'brakeBall':'staticBall';
export const ballSpec=o=>o.ballCount+'_'+o.ballSize;
export function ballRecord(g,unrated=false){
  const {shots,hits,braked}=g.stats,b=g.player.balls;
  if(!g.ended||!shots||(g.run===3?!unrated:b.ticks!==ROUND_MS))return null;
  const m={rounds:1,ballRounds:1,ballPoints:ballPoints(g),ballClicks:shots,ballHits:hits,
    ballPace:pace(g),ballMisses:b.misses,ballPeak:b.longest};
  if(g.ballStop)Object.assign(m,{brakeRounds:1,brakeErrors:b.badStop,brakeHits:hits,
    brakeClicks:shots,brakeValid:braked,brakeDelay:b.delaySum,
    brakeTimed:b.timed,brakeEarly:b.early,brakeMissing:b.noBrake});
  return {mode:ballGroup(g)+'_'+ballSpec(g),m};
}
export function ballResult(g){
  const b=g.player.balls;
  return ['命中 '+g.stats.hits+' / '+g.stats.shots+'    命中率 '+accuracy(g)+'    每分钟 '+pace(g),
    '最高连中 '+b.longest+'    脱靶 '+b.misses+(g.ballStop?'    急停失误 '+b.badStop:'')];
}
