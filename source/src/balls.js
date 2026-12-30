import {horizontalScale} from './view.js';
import {clamp,randomStream,U} from './arena.js';
import {accelerate,eye,steady,speed,overLimit,STEP} from './physics.js';

// Fixed world coordinates. Turning the camera never moves the other targets.
export const ROUND_MS=30000, BALL_BASE=258, BALL_RECORDS=18;
// Local movement bounds. Only the stationary drill offsets the warehouse.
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
  const b=p.balls={targets:[],free:g.ballStop,ready:null,slowing:false,edge:false,clicked:false,timed:0,r:radii[g.ballSize],center:eye(p),rng:randomStream(g.roundSeed^0x481d5),
    ticks:0,streak:0,longest:0,badStop:0,misses:0,early:0,noBrake:0,delaySum:0,last:-1000,message:''};
  while(b.targets.length<g.ballCount)b.targets.push(spawn(b));
}
export function stepBalls(g){
  const p=g.player,b=p.balls;
  if(g.ballStop){
    // Use the same camera-relative wish vector and ground physics as AK
    // combat. Resolve each floor edge independently to allow sliding.
    const {s,f,walk}=g.input,c=Math.cos(p.yaw),sn=Math.sin(p.yaw);
    const dx=c*s+sn*f,dz=sn*s-c*f;
    const prior=speed(p);
    accelerate(p,dx,dz,walk,STEP);
    // Evaluate braking before clipping velocity at the boundary. Only a
    // real crossing of the speed threshold can start a scoring window.
    if(!steady(p))b.ready=null;
    else if(overLimit(prior,p)){b.ready=b.ticks+1;b.clicked=false}
    p.x=clamp(p.x+p.vx*U*STEP,-halfWidth,halfWidth);
    p.z=clamp(p.z+p.vz*U*STEP,-halfDepth,halfDepth);
    const hitX=Math.abs(p.x)===halfWidth&&p.vx*p.x>0;
    const hitZ=Math.abs(p.z)===halfDepth&&p.vz*p.z>0;
    if(hitX)p.vx=0;
    if(hitZ)p.vz=0;
    const now=speed(p);
    b.edge=(hitX||hitZ)&&b.ready==null&&!overLimit(now,p);
    b.slowing=now<prior-1e-8;
  }
  g.clock=++b.ticks/1000;
  if(g.run!==3&&b.ticks>=ROUND_MS)g.finish(true);
}
const READY='可点击',SLOWING='减速中',IDLE='待移动',MOVING='移动中',EDGE='边界';
const MISS='脱靶',EARLY='移动中  ·  等停稳',NO_BRAKE='先移动再急停';
export function ballStance(g){
  const p=g.player,b=p.balls;
  if(!steady(p))return b.slowing?SLOWING:MOVING;
  return b.ready!=null?READY:b.edge?EDGE:IDLE;
}
export const showBallMotion=(g,s)=>g.ballStop&&s.coach&&!s.minimal&&!g.ended&&!g.freeze;
// A large flick can leave the entire field outside the camera, especially
// with a single target. Give a direction only while no centre is visible.
export function findBalls(g){
  const p=g.player,b=p.balls;
  const s=Math.sin(p.yaw),c=Math.cos(p.yaw),u=Math.sin(p.pitch),v=Math.cos(p.pitch);
  let closest=Infinity,tip='';
  for(const q of b.targets){
    const x=q.x-p.x,y=q.y-b.center,z=q.z-p.z,forward=s*x-c*z,side=c*x+s*z;
    const depth=forward*v+y*u,up=v*y-u*forward;
    const w=depth*(g.halfWidth||1),h=depth*(g.halfHeight||.75);
    if(Math.abs(side)<.97*w&&up<.82*h&&up>-.94*h)return '';
    // Behind the camera the projected vertical direction can reverse.
    // Guide by the shortest angular turn, never past a pitch limit.
    const yaw=Math.atan2(side,forward),pitch=Math.atan2(y,Math.hypot(side,forward))-p.pitch;
    const d=yaw*yaw+pitch*pitch;
    if(d<closest){
      closest=d;
      tip=Math.abs(yaw)>Math.abs(pitch)?(yaw<0?'向左':'向右'):(pitch<0?'向下':'向上');
    }
  }
  return tip+'找球';
}
export function ballTip(g){
  if(g.freeze||g.ended)return '';
  const b=g.player.balls,direction=findBalls(g);
  if(direction)return direction;
  const age=b.ticks-b.last;
  if(!g.ballStop)return age<260?b.message:'';
  const state=ballStance(g);
  if(state===READY)return age<240&&b.message===MISS?'脱靶  ·  可继续点击':'停稳  ·  点击';
  if(state===EDGE)return '到达边界  ·  反向移动';
  if(state===SLOWING)return SLOWING;
  if(age<320&&b.message===(state===IDLE?NO_BRAKE:EARLY))return b.message;
  return state===IDLE?'WASD 移动  ·  停稳后点击':'松键或反向急停';
}
// Match the camera-space sphere transforms, including 4:3 stretch.
function hitIndex(p,mode){
  const {r,targets}=p.balls,y0=eye(p),scale=horizontalScale(mode);
  const s=Math.sin(p.yaw),c=Math.cos(p.yaw),u=Math.sin(p.pitch),v=Math.cos(p.pitch);
  let nearest=Infinity,index=-1;
  for(let i=0;i<targets.length;i++){
    const q=targets[i],x=q.x-p.x,y=q.y-y0,z=q.z-p.z;
    const forward=s*x-c*z,side=(c*x+s*z)*scale,up=v*y-u*forward;
    const depth=forward*v+y*u,inside=r*r-side*side-up*up;
    if(depth<=0||inside<0)continue;
    const front=depth-Math.sqrt(inside);
    if(front<nearest){nearest=front;index=i}
  }
  return index;
}
export function shootBall(g){
  const p=g.player,b=p.balls,k=g.stats;
  k.shots++;b.last=b.ticks;
  if(g.ballStop){
    const state=ballStance(g);
    if(state!==READY){
      b.badStop++;b.streak=0;
      if(state===MOVING||state===SLOWING){b.early++;b.message=EARLY}
      else{b.noBrake++;b.message=NO_BRAKE}
      g.emit('ball',false);return;
    }
    k.braked++;
    if(!b.clicked){
      b.delaySum+=b.ticks-b.ready;b.timed++;b.clicked=true;
    }
  }
  const index=hitIndex(p,g.viewMode??0);
  if(index>=0){
    k.hits++;b.longest=Math.max(b.longest,++b.streak);
    b.targets[index]=spawn(b);b.message='';
  }else{
    b.streak=0;b.misses++;b.message=MISS;
  }
  g.emit('ball',index>=0);
}
// Cache formatted counters between 50 ms updates. Clicks and new rounds
// refresh immediately. The renderer owns the cache, never the saved match.
export function ballValues(g,s,last){
  const b=g.player.balls,{hits,shots}=g.stats,tick=Math.floor(b.ticks/50);
  if(last?.source===b&&last.tick===tick&&last.shots===shots&&last.ended===g.ended)return last;
  const free=g.run===3,score=ballPoints(g),high=free?b.longest:s.best[ballIndex(g)]||0;
  const left=ROUND_MS-b.ticks;
  return {source:b,tick,ended:g.ended,hits,shots,score,high,rate:pace(g),accuracy:accuracy(g),
    time:free?g.clock:Math.ceil(left/100)/10,remaining:free?0:left/ROUND_MS,
    ratio:shots?hits/shots:0,progress:high?Math.min(1,(free?b.streak:score)/high):0};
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
