import {drillCount,survivalLevel,practiceName} from './drillOptions.js';
import {prepareCoach} from './adaptive.js';
import {positionMixed} from './mixed.js';
import {resetGhost,finishGhost} from './ghost.js';
import {advanceExercise,finishExercise,validLayout} from './scenarios.js';
import {specialStart,replenish,cleanSlice} from './tactics.js';
import {sampleVision,engagementShot,engagementDown} from './engagement.js';
import {placementCount,placementGoal,placementDown,panelHit,resizePlacement} from './placement.js';
import {seriesMode} from './series.js';
import {ballIndex,ballOptions,startBalls,shootBall,stepBalls} from './balls.js';
import {nextBlock} from './plan.js';
import {randomStream,angle,wrap,dist,hypot,clamp,canSee,movingSight,isFree,pathFree,entries,searchSpots,findPath,spawn,starts,opponents,MAX,R,FIRST_EDGE,FIRST_FACE,OUTER} from './arena.js';
import {beginBrake,initRound,sideStep,resolveStop,scoreBrake,intended,trackFlick,flickShot} from './analysis.js';
import {guardSight,strafeGuard,courseCheckpoint,courseFire,guardDown,courseDamage,reviewCourseDeath} from './course.js';
import {ReplayTape} from './replay.js';
import {History,contactLead,lostContact,checkPreaim,startPractice,updatePractice,practiceShot,requestTrade,describeDeath,aimError} from './practice.js';
import {SprayReview,transferRecord} from './training.js';
import {flashHistory,checkLock,flashOpacity,makeDrill,drillStart,updateDrill,patrols} from './flash.js';
import {zoomScale,focusStep,setScope,person,STEP,fire,reload,move,brake,updateGun,updateHitFeedback,speed,separate,steady,speedLimit,overLimit,eye,trace,traceBullet,damage,guns,equip,SLASH} from './physics.js';
export const FREEZE_TICKS=Math.round(3/STEP);
export const difficulties=[
  {name:'热身',delay:.72,pace:1.2,base:.61,slope:.019,burst:2,head:.075,tracking:.29,move:.63},
  {name:'标准',delay:.44,pace:.92,base:.35,slope:.014,burst:3,head:.155,tracking:.19,move:.49},
  {name:'挑战',delay:.268,pace:.64,base:.17,slope:.009,burst:4,head:.24,tracking:.105,move:.36}
];
// Both hosts sample held keys only after stepping up to the event.
export function readMovement(i,held){
  i.s=+held.has('KeyD')- +held.has('KeyA');
  i.f=+held.has('KeyW')- +held.has('KeyS');
  i.walk=held.has('ShiftLeft')||held.has('ShiftRight');
  i.duck=held.has('KeyC')||held.has('ControlLeft')||held.has('ControlRight');
}
export const AUTO_RELOAD_IDLE=.15;
export const weaponKeys=['Digit1','Digit2','Digit3','KeyQ'];
function practiceCount(mode,options){
  switch(mode){
    case 2:return [4,5,6].includes(options.preaimCount)?options.preaimCount:4;
    case 3:return 4;
    case 5:return placementCount(options.placementCount);
    case 7:case 8:case 9:case 10:return drillCount(options,mode);
    case 12:return options.layout.length;
    default:return 1;
  }
}
export function emptyInput(){return {f:0,s:0,walk:false,duck:false,jump:false,shoot:false,pressedAt:null,tap:false,reload:false}}
const makeStats=()=>({kills:0,hs:0,shots:0,hits:0,openHits:0,wallHits:0,wallKills:0,killTime:0,first:0,good:0,moving:0,braked:0,dmg:0,taken:0,flashes:0,dodges:0,covered:0});
// Search only on the first low-health contact. Path and occlusion are
// checked against the last observed position, never a hidden player.
function escapePoint(b,p,t){
  const yaw=angle(b,p);
  for(const radius of [.8,1.5,2.3,3.2]){
    for(const offset of [1.57,-1.57,2.14,-2.14,1.04,-1.04,2.76,-2.76]){
      const dir=yaw+offset*b.ai.side;
      const q={x:b.x+radius*Math.sin(dir),z:b.z-radius*Math.cos(dir)};
      if(!isFree(q.x,q.z,R+.04)||canSee(q,eye(b),p,eye(p))||!pathFree(b,q,R+.01))continue;
      return {...q,until:t+.38+radius*.22};
    }
  }
  return null;
}
function pickSide(rng){return rng()>.5?1:-1}
function gaussian(rng){return Math.sqrt(-2*Math.log(1-rng()))*Math.cos(rng()*Math.PI*2)}
function botState(b,i,route,lane,wait,initial,level,rng){
  const ai={slot:i,route,lane,wait,midPeek:i===2,holdTo:0,wake:i===2?initial:initial*difficulties[level].pace,plan:[],replan:0,search:i,fail:0,anchor:{x:b.x,z:b.z},check:.51,contact:false,seen:-100,remember:null,look:0,ready:initial+.8,shots:0,aimX:0,aimY:0,aimZ:0,nextAim:0,side:pickSide(rng),dirX:0,dirZ:0,duck:false,alert:false,pushed:0,goal:null};
  ai.check=ai.wake+.51;
  return ai;
}
export class Match {
  constructor(emit=()=>{},seed=Date.now()){
    this.practice=0;this.tape=new ReplayTape();this.history=new History();this.emit=emit;this.seeds=randomStream(seed);this.behavior=0;this.headOnly=false;this.level=1;this.count=5;this.primary='ak';this.secondary='deagle';this.startPistol=false;this.resetSession();this.reset();
  }
  configure(options){
    this.noGuide=!!options.noGuide;
    const balls=ballOptions(options),aim=balls.ballMode;
    const ballChange=aim!==!!this.ballMode||aim&&ballIndex(this)!==ballIndex(balls);
    Object.assign(this,balls);
    const drill=!aim&&!!options.flashMode;
    const practice=!aim&&!drill&&([1,2,3,4,5,6,7,8,9,10,11].includes(options.practice)||options.practice===12&&validLayout(options.layout))?options.practice:0;
    const special=!aim&&!practice&&!drill&&[1,2].includes(options.duelType)?options.duelType:0;
    this.layout=practice===12?options.layout:null;
    const loop=drill&&!!options.loopFlash,advanced=drill&&!loop&&!!options.advancedFlash,burst=practice===1&&!!options.stopBurst;
    const stopSide=practice===1&&[1,-1].includes(options.stopSide)?options.stopSide:0;
    const prep=[0,1,2,3].includes(options.prep)?options.prep:3;
    const primary=aim||burst?'ak':practice===4?'awp':options.primary==='awp'?'awp':'ak';
    const fixedGun=aim||loop||burst||practice===4;
    const secondary=!fixedGun&&options.secondary==='usp'?'usp':'deagle';
    const startPistol=!fixedGun&&options.startPistol===true;
    const side=options.flashSide===-1?-1:1,random=!!options.flashRandom;
    const goal=practice===5?placementGoal(options.placementGoal):0;
    const classicFlash=drill&&!!options.classicFlash;
    const flashFive=drill&&!loop&&!classicFlash&&!options.mixedStart;
    let count=[3,4,5].includes(options.count)?options.count:5;
    if(aim||loop)count=0;
    else if(drill)count=flashFive?5:1;
    else if(practice)count=practiceCount(practice,options);
    else if(special===2)count=3;
    const level=special===2?0:[0,1,2].includes(options.level)?options.level:1;
    const behavior=drill||practice||special?0:[1,2].includes(options.behavior)?options.behavior:0;
    const headOnly=!special&&!aim&&!!options.headOnly;
    const run=special===2||practice===12?0:seriesMode(options);
    const changed=this.flashFive!==flashFive||this.classicFlash!==classicFlash||this.duelType!==special||this.goal!==goal||this.run!==run||ballChange||!!this.loopFlash!==loop||!!this.advanced!==advanced||!!this.burst!==burst||this.stopSide!==stopSide||this.practice!==practice||!!this.flashMode!==drill||(drill&&(side!==this.flashSide||random!==this.flashRandom))||this.headOnly!==headOnly||this.behavior!==behavior||(!drill&&special!==1&&this.count!==count)||this.primary!==primary||this.secondary!==secondary||this.startPistol!==startPistol||this.level!==level;
    if(aim){this.aspect=null;this.viewMode=options.viewMode===0?0:1}
    this.goal=goal;this.run=run;this.practice=practice;this.flashMode=drill;this.flashSide=side;this.flashRandom=random;
    this.headOnly=headOnly;this.behavior=behavior;
    this.flashFive=flashFive;this.classicFlash=classicFlash;
    this.loopFlash=loop;this.advanced=advanced;this.burst=burst;this.stopSide=stopSide;
    this.duelType=special;
    if(!this.advanced&&special!==1||changed)this.count=count;
    this.prep=prep;this.primary=primary;this.secondary=secondary;this.startPistol=startPistol;this.level=level;
    this.splitTiming=!!options.frameGraph;
    this.setInfinite(!!options.infinite);
    return changed;
  }
  setInfinite(enabled){
    if(this.duelType===1)enabled=false;
    this.infinite=enabled;
    const p=this.player;
    if(!p||p.infinite===enabled)return;
    p.infinite=enabled;
    if(!enabled)return;
    p.reload=0;
    if(p.weapon!=='knife')p.mag=guns[p.weapon].size;
    for(const name of Object.keys(p.holster))p.holster[name].mag=guns[name].size;
  }
  get openingGun(){return this.startPistol?this.secondary:this.primary}
  get transferGun(){return this.drill?.used||this.openingGun}
  get scopeIndex(){return 204+this.level+3*+this.headOnly}
  get recordIndex(){
    if(this.ballMode)return ballIndex(this);
    if(this.practice===4)return this.scopeIndex+(this.flick?.scoped===false?6:0);
    if(this.burst)return 216+this.level+3*+this.headOnly;
    if(this.practice===3)return transferRecord(this,this.transferGun);
    if(this.practice)return 156+this.level+3*(+(this.primary==='awp')+2*(+this.headOnly+2*(this.practice-1)));
    if(this.flashMode)return (this.flashFive?282:108)+this.level+3*(+(this.primary==='awp')+2*(+this.headOnly+2*(+this.flashRandom+2*+(this.flashSide>0))));
    return this.level+3*(5-this.count)+(this.primary==='awp'?9:0)+18*(this.behavior+3*Number(this.headOnly))}
  get scoredSeconds(){
    if(this.loopFlash)return this.clock;
    if(this.practice===4)return this.flick?.exposed==null?0:Math.max(0,this.clock-this.flick.exposed);
    if(this.flashFive){const start=this.duel?.firstPop??this.duel?.pop;return start==null?0:Math.max(0,this.clock-start)}
    if(this.duel?.previous)return Math.max(0,this.clock-this.duel.previous.pop);
    return this.duel?.pop!=null?Math.max(0,this.clock-this.duel.pop):this.clock;
  }
  get clearTitle(){return this.duelType===1?'残局获胜':this.practice===2?(this.drill?.single?'本侧完成':'往返清点完成'):this.loopFlash?'连续回拉完成':this.burst?'急停连射完成':this.practice===4?(this.flick?.scoped?'开镜命中':'盲狙命中'):this.duel&&!this.duel.real?'识破干扰':this.practice?practiceName(this.practice,this.count)+'完成':this.duel?'背闪击杀':['三','四','五'][this.count-3]+'杀清场'}
  get ranked(){return !this.plan?.coach&&!this.duelType&&!this.exercise&&this.practice<5&&this.run!==3&&!this.ballMode&&!this.retrying&&!this.loopFlash&&!this.advanced&&this.practice!==2}
  settlePlacement(){
    if(this.practice!==5||this.goal||this.ended||this.freeze)return false;
    this.finish(true);return true;
  }
  settleBalls(){
    if(this.run!==3||!this.ballMode||this.ended||this.freeze)return false;
    this.finish(true);return true;
  }
  get prepTicks(){return (this.prep??3)*1000}
  get canRetrySegment(){
    return this.practice===2&&(this.ended?(!this.win||!!this.drill?.single):!!(this.freeze&&this.previousRound?.course));
  }
  get canRetry(){return this.canRetrySegment||!!this.checkpoint&&(this.ended||this.freeze>0)}
  rewind(){
    if(!this.canRetry)return false;
    if(this.canRetrySegment){
      this.segment=this.ended?courseCheckpoint(this):this.previousRound.course;
      this.reset(true);return true;
    }
    if(this.plan?.coach&&this.freeze&&this.previousRound)this.level=this.plan.coach.current=this.previousRound.level;
    this.tape.reset();this.history.restore(this,this.checkpoint);
    // Restore the fight, but keep any live preferences changed since the
    // snapshot. The setters leave unchanged magazines and timers intact.
    this.setInfinite(this.infinite);
    this.preserveWeaponTimers=true;
    this.restHint=false;this.retrying=true;this.ended=this.win=this.pinned=false;this.after=0;
    resetGhost(this,this.checkpoint.ghost);
    this.review=new SprayReview();this.summary=this.death=null;
    this.input=emptyInput();this.freeze=this.prepTicks;this.freezeMax=this.freeze;
    this.emit('reset');return true;
  }
  resetSession(){
    this.exercise=null;this.plan=this.planBase=null;
    // A fresh session can start with a manual reroll from the native
    // pause menu. Don't bank the abandoned session's stats as wave one.
    this.stats=makeStats();
    this.checkpoint=this.previousRound=null;
    this.session={...makeStats(),bestWave:0,bestRun:0,rounds:0,wins:0,streak:0,top:0,best:Infinity};
  }
  reset(repeat=false){
    // Save a failed leg before clearing the old roster. The previous
    // round is accessible only during automatic preparation, never across
    // book questions, plan blocks or manual rerolls.
    const course=repeat==='auto'&&this.ended&&this.canRetrySegment&&this.exercise?.kind!=='book'
      ?courseCheckpoint(this):null;
    const before=this.plan?.i,lastLevel=this.level;
    advanceExercise(this,repeat);
    if(this.plan&&this.plan.left<=0&&!this.segment&&(repeat!==true||this.plan.done)){
      nextBlock(this);repeat=false;
    }
    prepareCoach(this,repeat,before);
    // Carry over only after a completed, successful wave. T, Y and B,
    // menu changes and an abandoned run always break the chain.
    // Partial endless attempts are still part of this session. Save once
    // before a manual reroll, never on retry or after finish() counted it.
    if(this.run===3&&!this.ended&&!this.retrying&&(repeat===true||repeat==='manual')){
      for(const k in this.stats)this.session[k]+=this.stats[k];
    }
    const next=this.ended&&(repeat==='auto'||repeat===false)&&this.session.rounds>0;
    const carry=next&&this.run===3&&!this.ballMode&&this.win&&!this.retrying;
    const health=carry?this.player.hp:100;
    this.priorKills=carry?this.priorKills+this.stats.kills:0;
    this.wave=carry?this.wave+1:1;
    const rapid=next&&this.run>0&&!(this.run===3&&this.ballMode);
    if(rapid&&this.run===2)repeat=true;
    if(this.run===3&&!this.ballMode&&!this.segment){
      this.session.bestWave=Math.max(this.session.bestWave,this.wave);
    }
    // Switch the actual lane, not just the random seed. A repeat keeps
    // both the seed and the original lane even after a return-side retry.
    const lastSide=this.drill?.home??this.drill?.side;
    const rotate=(this.practice===1||this.practice===2||this.practice>=6)&&lastSide&&
      (repeat==='manual'||rapid&&this.run!==2);
    const previousSide=this.sideOverride;
    if(repeat!==true)this.sideOverride=rotate?-lastSide:0;
    // Do not let shots, time spent in a duel or retries reroll the next start.
    // Book entries can change the mode, bot identities and even team
    // size. A checkpoint from a different question cannot be restored.
    if(repeat!=='auto'||this.exercise?.kind==='book')this.checkpoint=null;
    this.preserveWeaponTimers=false;
    this.field=this.ally=null;initRound(this);this.lastLead=null;this.tape.reset();this.history.start();this.retrying=false;this.drill=null;this.guards=null;
    const replay=this.freeze>0&&repeat===true&&this.previousRound;
    this.previousRound=repeat==='auto'?{level:lastLevel,seed:this.roundSeed,central:this.central,skip:this.skipStart,side:previousSide,course}:null;
    if(replay){
      if(this.plan?.coach)this.level=this.plan.coach.current=replay.level;
      this.roundSeed=replay.seed;this.central=replay.central;this.skipStart=replay.skip;this.sideOverride=replay.side;
    }else if(repeat!==true||this.roundSeed==null){
      this.roundSeed=(this.seeds()*4294967296)>>>0;
      // A manual T always changes marks, even before completing round one.
      // Keep the excluded mark with the seed so Y replays the same draw.
      this.skipStart=repeat==='manual'?(this.startIndex??-1):-1;
      this.central=repeat!=='manual'&&!this.session.rounds;
    }
    if(this.exercise)Object.assign(this,this.exercise.current.start);
    if(this.stopSide)this.sideOverride=this.stopSide;
    const rng=randomStream(this.roundSeed);
    this.rng=randomStream(this.roundSeed^0x719ac3);
    this.peekRandom=randomStream(this.roundSeed^0x173211);
    this.aiRandom=randomStream(this.roundSeed^0x96ab8f);
    this.botRandom=randomStream(this.roundSeed^0x9cb471);
    this.review=new SprayReview();this.summary=null;this.pinned=false;
    this.lastKill=0;this.pierce=null;this.lastBrake=null;
    this.loopResults=[];this.duel=null;this.death=null;this.contacts=[];this.patrol=this.flashMode?patrols[+(this.flashSide>0)]:searchSpots;
    this.home=this.flashMode?{x:5.48*this.flashSide,z:10.9}:spawn;
    this.freeze=rapid?0:this.prepTicks;this.freezeMax=this.freeze;
    this.clock=0;this.ended=false;this.win=false;this.after=0;this.stats=makeStats();
    if(this.practice!==2)resetGhost(this);
    this.lastShot=null;this.attempt=null;this.lastEnemy=null;this.lastNoise=null;this.noiseTime=-10;this.quietShot=null;
    const skip=this.skipStart;
    let mark=this.central?0:Math.floor(rng()*(starts.length-(skip>=0?1:0)));
    if(skip>=0&&mark>=skip)mark++;
    if(this.flashMode)mark=drillStart(this.flashSide,rng,this.central,skip);
    this.startIndex=mark;
    const start=starts[mark];
    this.player=person(0,'YOU',start.x,start.z,start.yaw,this.primary,this.secondary);this.player.pitch=start.pitch;
    this.player.infinite=!!this.infinite;this.player.hp=health;
    this.lanes=[Infinity,Infinity];this.origin={x:start.x,z:start.z};
    this.peekX=start.x;this.peekZ=start.z;
    const side=pickSide(rng);
    specialStart(this,rng);
    // Both outside guards and the centre always play. Rotate the fourth
    // position between sides. HUD IDs remain consecutive for every count.
    const flashes=[];
    if(this.flashMode){
      this.duel=makeDrill(this,rng);this.player.half=this.flashSide;
      this.count=this.loopFlash?0:this.flashFive?5:this.duel.type==='double'?2:1;
      flashes.push(this.duel);
      for(let i=1;i<this.count;i++){
        const prior=flashes[i-1];
        const next=makeDrill(this,rng,prior.idx,i);
        // A double schedules a fast second real flash, never a sixth bot.
        if(this.flashFive&&(prior.type==='double'||i===4&&next.type==='double')){
          next.type='normal';next.real=true;
        }
        prior.next=next;flashes.push(next);
      }
    }
    if(this.ballMode){
      startBalls(this);this.bots=[];this.actors=[this.player];this.input=emptyInput();this.emit('reset');return;
    }
    const slots=this.duelType===1?(this.count===1?[side>0?4:0]:this.count===2?[0,4]:[0,2,4]):this.practice===2||this.practice>=5?[]:this.practice?(this.practice===3?[0,1,3,4]:[2]):this.flashMode?Array(this.count).fill(this.flashSide===1?4:0):this.count===5?[0,1,2,3,4]:this.count===3?[0,2,4]:side>0?[0,2,3,4]:[0,1,2,4];
    this.bots=slots.map((i,index)=>{
      // Still draw the random mark. Keep guards, route jitter and timing RNG
      // independent of whether this particular sightline needs extra cover.
      const laneStarts=opponents[i],pick=Math.floor(rng()*laneStarts.length);
      const waiting=this.behavior!==2;
      const coverLeft=i===1&&(start.x<1||(waiting&&start===starts[1]));
      const coverRight=i===3&&waiting&&start===starts[4];
      const {x,z,yaw}=laneStarts[coverLeft?1:coverRight?0:pick];
      const via=entries[i].slice(2);
      const reinforcement=i===1||i===3;
      const b=person(index+1,['KILO','ECHO','NOVA','ONIX','RIFT'][i],x,z,yaw);
      const route=via.map(([x,z])=>{
        const a=(i===2?side:1)*x+rng()*.56-.28,b=z+rng()*.5-.25;
        return isFree(a,b,.49)?{x:a,z:b}:{x,z};
      });
      // The middle bot exits behind the waiting pair instead of pushing
      // another bot out of cover in the now shorter run-up.
      if(i===2)route.unshift({x:side*.4,z:-12.78},{x:side*4.76,z:-12.78});
      if((i===1||i===3)&&rng()<.38){
        const s=Math.sign(x);
        route.splice(1,2,{x:s*4.64,z:-.68},{x:-s*4.64,z:-.68},{x:-s*4.8,z:4.76});
        for(let n=4;n<route.length;n++)route[n].x*=-1;
      }
      const initial=i===2?.83+rng()*.28:.13+rng()*.76;
      const lane=reinforcement?(x<0?0:1):null;
      // Preserve the reaction window for both the inner and outer marks.
      const wait=reinforcement?.16+rng()*.11+(Math.abs(x)-2.5)/5.46:0;
      b.ai=botState(b,i,route,lane,wait,initial,this.level,rng);
      if(this.duel){
        const d=flashes[index];
        if(this.flashFive)b.name=['KILO','ECHO','NOVA','ONIX','RIFT'][index];
        Object.assign(b,{...d.spawn,half:d.side,hidden:true});
        Object.assign(b.ai,{wake:0,search:0,anchor:{...d.spawn},route:[...d.path,{x:6.82*d.side,z:-4.2},{x:6.82*d.side,z:5.5}],check:Infinity});
      }
      return b;
    });
    if(this.practice)startPractice(this,rng);
    if(this.exercise?.current?.opts?.mixedStart)positionMixed(this);
    // Stash the actual primary after any mode-specific ammunition limits.
    if(this.startPistol){equip(this.player,this.secondary);this.player.draw=0}
    this.field=this.ally?[...this.bots,this.ally]:null;
    this.actors=[this.player,...(this.field||this.bots)];this.input=emptyInput();this.emit('reset');
  }
  makeGuard(q,side,leg,i){
    const name=['NOVA','KILO','ECHO','ONIX','RIFT','VEGA','LUX','AXIS','ION','VOLT'][i];
    const b=person(i+1,name,q.x,q.z,angle(q,{x:side*1.6,z:leg*10.9728}));
    b.half=side;b.fixed=true;b.sample={seen:null,ms:null,direct:false,adjust:0,error:null};
    b.ai=botState(b,0,[],null,0,0,this.level,this.aiRandom);
    return b;
  }
  browseReview(delta){
    if(!this.ended||!this.summary)return;
    if(this.ghost){
      const n=this.summary.total,next=this.review.index+delta;
      if(this.ghostPage){this.ghostPage=false;delta=(delta>0?0:n-1)-this.review.index}
      else if(next<0||next>=n){this.ghostPage=true;this.pinned=true;this.emit('review');return}
    }else if(this.summary.total<=1)return;
    this.pinned=true;
    this.summary=this.review.result(delta);
    this.emit('review');
  }
  splitReview(delta){
    if(!this.ended||this.ghostPage||!this.summary||!this.review.changeSplit(delta))return;
    this.pinned=true;
    this.summary=this.review.result();
    this.emit('review');
  }
  nextExit(){
    const current=this.duel;
    if(!current?.next||this.stats.kills!==current.index+1)return;
    current.killMS=Math.round((this.clock-current.pop)*1000);
    const next=current.next;delete current.next;
    next.previous=current;next.firstPop=current.firstPop??current.pop;
    next.cast=this.clock+.4+next.delay*.3;
    if(this.flashFive&&current.type!=='double')next.cast=Math.max(this.clock+.65+next.delay*.47,current.pop+current.blind+.2);
    this.duel=next;
  }
  finish(win,headFinish=false){
    if(this.ended)return;
    this.player.rescope=0;
    resolveStop(this,true);
    if(win&&this.practice===9)win=cleanSlice(this.drill);
    if(win&&this.practice===10)win=!!(this.drill.allyAt!=null&&!this.drill.early&&this.drill.join!=null);
    if(this.duel&&!this.loopFlash){
      const d=this.duel;
      if(win&&d.pop!=null)d.killMS=Math.round((this.clock-d.pop)*1000);
      win=!!(win&&flashHistory(d).every(q=>!q.real||q.dodged));
    }
    if(this.death&&this.practice===2)reviewCourseDeath(this);
    this.summary=this.review.result();this.win=win;this.ended=true;this.after=0;
    finishExercise(this,win);
    if(!this.retrying&&!this.death)this.checkpoint=null;
    if(this.death&&(this.practice===2||this.practice>=6)){
      this.tape.seal(this);
    }else if(this.death&&!this.retrying){this.checkpoint=this.history.before(this.clock);this.tape.seal(this)}
    finishGhost(this);
    if(this.plan&&!this.retrying){
      this.plan.rounds++;if(win)this.plan.wins++;
      if(!this.plan.left&&this.plan.i===this.plan.slots.length-1){this.plan.done=true;this.pinned=true}
    }
    if(this.retrying){this.emit('end',win,headFinish);return}
    const s=this.session;s.rounds++;
    if(this.run===3&&!this.ballMode){
      s.bestWave=Math.max(s.bestWave,this.wave);
      s.bestRun=Math.max(s.bestRun,this.priorKills+this.stats.kills);
    }
    if(this.practice===4&&win){
      const k=this.flick.scoped?'scopedBest':'blindBest';
      s[k]=Math.min(s[k]??Infinity,this.scoredSeconds);
    }
    if(win){
      s.wins++;s.streak++;s.top=Math.max(s.streak,s.top);
      if(this.practice===3){
        const records=s.transferBest??={};
        const gun=this.transferGun;
        records[gun]=Math.min(records[gun]??Infinity,this.scoredSeconds);
        s.best=records[this.openingGun]??Infinity;
      }else if(this.ranked)s.best=Math.min(s.best,this.scoredSeconds);
    }
    else s.streak=0;
    for(const k in this.stats)s[k]+=this.stats[k];
    this.emit('end',win,headFinish);
  }
  makeNoise(p){
    this.lastNoise={x:p.x,z:p.z};this.noiseTime=this.clock;
  }
  movementEvent=(type,p)=>{
    if(p.id===0)this.makeNoise(p);
    this.emit(type,p);
  }
  trackStop(p,x,z){
    if(!p.ground){this.attempt=null;return}
    const v=speed(p);
    if(overLimit(v,p)){
      const dot=(p.vx*x+p.vz*z)/(v*Math.max(hypot(x,z),1));
      if(dot<-.62&&!this.attempt?.reached){
        if(!this.attempt||!this.attempt.opposite){
          this.attempt={opposite:true,start:this.clock,at:v};beginBrake(this,this.attempt,p);
        }
      }else if(dot>.13)this.attempt=null;
      else if(this.attempt?.opposite&&!this.attempt.reached&&this.clock-this.attempt.start<.008){
        // An incidental key tap followed by coasting is a release, not a brake.
        this.attempt.opposite=false;
        if(this.attempt.early){
          this.attempt.early.opposite=false;
          if(this.practice===1){
            if(this.attempt.lateral)this.metrics.stops=(this.metrics.stops||0)+1;
          }else if(this.lastBrake===this.attempt.early)this.lastBrake=null;
          if(this.attempt.scored&&this.practice!==1)this.stats.moving--;
        }
      }
      else if(!this.attempt||this.attempt.reached)this.attempt={opposite:false,start:this.clock,at:v};
    }
  }
  scopeGate(p){
    // Recheck the *same* reversal when zoom changes the speed gate. A
    // completed shot keeps its original limit, even during auto unzoom.
    const a=this.attempt;
    if(!a||a.scored)return;
    if(a.reached&&!steady(p)){
      a.reached=false;a.ready=a.elapsed=a.until=undefined;
    }else if(!a.reached&&steady(p))this.recordStop(p,this.clock);
  }
  recordStop(p,at=this.clock+STEP){
    const a=this.attempt;
    if(!a)return;
    if(!a.reached&&steady(p)&&(a.limit==null||speed(p)<=a.limit+1e-8)){
      if(a.opposite){this.tape.markEvent(at,p,null,true);this.tracePath?.mark('stop',p,at)}
      a.reached=true;a.ready=at;a.elapsed=Math.round((a.ready-a.start)*1000);a.until=a.ready+.51;
      if(a.early){
        // Resolve early clicks against when the stop actually happened, including
        // a change of keys after firing. Do not guess using the full-speed case.
        a.early.offset=Math.round((a.early.time-a.ready)*1000);
        if(a.opposite)this.lastBrake=a.early;
        this.emit('accuracy',a.early);
      }
    }
    if((a.reached&&this.clock>a.until)||(!a.reached&&this.clock-a.start>.55))this.attempt=null;
  }
  scope(){
    const p=this.player;
    if(this.loopFlash||p.weapon!=='awp'||p.draw||p.reload||this.ended||p.hp<=0)return;
    if(p.cool>0){p.rescope=p.rescope?0:1;return}
    this.preserveWeaponTimers=false;
    setScope(p,(p.zoom+1)%3);
    this.scopeGate(p);
    if(this.flick){
      this.flick.scope=p.zoom?this.clock-(this.freeze||0)/1000:null;
      if(!p.zoom)this.flick.entered=null;
    }
    this.emit('zoom',p);
  }
  weaponKey(code){
    const p=this.player;
    // A lethal flick ends the trial on the fire event. Still accept the
    // follow-through switch, without reopening shooting or the result.
    if(this.ballMode||this.loopFlash||this.burst||p.hp<=0)return;
    if(this.ended&&!(this.flick&&this.win))return;
    const weapon=code==='KeyQ'?p.previous:code==='Digit3'?'knife':code==='Digit2'?p.secondary:code==='Digit1'?p.primary:null;
    if(!weapon||p.weapon===weapon||this.flick&&weapon!=='knife'&&weapon!=='awp')return;
    const interrupted=p.reload>0;
    this.attempt=null;
    this.preserveWeaponTimers=false;
    equip(p,weapon);
    if(this.flick&&!this.ended)this.flick.scope=this.flick.entered=null;
    this.input.reload=this.input.shoot=this.input.tap=false;
    this.input.pressedAt=null;
    this.emit('equip',p,weapon,interrupted);
  }
  swing(){
    if(this.loopFlash)return;
    const p=this.player;
    if(this.practice||this.headOnly||this.freeze||this.ended||p.weapon!=='knife'||p.draw>0||p.slash>0||!p.hp)return;
    p.hand=-p.hand;p.slash=SLASH;p.strike=true;
    this.emit('swing',p);
  }
  knifeContact(){
    const p=this.player;
    p.strike=false;
    // Short fan at the contact frame. Each ray stops at the first wall.
    // A swing can hit at most one opponent, even when two overlap.
    for(const [a,b] of [[0,0],[0,-.18],[-.14,-.12],[.14,-.12],[-.29,-.14],[.29,-.14]]){
      const yaw=p.yaw+a,pitch=p.pitch+b;
      const hit=trace({x:p.x,y:eye(p),z:p.z,dx:Math.sin(yaw)*Math.cos(pitch),dy:Math.sin(pitch),dz:-Math.cos(yaw)*Math.cos(pitch)},this.bots);
      if(!hit.target||hit.t>1.32)continue;
      const foe=hit.target;
      foe.hp=Math.max(0,foe.hp-40);foe.headHit=false;foe.hurt=1;foe.tag=.24;foe.ai.wake=0;
      this.stats.dmg+=40;
      this.emit('hit',p,foe,'knife',40);
      if(foe.hp===0){
        requestTrade(this,foe);this.stats.kills++;this.recordKill();this.emit('kill',p,foe,'knife');this.nextExit();
        if(this.duelType!==2&&this.stats.kills>=this.bots.length)this.finish(true);
      }
      return;
    }
  }
  triggerDown(){
    const p=this.player;
    if(this.ended||p.hp<=0)return;
    if(this.practice===2&&(this.drill.turn||!this.drill.left))return;
    if(this.ballMode){
      if(!this.input.shoot&&!this.freeze)shootBall(this);
      this.input.shoot=true;return;
    }
    if(!this.input.shoot)this.input.pressedAt=this.clock-this.freeze*STEP;
    this.input.shoot=true;
    if(this.freeze||p.draw>0)return;
    if(p.weapon==='knife'){this.swing();return}
    if(p.reload>0||p.cool>1e-7)return;
    if(!p.mag){this.emit('empty',p);return}
    // A reversal and a click can share a 1 ms input step. Observe the
    // new keys before the immediate ray, without advancing physics twice.
    if(overLimit(speed(p),p)){
      const c=Math.cos(p.yaw),s=Math.sin(p.yaw),i=this.input;
      this.trackStop(p,c*i.s+s*i.f,s*i.s-c*i.f);
    }
    this.shoot(p);
  }
  stepTargets(dt){
    // In the range, targets never fire, move, reload or play a death
    // animation. Advance only their short-lived damage feedback.
    if(!(this.drill.feedbackLeft>0))return;
    this.drill.feedbackLeft-=dt;
    for(const b of this.bots)if(b.tag>0||b.hurt>0)updateHitFeedback(b,dt);
  }
  recordKill(){
    if(this.duelType===2){
      const p=this.player;
      p.hp=Math.min(100,p.hp+12);
      if(!p.infinite&&this.stats.kills%3===0){
        const gun=p.weapon===p.primary?p:p.holster[p.primary];
        if(gun)gun.reserve=Math.min(guns[p.primary].spares,gun.reserve+1);
      }
    }
    if(this.run===3&&!this.retrying){
      this.player.hp=Math.min(100,this.player.hp+25);
      this.session.bestRun=Math.max(this.session.bestRun,this.priorKills+this.stats.kills);
    }
    this.stats.killTime+=this.scoredSeconds-this.lastKill;
    this.lastKill=this.scoredSeconds;
  }
  shoot(p,dt=0,afterStep=false){
    if(this.freeze||this.ended||this.loopFlash)return;
    const isUser=p===this.player,first=p.weapon!=='ak'||p.seq===0;
    const recover=p.land>=p.focus&&p.land?'落地恢复':p.focus?'开镜恢复':'';
    const remaining=recover?Math.ceil(Math.max(p.land,p.focus)*1000-1e-8):0;
    // AWP fire() exits zoom. Capture the movement gate before that changes.
    const ok=isUser&&steady(p);
    const scoped=isUser&&p.weapon==='awp'&&p.zoom;
    const limit=scoped?speedLimit(p):null;
    if(isUser&&this.practice===2){
      if(this.drill.turn||!this.drill.left||p.reload>0)return;
      checkPreaim(this);
    }
    if(isUser&&this.duel)checkLock(this);
    const aim=scoped?{zoom:p.zoom,yaw:p.yaw+p.rx,pitch:p.pitch+p.ry}:null;
    // The final input packet can move an opponent into the scope. Sample
    // that cone before the AWP cycles, even between simulation ticks.
    if(isUser&&(!this.practice||this.practice===2||this.practice>=6))for(const b of this.bots){
      if(this.practice>=6)sampleVision(this,b);
      if(!b.hidden&&b.hp>0&&(b.fixed?guardSight(p,b):movingSight(p,eye(p),b,eye(b),b)))this.observe(b);
    }
    if(isUser&&this.flick)trackFlick(this,this.clock,true);
    const range=isUser&&this.practice===5;
    const seed=range?this.rng.state?.():null;
    const ray=fire(p,isUser?this.rng:this.botRandom,dt,range?panelHit:null);
    if(!ray)return;
    if(ray.control){
      const control=ray.control;
      // Keep the next training shot reproducible, even at a +/- limit.
      if(seed!=null)this.rng=randomStream(seed);
      this.input.shoot=this.input.tap=false;this.input.pressedAt=null;
      p.flash=.042;
      const changed=resizePlacement(this,control.delta);
      p.panelPulse=control.delta;p.panelTime=.19;
      this.drill.message=changed?'同屏目标  '+this.count+' 人':control.delta>0?'最多 10 人':'最少 1 人';
      this.drill.messageUntil=this.clock+1.15;
      this.emit('shot',p,{...control,end:control,marks:[]},ray,0);
      return;
    }
    // A held trigger can reach this path while reloading. Only a real
    // shot may contribute a movement fault to the death review.
    if(isUser&&this.practice===2)courseFire(this);
    const {contacts:all,end,marks}=traceBullet(ray,isUser?this.bots:this.actors,p.weapon,isUser,this.practice===5,p);
    const contacts=this.headOnly?all.filter(h=>h.zone==='head'):all;
    const shotTime=this.clock+(afterStep?STEP:0);
    if(isUser)this.tracePath?.mark('shot',p,shotTime);
    if(!this.practice||this.practice===2||this.practice>=6)this.tape.markEvent(this.clock,p,isUser?null:end);
    if(isUser&&this.practice>=6)engagementShot(this,contacts,shotTime,scoped);
    if(isUser&&this.practice===3){
      const used=this.drill.used;
      this.drill.used=used&&used!==p.weapon?'mixed':p.weapon;
    }
    const landed=contacts.length>0;
    if(isUser&&this.flick)flickShot(this,scoped,landed);
    const s=this.stats;
    if(isUser){
      if(p.weapon==='usp')this.quietShot={x:p.x,z:p.z,time:this.clock};
      else this.makeNoise(p);
      s.shots++;
      const stop=this.attempt,prior=this.lastShot;
      const newStop=stop&&!stop.scored&&stop.reached;
      if(first){
        s.first++;if(contacts.length)s.openHits++;
        if(ok&&!recover)s.good++;
      }
      const time=shotTime;
      const offset=stop?.reached?Math.round((time-stop.ready)*1000):null;
      this.lastShot={time,offset,aim,recover,remaining,v:speed(p),ok,ground:p.ground,crouched:p.duck===1,opposite:!!stop?.opposite,ms:stop?.elapsed||0,moved:p.moveHeat>0,bullet:p.seq};
      if(this.practice===1)this.drill.damageUntil=0;
      if(this.practice)practiceShot(this,this.lastShot,first,contacts);
      const b=this.practice&&this.practice!==2&&this.practice<6?null:intended(this,all,p.yaw+p.rx,p.pitch+p.ry);
      if(b){
        const entry=this.contacts[b.id];
        if(entry&&entry.fire==null&&entry.last===this.clock){
          entry.fire=this.clock;entry.shot=this.lastShot;entry.error=aimError(p,b,scoped);
          const down=this.input.shoot?this.input.pressedAt:null;
          // A first click in the same 1 ms step as visibility cannot be
          // ordered reliably. Never label it prefire without an earlier press.
          entry.prefire=down!=null&&down<entry.first;
          entry.sameTick=!entry.prefire&&entry.fire===entry.first;
          const m=this.metrics;
          if(!entry.prefire){
            const range=dist(p,b)<15?'near':'far';
            m[range]=(m[range]||0)+1;
            if(contacts.some(h=>h.target===b))m[range+'Hits']=(m[range+'Hits']||0)+1;
            // Compare actual turn to the current target bearing. A target
            // crossing the reticle by itself is not a mouse overshoot.
            const turn=wrap(p.yaw-entry.yaw),need=wrap(angle(p,b)-entry.yaw);
            if(Math.abs(turn)>.026&&turn*need>0&&Math.abs(need)>.026){
              const key=Math.abs(entry.error.x)<=14?'onAim':turn*entry.error.x>0?'overAim':'underAim';
              m.aimTurns=(m.aimTurns||0)+1;m[key]=(m[key]||0)+1;
            }
          }
          if(entry.prefire)m.prefires=(m.prefires||0)+1;
          else if(entry.sameTick)m.sameTick=(m.sameTick||0)+1;
          else{
            m.reactions=(m.reactions||0)+1;
            m.reactionMS=(m.reactionMS||0)+Math.round((entry.fire-entry.first)*1000);
          }
        }
      }
      const braking=stop&&!stop.scored&&stop.opposite&&(this.practice!==1||stop.lateral);
      if(stop&&!stop.scored){
        stop.scored=true;
        if(!stop.reached){stop.early=this.lastShot;stop.limit=limit}
        if(braking){
          // Use the shot axis before random spread. Include solid cover
          // and the head-only rule. Never change the actual bullet.
          if(stop.side){
            const yaw=p.yaw+p.rx,pitch=p.pitch+p.ry,v=Math.cos(pitch);
            const center=trace({x:ray.x,y:ray.y,z:ray.z,dx:Math.sin(yaw)*v,dy:Math.sin(pitch),dz:-Math.cos(yaw)*v},this.bots,this.practice===5);
            stop.centered=!!center.target&&(!this.headOnly||center.zone==='head');
          }
          s.moving++;
          if(ok&&offset!=null&&offset>=0&&offset<=100&&!recover&&!this.lastShot.stopError)s.braked++;
          this.lastBrake=this.lastShot;
          if(stop.reached)scoreBrake(this,this.lastShot,landed,stop);
          else{stop.hit=landed;this.pendingStop=stop}
        }
      }
      // A release, stationary shot or W/S reversal is a failed drill
      // attempt. Do not manufacture a direction or count every spray bullet.
      if(this.practice===1&&!this.lastShot.followUp&&!braking){
        s.moving++;this.metrics.stops=(this.metrics.stops||0)+1;
      }
      if(this.practice!==2&&this.practice<5)this.review.add(p,ray,contacts.length>0,contacts[0]?.target.id||0);
      // Two accurate shots may straddle a fresh strafe and brake. Report that
      // first settled shot once even when the AK burst has not reset.
      if((this.practice===1&&!this.lastShot.followUp)||newStop||first||prior?.ok!==ok||prior?.ground!==p.ground||prior?.recover!==recover)this.emit('accuracy',this.lastShot);
    }
    // Count an accurate shot once even if it hits more than one opponent.
    if(isUser&&contacts.length)s.hits++;
    // One impact cue per bullet when a head is hit. Still record every victim.
    let helmet=null;
    for(const hit of contacts){
      const foe=hit.target;
      const dealt=hit.dealt=hit.penetratedDamage??damage(hit.zone,hit.t,isUser,p.weapon);
      foe.hp=Math.max(0,foe.hp-dealt);foe.hurt=1;
      foe.tagScale=guns[p.weapon].tag[foe.tag>0?1:0];foe.tag=.24;
      if(range)this.drill.feedbackLeft=foe.tag;
      if(isUser){
        foe.headHit=hit.zone==='head'&&dealt>0;
        if(foe.headHit&&(!helmet||helmet.target.hp>0&&foe.hp===0))helmet=hit;
        s.dmg+=dealt;
        if(this.practice===1){
          this.drill.damage=dealt;
          this.drill.damageUntil=shotTime+.72;
        }
        if(hit.passes){
          s.wallHits++;if(!foe.hp)s.wallKills++;
          this.pierce={coverDepth:hit.coverDepth,lost:hit.lost,dealt,passes:hit.passes};
        }
        foe.ai.wake=0;foe.ai.lane=null;
        if(foe.hp<=0){
          if(this.practice===2||!this.practice&&!this.flashMode)this.lastLead=foe.name+'  ·  '+contactLead(this,foe);
          if(this.practice===2)guardDown(this,foe);
          if(this.practice===5)placementDown(this,foe);
          if(this.practice>=6)engagementDown(this,foe,shotTime);
          s.kills++;this.recordKill();if(hit.zone==='head')s.hs++;
          requestTrade(this,foe);
          if(this.practice===3&&s.kills<this.count){
            this.drill.active=s.kills;this.drill.next=this.clock+[.085,.06,.035][this.level];
          }
        }
      }else if(foe.friend){
        if(!foe.hp)this.drill.allyDown=shotTime;
      }else{
        s.taken+=dealt;this.lastEnemy=p;
        if(this.practice===2)courseDamage(this,p,hit,dealt);
        if(!foe.hp){
          this.death=describeDeath(this,p,hit.zone);
        }
      }
    }
    const firstHit=contacts[0]||end;
    this.emit('shot',p,{...firstHit,end,marks,helmet},ray,firstHit.dealt||0);
    for(const hit of contacts){
      const {target,zone,dealt,passes}=hit;
      if(helmet&&hit!==helmet)hit.secondary=true;
      if(!target.friend)this.emit('hit',p,target,zone,dealt,passes,hit);
      if(target.hp<=0)this.emit('kill',p,target,zone,passes,hit.secondary);
    }
    if(isUser&&this.duel?.next&&this.stats.kills)this.nextExit();
    if(contacts.length&&(isUser?(this.practice===5?this.goal>0&&s.kills>=this.goal:this.duelType!==2&&this.practice!==2&&s.kills>=this.bots.length):this.player.hp<=0)){
      if(this.burst&&this.lastShot.burstHead)this.drill.passed=true;
      this.finish(isUser&&(this.practice!==1||this.drill.passed),helmet?.target.hp===0);
    }
    // Resolve the final shot (including collateral kills) before testing
    // exhaustion. A knife is still a valid fallback outside head-only mode.
    if(isUser&&!this.ended&&!p.infinite&&!p.mag&&!p.reserve&&(this.headOnly||this.practice)&&!(this.practice===2&&!this.drill.left&&(this.drill.single||this.drill.leg===-1))){
      if(this.burst||this.practice===4){this.finish(false);return}
      const spare=p.holster[p.weapon===p.secondary?p.primary:p.secondary];
      if(!spare?.mag&&!spare?.reserve){
        if(this.practice===2)this.metrics.ammoFail=1;
        this.finish(false);
      }
    }
  }
  step(){
    const dt=STEP;
    if(this.input.shoot&&this.input.pressedAt==null)this.input.pressedAt=this.clock-this.freeze*STEP;
    if(this.freeze>0){
      // Keep view input and held keys. One-off actions during the freeze
      // do not get queued into the first live frame.
      this.input.jump=this.input.tap=this.input.reload=false;
      // Preserve an untouched death checkpoint. New draws and scope
      // changes, including fresh segment retries, use normal prep time.
      if(!this.preserveWeaponTimers){
        if(this.player.draw>0)this.player.draw=Math.max(0,this.player.draw-dt);
        focusStep(this.player,dt);
      }
      if(--this.freeze%1000===0)this.emit('countdown',this.freeze/1000);
      return;
    }
    if(this.ended){
      if(this.tape.playing){this.tape.advance(this,dt);return}
      if(this.pinned){
        if(this.flick&&this.player.draw>0)updateGun(this.player,dt);
        return;
      }
      this.after+=dt;
      if(this.practice===5){updateGun(this.player,dt);this.stepTargets(dt)}
      else for(const p of this.actors){if(p.hp<=0)p.dead+=dt;updateGun(p,dt)}
      return;
    }
    if(this.plan&&this.plan.left>0&&!this.retrying)this.plan.left--;
    if(this.ballMode){stepBalls(this);return}
    // The free range has no kill quota. Finish at the plan boundary.
    if(this.practice===5&&this.plan&&!this.plan.left){this.finish(true);return}
    if((!this.practice&&!this.retrying||this.practice===2||this.practice>=6)&&!this.loopFlash){
      if(!this.practice&&this.clock+1e-9>=this.history.at)this.history.take(this);
      if(this.clock+1e-9>=this.tape.next)this.tape.take(this);
    }
    const p=this.player,i=this.input;
    if(this.checkpoint&&!this.retrying)this.checkpoint=null;
    const wasZoom=p.zoom;
    const oldCool=p.cool;
    updateGun(p,dt);
    if(wasZoom!==p.zoom)this.scopeGate(p);
    let dx=0,dz=0;
    if(i.s||i.f){
      const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
      dx=c*i.s+s*i.f;dz=s*i.s-c*i.f;
    }
    this.trackStop(p,dx,dz);
    move(p,dx,dz,i.walk,i.duck,i.jump,dt,this.movementEvent);
    this.recordStop(p);
    if(!this.practice||this.practice===1||this.practice>=5){sideStep(this,p);if(this.pendingStop)resolveStop(this)}
    if(this.practice){
      updatePractice(this);if(this.ended)return;
      if(this.flick){
        if(p.zoom&&!wasZoom)this.flick.scope=this.clock+dt;
        trackFlick(this,this.clock+STEP);
      }
    }
    else if(this.duel){updateDrill(this);if(this.ended)return}
    else if(p.z<FIRST_FACE-4||(!this.bots[0].hp&&!this.bots[this.bots.length-1].hp)){
      // If both guards are eliminated, or the player has pushed into the
      // field, there is no reason for the reinforcements to keep waiting.
      for(let n=0;n<2;n++)if(this.lanes[n]===Infinity)this.lanes[n]=this.clock;
    }else if(Math.abs(p.x)>=FIRST_EDGE){
      const flank=p.x<0?0:1,side=flank?1:-1;
      // A wide or rear spawn may begin beyond the central box. Require
      // actual movement into a visible side lane past the player's own cover.
      if(this.lanes[flank]===Infinity&&(this.peekX!==p.x||this.peekZ!==p.z)){
        this.peekX=p.x;this.peekZ=p.z;
        const rear=p.z>OUTER.z+OUTER.d/2&&Math.abs(Math.abs(p.x)-OUTER.x)<OUTER.w/2;
        const opened=Math.abs(this.origin.x)<FIRST_EDGE||side*(p.x-this.origin.x)>.30||this.origin.z-p.z>.30||this.origin.z>OUTER.z;
        if(!rear&&opened&&
            (canSee(p,eye(p),{x:side*5.8,z:0},1.45)||canSee(p,eye(p),{x:side*10.8,z:0},1.45))){
          this.lanes[flank]=this.clock;
        }
      }
    }
    if(p.weapon==='knife'){
      if(p.strike&&p.slash<=SLASH-.118)this.knifeContact();
      if(i.shoot||i.tap)this.swing();
    }else if(!p.draw){
      if((i.reload||p.mag===0&&p.idle>AUTO_RELOAD_IDLE)&&reload(p)){
        if(this.flick)this.flick.scope=this.flick.entered=null;
        this.emit('reload',p);
      }
      if(((i.shoot&&p.weapon==='ak')||i.tap)&&p.cool<=0){
        if(p.mag>0)this.shoot(p,i.shoot&&oldCool>0?dt-oldCool:0,true);
        else if(i.tap&&!p.reload)this.emit('empty',p);
      }
    }
    i.jump=false;i.reload=false;i.tap=false;
    if(!this.ended){
      const stamp=this.splitTiming?this.stamp?.():0;
      if(this.practice===5)this.stepTargets(dt);
      else for(const b of this.bots){
        const cool=b.cool;
        updateGun(b,dt);
        if(b.hp<=0){b.dead+=dt;if(this.duelType===2&&b.dead>=.65)replenish(this,b);continue}
        if(!this.practice||this.practice===2||this.practice>=6&&!b.peeking)this.think(b,cool);
        if(this.ended)break;
      }
      if(stamp)this.aiCost=(this.aiCost||0)+this.stamp()-stamp;
      // Pre-aim guards have non-overlapping sweeps. Resolve the player only.
      if(this.practice!==5)separate(this.actors,this.practice===2||this.practice>=6);
      if(p.weapon!=='knife'&&!p.mag&&!p.reserve&&p.idle>1.48&&!this.ended){
        const side=p.weapon!==p.secondary,next=p.holster[side?p.secondary:p.primary];
        this.weaponKey(next&&(next.mag||next.reserve)?(side?'Digit2':'Digit1'):'Digit3');
      }
    }
    if(!this.ended){this.tracePath?.tick(this);this.clock+=dt}
  }
  // Use the active projection, including 4:3 stretch and either AWP zoom.
  inView(b,ox=0,oz=0){
    const p=this.player;
    const x=b.x+ox-p.x,z=p.z-(b.z+oz),y=eye(b)-eye(p);
    const yaw=p.yaw+(p.zoom?p.rx:p.camX),pitch=p.pitch+(p.zoom?p.ry:p.camY-p.hurt*.003);
    const s=Math.sin(yaw),c=Math.cos(yaw),lateral=x*c-z*s,forward=x*s+z*c;
    const u=Math.sin(pitch),v=Math.cos(pitch),depth=forward*v+y*u;
    if(depth<=0)return false;
    const scale=zoomScale(p)/depth,dx=lateral*scale,dy=(y*v-forward*u)*scale;
    if(p.zoom){
      const ratio=this.aspect||16/9;
      return Math.hypot(dx*ratio/(this.halfWidth||1),dy/(this.halfHeight||.75))<=.93*Math.min(ratio,1);
    }
    return Math.abs(dx)<=(this.halfWidth||1)&&Math.abs(dy)<=(this.halfHeight||.75);
  }
  trackLook(){
    if(this.practice>=6)for(const b of this.bots)sampleVision(this,b);
    if(this.practice===2&&!this.freeze&&!this.ended)checkPreaim(this);
    if(this.flick&&!this.freeze&&!this.ended)trackFlick(this,this.clock);
  }
  observe(b){
    const t=this.clock;
    if((this.duel?.blind&&flashOpacity(this.duel,t)>=.95)||!this.inView(b))return;
    let sight=this.contacts[b.id];
    if(!sight||lostContact(t,sight.last))sight=this.contacts[b.id]={initial:sight?.initial??t,first:t,fire:null,yaw:this.player.yaw};
    sight.last=t;
  }
  think(b,oldCool){
    if(b.hidden)return;
    const a=b.ai,t=this.clock,rng=this.aiRandom;
    const p=this.ally?.hp&&!this.drill.early&&b.allyVisible?this.ally:this.player;
    if(this.ally&&a.target!==p.id){a.target=p.id;a.contact=false;a.seen=-100;a.nextAim=0}
    const k=difficulties[this.duelType===2?survivalLevel(this.stats.kills):this.level];
    const hold=this.behavior===2||this.practice===2||this.practice>=6,push=this.behavior===1;
    if(this.duel?.phase==='peek'){
      const duel=this.duel;
      if(duel.visibleAt!=null&&movingSight(b,eye(b),p,eye(p)))this.observe(b);
      const wp=duel.path[0];
      const len=dist(b,wp);
      if(len<.22||t-duel.pop>1.78||
        (duel.visibleAt!=null&&t-duel.visibleAt>.165)){
        duel.phase='fight';a.check=t+.62;a.wake=0;
        a.route=a.route.slice(1);
      }else{
        b.yaw=angle(b,p);
        move(b,(wp.x-b.x)/len,(wp.z-b.z)/len,false,false,false,STEP,this.movementEvent);
        return;
      }
    }
    // A waiting enemy may already be in the player's view. The player's
    // reaction clock is independent of the AI's wake-up delay.
    if((a.lane!==null||t<a.wake||t<a.trade?.at)&&movingSight(p,eye(p),b,eye(b),b))this.observe(b);
    if(a.lane!==null&&!hold){
      // The two far corner guards are independent. Only the second pair
      // waits for the player's first exposure to its lane. The opposite
      // lane can flank once a duel has started, even if it wasn't peeked.
      const open=Math.min(this.lanes[a.lane],this.lanes[1-a.lane]+1.95);
      if(t<open+a.wait)return;
      a.lane=null;a.wake=t;a.check=t+.55;
    }
    if(a.trade){
      if(t<a.trade.at)return;
      if(t>=a.trade.until)a.trade=null;
    }
    if(t<a.wake)return;
    const d=dist(p,b), dt=STEP;
    // Floor-level obstacles are solid from the ground up, so a blocked
    // eye ray also blocks the lower chest. Keep both probes at elevation.
    const inSight=p===this.ally||(b.fixed?guardSight(p,b):movingSight(b,eye(b),p,eye(p)))||
      ((p.y>0||b.y>0)&&canSee(b,eye(b),p,eye(p)-.31));
    if(inSight&&p===this.player)this.observe(b);
    const quiet=this.quietShot;
    const nearShot=quiet&&quiet.time>this.noiseTime&&t-quiet.time<3.3&&dist(quiet,b)<12;
    const noiseAge=t-(nearShot?quiet.time:this.noiseTime);
    const toward=inSight?angle(b,p):0;
    const visible=inSight&&(Math.abs(wrap(toward-b.yaw))<1.71||d<2.25||b.hurt>.2||noiseAge<.26);
    if(visible&&this.tracePath)this.tracePath.lines++;
    const adaptive=!push&&!hold&&!this.duel&&!a.midPeek;
    if(adaptive&&visible&&b.hp<=40&&!a.withdrew&&d>4){
      a.withdrew=true;a.retreat=escapePoint(b,p,t);
      if(a.retreat){a.shots=0;a.ready=a.retreat.until+.16;a.trade=null;a.feint=0;a.pair=0}
    }
    if(a.retreat){
      const r=a.retreat;
      if(t<r.until){
        const moving=dist(b,r)>.18&&visible;
        if(!visible){a.contact=false;r.until=Math.min(r.until,t+.24)}
        b.pace=1;move(b,moving?r.x-b.x:0,moving?r.z-b.z:0,false,false,false,dt,this.movementEvent);
        return;
      }
      a.retreat=null;a.side*=-1;a.plan=[];a.replan=0;a.nextAim=0;
    }
    if(!b.mag&&reload(b)){this.emit('reload',b);a.shots=0;}
    let dx=0,dz=0,duck=false,lookAt=null;
    // One opponent peeks the centre from the far spawn. Brake with the
    // same movement rules as the player and hold only for the first burst.
    if(a.midPeek&&!hold){
      if(!a.holdTo&&(visible||Math.abs(b.x)<.055+.249*(b.vx/MAX)**2))a.holdTo=t+1.15;
      if(a.holdTo&&t>=a.holdTo){a.midPeek=false;a.check=t+.51;}
      else if(!visible){
        const [mx,mz]=a.holdTo?brake(b):[-Math.sign(b.x),0];
        move(b,mx,mz,false,false,false,dt,this.movementEvent);
        return;
      }
    }
    if(visible){
      if(a.firstSeen==null||lostContact(t,a.seen))a.firstSeen=t;
      a.trade=null;
      if(!a.contact){
        if(t-a.seen>.22){
          if(adaptive){
            const e=a.entry;
            a.repeat=!!(e&&t-e.time<5&&dist(e,p)<1.05);
            a.entry={x:p.x,z:p.z,y:eye(p),time:t};
          }
          a.ready=t+k.delay*(.85+rng()*.5)*(a.repeat?.87:1)+.06;
          a.shots=0;a.duck=false;a.side=pickSide(rng);a.nextAim=0;
          a.pushed=rng()<.28?.30:.08;
          a.width=this.peekRandom()<.5?.115:.26;
          if(!hold&&!push&&!this.duel&&!a.midPeek&&t-a.seen>.75&&d>8){
            const roll=this.peekRandom();
            if((!a.pair||t-a.pair>1.6)&&roll>.72){
              const partner=this.bots.find(f=>f!==b&&f.hp>0&&f.ai.contact&&!(f.ai.repeek>t)&&!f.hidden&&!f.ai.shots&&!f.ai.midPeek&&f.ai.lane==null&&(!f.ai.pair||f.ai.pair<t-1.6)&&Math.abs(f.x-b.x)>2.6&&dist(f,b)<15);
              if(partner){
                const partnerAI=partner.ai;
                a.pair=partnerAI.pair=t+.075;
                a.pairSide=b.x<partner.x?-1:1;partnerAI.pairSide=-a.pairSide;
                a.ready=Math.max(a.ready,t+.51);partnerAI.ready=Math.max(partnerAI.ready,t+.51);
              }
            }
            a.style=roll<.19?'bait':roll<.58?'wide':roll<.72?'duck':'short';
            if(a.style==='duck'){
              a.duck=true;a.lowerAt=t+Math.max(.065,(a.ready-t)*.38);
              a.ready=Math.max(a.ready,a.lowerAt+.21);
            }
            a.width=a.style==='wide'?.075:.25;
            if(a.style==='bait'){
              a.feint=t+.25;a.ready=Math.max(a.ready,a.feint+.13);a.flipped=false;
            }
          }
        }else a.ready=Math.max(t+.09,a.ready);
        a.contact=true;a.alert=true;
      }
      // A visible AWP shot creates a short advance window. Remember the
      // event once, including when the player switches weapons afterwards.
      if(adaptive&&p.weapon==='awp'&&p.cool>.55&&p.idle<.1&&d>9&&!(a.rushUntil>t)){
        a.rushAt=t+.14;a.rushUntil=t+.51;
      }
      a.seen=t;
      const memory=a.remember??={};
      memory.x=p.x;memory.z=p.z;memory.y=eye(p);memory.time=t;
      if(a.feint>t&&!a.flipped&&a.feint-t<.15){
        a.side*=-1;a.flipped=true;a.repeek=a.feint+.09;
        a.ready=Math.max(a.ready,a.repeek+.38);
      }
      if(a.repeek&&t>=a.repeek){a.repeek=0;a.side*=-1;a.width=.08}
      const c=Math.cos(toward),s=Math.sin(toward);
      if((t>=a.nextAim)&&!a.shots){
        // Estimate a position from the latest sighting. Do not home in on the player mid-burst.
        const e=(k.base+d*k.slope)*(a.repeat?.84:1);
        const chestVisible=canSee(b,eye(b),p,eye(p)-.35);
        const off=gaussian(rng)*e, high=this.headOnly||rng()<(chestVisible?k.head:Math.min(.58,k.head*1.75));
        a.aimX=p.x+c*off;a.aimZ=p.z+s*off;
        a.aimY=eye(p)-(high?.004:chestVisible?.355:.215)+gaussian(rng)*e*(high?.35:.68);
        a.nextAim=t+k.tracking*(.64+rng()*.8);
      }
      lookAt=a.focus??={};lookAt.x=a.aimX;lookAt.z=a.aimZ;
      const pitch=Math.atan2(a.aimY-eye(b),Math.max(d,.45));
      b.pitch+=clamp(pitch-b.pitch,-dt*4,dt*4);
      const wait=a.ready-t;
      if(a.pair&&t>=a.pair&&t<a.pair+.32&&!hold&&!push){
        a.side=a.pairSide;a.ready=Math.max(a.ready,a.pair+.43);a.width=.09;
      }
      if(adaptive&&a.rushAt<=t&&t<a.rushUntil&&d>8&&!a.shots&&!b.reload&&isFree(b.x+s*.46,b.z-c*.46,R+.025)){
        dx=s;dz=-c;
      }else if(hold){dx=dz=0;duck=!!b.lowHold}
      else if(!a.midPeek&&(wait>(a.width??.115)||a.feint>t||b.reload>0)){
        const advance=this.duel?(d<6?-.62:0):push&&d>7?.86:d>17?a.pushed*.42:d<9?-.78:0;
        dx=a.side*c+advance*s;dz=a.side*s-advance*c;
        if(!isFree(b.x+dx*.57,b.z+dz*.57,R+.015)){
          a.side*=-1;dx=a.side*c+advance*s;dz=a.side*s-advance*c;
          if(!isFree(b.x+dx*.35,b.z+dz*.35,R)){dx=0;dz=0}
        }
        // A long diagonal across a box can hide an already spotted player
        // before the bot brakes. Hold the angle instead of looping around it.
        const check=a.probe??={};check.x=b.x+dx*.47;check.z=b.z+dz*.47;
        if(!movingSight(check,eye(b),p,eye(p)))[dx,dz]=brake(b);
        duck=a.duck&&a.style==='duck'&&t>=a.lowerAt&&movingSight(b,b.y+1.15,p,eye(p));
      }else{
        [dx,dz]=brake(b);
        duck=a.duck&&movingSight(b,b.y+1.15,p,eye(p));
      }
     }else if(hold){if(this.practice===12&&noiseAge<.26)b.yaw+=clamp(wrap(angle(b,p)-b.yaw),-.00696,.00696);
      a.contact=false;a.shots=0;
      if(b.strafe)strafeGuard(this,b,false);
      return}
    else{
      if(a.contact){
        a.contact=false;a.shots=0;a.plan=[];a.replan=0;a.duck=false;
      }
      const lastKnown=a.remember&&t-a.remember.time<6?a.remember:null;
      const cue=nearShot?quiet:this.lastNoise;
      const heard=cue&&noiseAge<3.3&&noiseAge>.09&&dist(cue,b)<24?cue:null;
      if(lastKnown&&!this.duel&&!push&&!a.trade&&t-lastKnown.time<(a.repeat?.68:.32)&&!heard){
        const elevation=Math.atan2((lastKnown.y??1.62)-eye(b)-.09,Math.max(.25,dist(b,lastKnown)));
        b.pitch+=clamp(elevation-b.pitch,-dt*3,dt*3);
        const delta=wrap(angle(b,a.repeat?a.entry:lastKnown)-b.yaw);
        b.yaw+=clamp(delta,-6.96*dt,6.96*dt);
        move(b,0,0,false,false,false,dt,this.movementEvent);
        return;
      }
      if(a.route.length&&dist(b,a.route[0])<.64)a.route.shift();
      let goal;
      if(a.trade)goal=a.trade;
      else if(!a.alert&&a.route.length)goal=a.route[0];
      else if(heard&&dist(b,heard)>1.05)goal=heard;
      else if(lastKnown&&dist(b,lastKnown)>1.05)goal=lastKnown;
      else if(!a.alert&&dist(b,this.home)>1.1)goal=this.home;
      else {
        a.alert=true;
        let [x,z]=this.patrol[a.search];
        if(hypot(b.x-x,b.z-z)<.96){a.search=(a.search+1)%this.patrol.length;[x,z]=this.patrol[a.search]}
        goal={x,z};
      }
      if(t>a.check){
        if(dist(a.anchor,b)<.39){a.fail++;a.replan=0;a.plan=[];if(a.route.length)a.route.shift();if(a.fail>=2){a.alert=true;a.remember=null;a.search=(a.search+1)%this.patrol.length}}
        else a.fail=0;
        a.check=t+.44;a.anchor={x:b.x,z:b.z};
      }
      if(t>=a.replan||!a.goal||dist(a.goal,goal)>.7||!a.plan.length){
        a.plan=findPath(b,goal);a.goal=goal;a.replan=t+.52+rng()*.22;
      }
      while(a.plan.length>1&&(dist(b,a.plan[0])<.21||pathFree(b,a.plan[1],R+.01)))a.plan.shift();
      const wp=a.plan[0]||goal;dx=wp.x-b.x;dz=wp.z-b.z;
      const dl=hypot(dx,dz)||1;
      dx/=dl;dz/=dl;
      if(a.fail>0){
        const mod=(b.id%2?1:-1)*(a.fail>=2?1.23:.58);
        const x=dx;dx-=mod*dz;dz+=mod*x;
      }
      lookAt=a.trade||(heard&&noiseAge<.9?heard:null)||lastKnown||(a.route.length?this.home:wp);
      if(dist(lookAt,b)<.8)lookAt=wp;
      if(lastKnown&&t-lastKnown.time<1.35){
        const targetPitch=Math.atan2((lastKnown.y??1.62)-eye(b)-.11,Math.max(.4,dist(b,lastKnown)));
        b.pitch+=clamp(targetPitch-b.pitch,-dt*3,dt*3);
      }else b.pitch*=Math.exp(-dt*6);
    }
    const da=wrap(angle(b,lookAt)-b.yaw);
    b.yaw+=clamp(da,-6.96*dt,6.96*dt);
    // Slow lane pushes, not the sideways peek out of a box. Inside a
    // duel favour strafing and holding range over running at the target.
    const advancing=!visible&&Math.abs(dz)>.51&&
      ((p.x-b.x)*dx+(p.z-b.z)*dz)/(Math.max(.1,d)*Math.max(.01,hypot(dx,dz)))>.54;
    b.pace=advancing&&!push?(a.trade?.84:d<9?.48:.68):1;
    if(b.strafe)strafeGuard(this,b,true);
    else move(b,dx,dz,false,duck,false,dt,this.movementEvent);
    if(visible&&t>=a.ready&&b.cool<=0&&steady(b)&&!b.reload&&Math.abs(da)<.047&&movingSight(b,eye(b),p,eye(p))){
      if(!a.shots)a.shots=1+Math.floor(rng()*k.burst);
      this.shoot(b,oldCool>0?dt-oldCool:0);a.shots--;
      if(a.shots<=0){
        a.ready=t+k.move*(.73+rng()*.82)+.11;a.side=pickSide(rng);a.nextAim=0;
        a.style=null;a.duck=rng()<.18;a.pushed=rng()<.26?.32:.05;
        a.width=this.peekRandom()<.46?.12:.25;
      }
    }
  }
}
