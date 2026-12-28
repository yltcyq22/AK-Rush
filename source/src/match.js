import {ballIndex,ballOptions,startBalls,shootBall,stepBalls} from './balls.js';
import {nextBlock} from './plan.js';
import {randomStream,angle,wrap,dist,hypot,clamp,canSee,isFree,pathFree,entries,searchSpots,findPath,spawn,starts,opponents,MAX,R,U,FIRST_EDGE,FIRST_FACE,OUTER} from './arena.js';
import {beginBrake,initRound,sideStep,resolveStop,scoreBrake,intended,trackFlick,flickShot} from './analysis.js';
import {courseFire,resumeSegment} from './course.js';
import {ReplayTape} from './replay.js';
import {History,lostContact,checkPreaim,startPractice,updatePractice,practiceHit,requestTrade,describeDeath,aimError,practiceNames} from './practice.js';
import {SprayReview,transferRecord} from './training.js';
import {checkLock,flashOpacity,makeDrill,drillStart,updateDrill,patrols} from './flash.js';
import {zoomScale,focusStep,setScope,person,STEP,fire,reload,move,brake,updateGun,speed,separate,steady,speedLimit,overLimit,eye,trace,traceBullet,damage,guns,DEFAULT_RECOIL,equip,SLASH} from './physics.js';
export const FREEZE_TICKS=Math.round(3/STEP);
export const difficulties=[
  {name:'热身',delay:.72,pace:1.2,base:.61,slope:.019,burst:2,head:.075,tracking:.29,move:.63},
  {name:'标准',delay:.44,pace:.92,base:.35,slope:.014,burst:3,head:.155,tracking:.19,move:.49},
  {name:'挑战',delay:.268,pace:.64,base:.17,slope:.009,burst:4,head:.24,tracking:.105,move:.36}
];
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
export class Match {
  constructor(emit=()=>{},seed=Date.now()){
    this.practice=0;this.tape=new ReplayTape();this.history=new History();this.emit=emit;this.seeds=randomStream(seed);this.behavior=0;this.headOnly=false;this.level=1;this.count=5;this.primary='ak';this.recoil=DEFAULT_RECOIL;this.resetSession();this.reset();
  }
  configure(options){
    this.noGuide=!!options.noGuide;this.allAngles=!!options.allAngles;
    const balls=ballOptions(options),aim=balls.ballMode;
    const ballChange=aim!==!!this.ballMode||aim&&ballIndex(this)!==ballIndex(balls);
    Object.assign(this,balls);
    const drill=!aim&&!!options.flashMode;
    const practice=!aim&&!drill&&[1,2,3,4].includes(options.practice)?options.practice:0;
    const loop=drill&&!!options.loopFlash,advanced=drill&&!loop&&!!options.advancedFlash,burst=practice===1&&!!options.stopBurst;
    const prep=[0,1,2,3].includes(options.prep)?options.prep:3;
    const primary=aim||burst?'ak':practice===4?'awp':options.primary==='awp'?'awp':'ak';
    const side=options.flashSide===-1?-1:1,random=!!options.flashRandom;
    const count=aim||loop?0:practice?(practice===3?4:1):drill?1:[3,4,5].includes(options.count)?options.count:5;
    const level=[0,1,2].includes(options.level)?options.level:1;
    const behavior=drill||practice?0:[1,2].includes(options.behavior)?options.behavior:0;
    const headOnly=!aim&&!!options.headOnly;
    const changed=ballChange||!!this.loopFlash!==loop||!!this.advanced!==advanced||!!this.burst!==burst||this.practice!==practice||!!this.flashMode!==drill||(drill&&(side!==this.flashSide||random!==this.flashRandom))||this.headOnly!==headOnly||this.behavior!==behavior||(!drill&&this.count!==count)||this.primary!==primary||this.level!==level;
    if(aim){this.aspect=null;this.viewMode=options.viewMode===0?0:1}
    this.practice=practice;this.flashMode=drill;this.flashSide=side;this.flashRandom=random;
    this.headOnly=headOnly;this.behavior=behavior;
    this.loopFlash=loop;this.advanced=advanced;this.burst=burst;
    if(!this.advanced||changed)this.count=count;
    this.prep=prep;this.primary=primary;this.level=level;
    this.splitTiming=!!options.frameGraph;
    this.setInfinite(!!options.infinite);
    return changed;
  }
  setInfinite(enabled){
    this.infinite=enabled;
    const p=this.player;
    if(!p||p.infinite===enabled)return;
    p.infinite=enabled;
    if(!enabled)return;
    p.reload=0;
    if(p.weapon!=='knife')p.mag=guns[p.weapon].size;
    for(const name of Object.keys(p.holster))p.holster[name].mag=guns[name].size;
  }
  get transferGun(){return this.drill?.used||this.primary}
  get scopeIndex(){return 204+this.level+3*+this.headOnly}
  get recordIndex(){
    if(this.ballMode)return ballIndex(this);
    if(this.practice===4)return this.scopeIndex+(this.flick?.scoped===false?6:0);
    if(this.burst)return 216+this.level+3*+this.headOnly;
    if(this.practice===3)return transferRecord(this,this.transferGun);
    if(this.practice)return 156+this.level+3*(+(this.primary==='awp')+2*(+this.headOnly+2*(this.practice-1)));
    if(this.flashMode)return 108+this.level+3*(+(this.primary==='awp')+2*(+this.headOnly+2*(+this.flashRandom+2*+(this.flashSide>0))));
    return this.level+3*(5-this.count)+(this.primary==='awp'?9:0)+18*(this.behavior+3*Number(this.headOnly))}
  get scoredSeconds(){
    if(this.loopFlash)return this.clock;
    if(this.practice===4)return this.flick?.exposed==null?0:Math.max(0,this.clock-this.flick.exposed);
    if(this.duel?.previous)return Math.max(0,this.clock-this.duel.previous.pop);
    return this.duel?.pop!=null?Math.max(0,this.clock-this.duel.pop):this.clock;
  }
  get clearTitle(){return this.practice===2?(this.drill?.single?'本段完成':'往返清点完成'):this.loopFlash?'连续回拉完成':this.burst?'急停连射完成':this.practice===4?(this.flick?.scoped?'开镜命中':'盲狙命中'):this.duel&&!this.duel.real?'识破干扰':this.practice?practiceNames[this.practice]+'完成':this.duel?'背闪击杀':['三','四','五'][this.count-3]+'杀清场'}
  setRecoil(value){
    const next=Number.isFinite(value)?clamp(value,.25,1):DEFAULT_RECOIL;
    this.recoil=next;
    const p=this.player;
    if(!p||p.recoil===next)return;
    if(p.weapon!=='ak'){p.recoil=next;return}
    // Also rescale a paused burst between rounds of fire, keeping its
    // interpolation phase, shot number, timing and dispersion unchanged.
    const ratio=next/p.recoil;
    for(const k of ['rx','ry','camX','camY','kick','startX','startY','goalX','goalY'])p[k]*=ratio;
    p.recoil=next;
  }
  get ranked(){return !this.ballMode&&!this.retrying&&!this.loopFlash&&!this.advanced&&this.practice!==2}
  get prepTicks(){return (this.prep??3)*1000}
  get canRetrySegment(){return !!(this.practice===2&&this.ended&&(this.drill?.fault||this.drill?.single))}
  get canRetry(){return this.canRetrySegment||!!this.checkpoint&&(this.ended||this.freeze>0)}
  rewind(){
    if(!this.canRetry)return false;
    if(this.canRetrySegment){
      const {entry,spots,home}=this.drill;
      this.segment={entry,spots,home};this.reset(true);return true;
    }
    this.tape.reset();this.history.restore(this,this.checkpoint);
    this.preserveWeaponTimers=true;
    this.retrying=true;this.ended=this.win=this.pinned=false;this.after=0;
    this.review=new SprayReview();this.summary=this.death=null;
    this.input=emptyInput();this.freeze=this.prepTicks;this.freezeMax=this.freeze;
    this.emit('reset');return true;
  }
  resetSession(){
    this.plan=this.planBase=null;
    this.checkpoint=null;
    this.session={...makeStats(),rounds:0,wins:0,streak:0,top:0,best:Infinity};
  }
  reset(repeat=false){
    if(this.plan&&this.plan.left<=0&&!this.segment&&(repeat!==true||this.plan.done)){
      nextBlock(this);repeat=false;
    }
    // Do not let shots, time spent in a duel or retries reroll the next start.
    if(repeat!=='auto')this.checkpoint=null;
    this.preserveWeaponTimers=false;
    initRound(this);this.tape.reset();this.history.start();this.retrying=false;this.drill=null;
    const replay=this.freeze>0&&repeat===true&&this.previousRound;
    this.previousRound=repeat==='auto'?{seed:this.roundSeed,central:this.central,skip:this.skipStart}:null;
    if(replay){
      this.roundSeed=replay.seed;this.central=replay.central;this.skipStart=replay.skip;
    }else if(repeat!==true||this.roundSeed==null){
      this.roundSeed=(this.seeds()*4294967296)>>>0;
      // A manual T always changes marks, even before completing round one.
      // Keep the excluded mark with the seed so Y replays the same draw.
      this.skipStart=repeat==='manual'?(this.startIndex??-1):-1;
      this.central=repeat!=='manual'&&!this.session.rounds;
    }
    const rng=randomStream(this.roundSeed);
    this.rng=randomStream(this.roundSeed^0x719ac3);
    this.peekRandom=randomStream(this.roundSeed^0x173211);
    this.aiRandom=randomStream(this.roundSeed^0x96ab8f);
    this.botRandom=randomStream(this.roundSeed^0x9cb471);
    this.review=new SprayReview();this.summary=null;this.pinned=false;
    this.lastKill=0;this.pierce=null;this.lastBrake=null;
    this.loopResults=[];this.duel=null;this.death=null;this.contacts=[];this.patrol=this.flashMode?patrols[+(this.flashSide>0)]:searchSpots;
    this.home=this.flashMode?{x:5.48*this.flashSide,z:10.9}:spawn;
    this.freeze=this.prepTicks;this.freezeMax=this.freeze;
    this.clock=0;this.ended=false;this.win=false;this.after=0;this.stats=makeStats();
    this.lastShot=null;this.attempt=null;this.lastEnemy=null;this.lastNoise=null;this.noiseTime=-10;
    const skip=this.skipStart;
    let mark=this.central?0:Math.floor(rng()*(starts.length-(skip>=0?1:0)));
    if(skip>=0&&mark>=skip)mark++;
    if(this.flashMode)mark=drillStart(this.flashSide,rng,this.central,skip);
    this.startIndex=mark;
    const start=starts[mark];
    this.player=person(0,'YOU',start.x,start.z,start.yaw,this.primary);this.player.pitch=start.pitch;this.player.recoil=this.recoil;
    this.player.infinite=!!this.infinite;
    this.lanes=[Infinity,Infinity];this.origin={x:start.x,z:start.z};
    this.peekX=start.x;this.peekZ=start.z;
    const side=pickSide(rng);
    // Both outside guards and the centre always play. Rotate the fourth
    // position between sides. HUD IDs remain consecutive for every count.
    if(this.flashMode){
      this.duel=makeDrill(this,rng);this.player.half=this.flashSide;
      if(this.duel.type==='double')this.duel.next=makeDrill(this,rng,this.duel.idx);
      this.count=this.loopFlash?0:this.duel.next?2:1;
    }
    if(this.ballMode){
      startBalls(this);this.bots=[];this.actors=[this.player];this.input=emptyInput();this.emit('reset');return;
    }
    const slots=this.practice?(this.practice===3?[0,1,3,4]:[2]):this.flashMode?Array(this.count).fill(this.flashSide===1?4:0):this.count===5?[0,1,2,3,4]:this.count===3?[0,2,4]:side>0?[0,2,3,4]:[0,1,2,4];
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
      b.ai={slot:i,route,lane,wait,midPeek:i===2,holdTo:0,wake:i===2?initial:initial*difficulties[this.level].pace,plan:[],replan:0,search:i,fail:0,anchor:{x:b.x,z:b.z},check:.51,contact:false,seen:-100,remember:null,look:0,ready:initial+.8,shots:0,aimX:0,aimY:0,aimZ:0,nextAim:0,side:pickSide(rng),dirX:0,dirZ:0,duck:false,alert:false,pushed:0,goal:null};
      b.ai.check=b.ai.wake+.51;
      if(this.duel){
        const d=index?this.duel.next:this.duel;
        Object.assign(b,{...d.spawn,half:d.side,hidden:true});
        Object.assign(b.ai,{wake:0,search:0,anchor:{...d.spawn},route:[...d.path,{x:6.82*d.side,z:-4.2},{x:6.82*d.side,z:5.5}],check:Infinity});
      }
      return b;
    });
    if(this.practice)startPractice(this,rng);
    if(this.segment){
      const {entry,spots,home}=this.segment;this.segment=null;
      Object.assign(this.drill,{spots,home});resumeSegment(this,entry);
    }
    this.actors=[this.player,...this.bots];this.input=emptyInput();this.emit('reset');
  }
  browseReview(delta){
    if(!this.ended||!this.summary||this.summary.total<=1)return;
    this.pinned=true;
    this.summary=this.review.result(delta);
    this.emit('review');
  }
  splitReview(delta){
    if(!this.ended||!this.summary||!this.review.changeSplit(delta))return;
    this.pinned=true;
    this.summary=this.review.result();
    this.emit('review');
  }
  nextExit(){
    const current=this.duel;
    if(!current?.next||this.stats.kills!==1)return;
    current.killMS=Math.round((this.clock-current.pop)*1000);
    const next=current.next;delete current.next;
    next.previous=current;next.cast=this.clock+.4+next.delay*.3;
    this.duel=next;
  }
  finish(win){
    if(this.ended)return;
    resolveStop(this,true);
    if(this.duel&&!this.loopFlash){
      const d=this.duel;
      if(win&&d.pop!=null)d.killMS=Math.round((this.clock-d.pop)*1000);
      win=!!(win&&(!d.real||d.dodged)&&(!d.previous||d.previous.dodged));
    }
    this.summary=this.review.result();this.win=win;this.ended=true;this.after=0;
    if(!this.retrying&&!this.death)this.checkpoint=null;
    if(this.practice===2&&this.drill.fault)this.tape.seal(this);
    if(this.death&&!this.retrying){this.checkpoint=this.history.before(this.clock);this.tape.seal(this)}
    if(this.plan&&!this.retrying){
      this.plan.rounds++;if(win)this.plan.wins++;
      if(!this.plan.left&&this.plan.i===this.plan.slots.length-1){this.plan.done=true;this.pinned=true}
    }
    if(this.retrying){this.emit('end',win);return}
    const s=this.session;s.rounds++;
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
        s.best=records[this.primary]??Infinity;
      }else if(this.ranked)s.best=Math.min(s.best,this.scoredSeconds);
    }
    else s.streak=0;
    for(const k in this.stats)s[k]+=this.stats[k];
    this.emit('end',win);
  }
  makeNoise(p){
    this.lastNoise={x:p.x,z:p.z};this.noiseTime=this.clock;
  }
  movementEvent=(type,p)=>{
    if(p.id===0)this.makeNoise(p);
    this.emit(type,p);
  }
  trackStop(p,x,z){
    const v=speed(p),dot=(p.vx*x+p.vz*z)/(Math.max(v,1)*Math.max(hypot(x,z),1));
    if(!p.ground){this.attempt=null;return}
    if(overLimit(v,p)){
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
          if(this.lastBrake===this.attempt.early)this.lastBrake=null;
          if(this.attempt.scored&&(this.practice!==1||this.attempt.lateral))this.stats.moving--;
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
    if(this.flick)this.flick.scope=p.zoom?this.clock-(this.freeze||0)/1000:null;
    this.emit('zoom',p);
  }
  weaponKey(code){
    const p=this.player;
    if(this.ballMode||this.loopFlash||this.ended||p.hp<=0)return;
    if(this.burst||this.practice===4)return;
    const weapon=code==='KeyQ'?p.previous:code==='Digit3'?'knife':code==='Digit2'?'deagle':code==='Digit1'?p.primary:null;
    if(!weapon||p.weapon===weapon)return;
    const interrupted=p.reload>0;
    this.attempt=null;
    this.preserveWeaponTimers=false;
    equip(p,weapon);
    this.input.reload=this.input.shoot=this.input.tap=false;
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
      foe.hp=Math.max(0,foe.hp-40);foe.hurt=1;foe.tag=.24;foe.ai.wake=0;
      this.stats.dmg+=40;
      this.emit('hit',p,foe,'knife',40);
      if(foe.hp===0){
        requestTrade(this,foe);this.stats.kills++;this.recordKill();this.emit('kill',p,foe,'knife');this.nextExit();
        if(this.stats.kills>=this.bots.length)this.finish(true);
      }
      return;
    }
  }
  triggerDown(){
    const p=this.player;
    if(this.ended||p.hp<=0)return;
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
  recordKill(){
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
      checkPreaim(this);
      if(!courseFire(this))return;
    }
    if(isUser&&this.duel)checkLock(this);
    const aim=scoped?{zoom:p.zoom,yaw:p.yaw+p.rx,pitch:p.pitch+p.ry}:null;
    // The final input packet can move an opponent into the scope. Sample
    // that cone before the AWP cycles, even between simulation ticks.
    if(isUser&&!this.practice)for(const b of this.bots){
      if(!b.hidden&&b.hp>0&&canSee(p,eye(p),b,eye(b)))this.observe(b);
    }
    if(isUser&&this.flick)trackFlick(this,this.clock,true);
    const ray=fire(p,isUser?this.rng:this.botRandom,dt);
    if(!ray)return;
    const {contacts:all,end,marks}=traceBullet(ray,isUser?this.bots:this.actors.filter(other=>other!==p),p.weapon,isUser);
    let contacts=this.headOnly?all.filter(h=>h.zone==='head'):all;
    const shotTime=this.clock+(afterStep?STEP:0),landed=contacts.length>0;
    if(isUser&&this.practice===3){
      const used=this.drill.used;
      this.drill.used=used&&used!==p.weapon?'mixed':p.weapon;
    }
    if(isUser&&this.practice&&!practiceHit(this,first,ok,recover,landed,shotTime))contacts=[];
    if(isUser&&this.flick)flickShot(this,scoped,landed);
    const s=this.stats;
    if(isUser){
      this.makeNoise(p);s.shots++;
      const stop=this.attempt,prior=this.lastShot;
      const newStop=stop&&!stop.scored&&stop.reached;
      if(first){
        s.first++;if(contacts.length)s.openHits++;
        if(ok&&!recover)s.good++;
      }
      const time=shotTime;
      const offset=stop?.reached?Math.round((time-stop.ready)*1000):null;
      this.lastShot={time,offset,aim,recover,remaining,v:speed(p),ok,ground:p.ground,crouched:p.duck===1,opposite:!!stop?.opposite,ms:stop?.elapsed||0,moved:p.moveHeat>0,bullet:p.seq};
      const b=this.practice?null:intended(this,all,p.yaw+p.rx,p.pitch+p.ry);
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
          if(entry.prefire)m.prefires=(m.prefires||0)+1;
          else if(entry.sameTick)m.sameTick=(m.sameTick||0)+1;
          else{
            m.reactions=(m.reactions||0)+1;
            m.reactionMS=(m.reactionMS||0)+Math.round((entry.fire-entry.first)*1000);
          }
        }
      }
      if(stop&&!stop.scored){
        stop.scored=true;
        if(!stop.reached){stop.early=this.lastShot;stop.limit=limit}
        if(stop.opposite&&(this.practice!==1||stop.lateral)){
          // Use the shot axis before random spread. Include solid cover
          // and the head-only rule. Never change the actual bullet.
          if(stop.side){
            const yaw=p.yaw+p.rx,pitch=p.pitch+p.ry,v=Math.cos(pitch);
            const center=trace({x:ray.x,y:ray.y,z:ray.z,dx:Math.sin(yaw)*v,dy:Math.sin(pitch),dz:-Math.cos(yaw)*v},this.bots);
            stop.centered=!!center.target&&(!this.headOnly||center.zone==='head');
          }
          s.moving++;
          if(ok&&offset!=null&&offset>=0&&offset<=100&&!recover)s.braked++;
          this.lastBrake=this.lastShot;
          if(stop.reached)scoreBrake(this,this.lastShot,landed,stop);
          else{stop.hit=landed;this.pendingStop=stop}
        }
      }
      if(this.practice!==2)this.review.add(p,ray,contacts.length>0,contacts[0]?.target.id||0);
      // Two accurate shots may straddle a fresh strafe and brake. Report that
      // first settled shot once even when the AK burst has not reset.
      if(newStop||first||prior?.ok!==ok||prior?.ground!==p.ground||prior?.recover!==recover)this.emit('accuracy',this.lastShot);
    }
    // Count an accurate shot once even if it hits more than one opponent.
    if(isUser&&contacts.length)s.hits++;
    for(const hit of contacts){
      const foe=hit.target;
      const dealt=hit.dealt=this.burst?1:hit.penetratedDamage??damage(hit.zone,dist(p,foe),isUser,p.weapon);
      foe.hp=Math.max(0,foe.hp-dealt);foe.hurt=1;foe.tag=.24;
      if(isUser){
        s.dmg+=dealt;
        if(hit.passes){
          s.wallHits++;if(!foe.hp)s.wallKills++;
          this.pierce={coverDepth:hit.coverDepth,lost:hit.lost,dealt,passes:hit.passes};
        }
        foe.ai.wake=0;foe.ai.lane=null;
        if(foe.hp<=0){
          s.kills++;this.recordKill();if(hit.zone==='head')s.hs++;
          requestTrade(this,foe);
          if(this.practice===3&&s.kills<this.count){
            this.drill.active=s.kills;this.drill.next=this.clock+[.085,.06,.035][this.level];
          }
        }
      }else{
        s.taken+=dealt;this.lastEnemy=p;
        if(!foe.hp){
          this.death=describeDeath(this,p,hit.zone);
        }
      }
    }
    const firstHit=contacts[0]||end;
    this.emit('shot',p,{...firstHit,end,marks},ray,firstHit.dealt||0);
    for(const hit of contacts){
      const {target,zone,dealt,passes}=hit;
      this.emit('hit',p,target,zone,dealt,passes,hit);
      if(target.hp<=0)this.emit('kill',p,target,zone,passes);
    }
    if(isUser&&this.duel?.next&&this.stats.kills)this.nextExit();
    if(this.practice!==2&&contacts.length&&(isUser?s.kills>=this.bots.length:this.player.hp<=0))this.finish(isUser);
    // Resolve the final shot (including collateral kills) before testing
    // exhaustion. A knife is still a valid fallback outside head-only mode.
    if(isUser&&!this.ended&&!p.infinite&&!p.mag&&!p.reserve&&(this.headOnly||this.practice)&&!(this.practice===2&&s.kills===8)){
      if(this.burst||this.practice===4){this.finish(false);return}
      const spare=p.holster[p.weapon==='deagle'?p.primary:'deagle'];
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
      if(this.pinned)return;
      this.after+=dt;
      for(const p of this.actors){if(p.hp<=0)p.dead+=dt;updateGun(p,dt)}
      return;
    }
    if(this.ballMode){stepBalls(this);return}
    if(this.plan&&this.plan.left>0&&!this.retrying)this.plan.left--;
    if((!this.practice&&!this.retrying||this.practice===2)&&!this.loopFlash){
      if(!this.practice&&this.clock+1e-9>=this.history.at)this.history.take(this);
      if(this.clock+1e-9>=this.tape.next)this.tape.take(this);
    }
    const p=this.player,i=this.input;
    if(this.checkpoint&&!this.retrying)this.checkpoint=null;
    const wasZoom=p.zoom;
    const oldCool=p.cool;
    updateGun(p,dt);
    if(wasZoom!==p.zoom)this.scopeGate(p);
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    const dx=c*i.s+s*i.f,dz=s*i.s-c*i.f;
    this.trackStop(p,dx,dz);
    move(p,dx,dz,i.walk,i.duck,i.jump,dt,this.movementEvent);
    this.recordStop(p);
    if(!this.practice||this.practice===1){sideStep(this,p);if(this.pendingStop)resolveStop(this)}
    if(this.practice){
      updatePractice(this);if(this.ended)return;
      if(this.flick){
        if(p.zoom&&!wasZoom)this.flick.scope=this.clock;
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
      if((i.reload||p.mag===0&&p.idle>.15)&&reload(p))this.emit('reload',p);
      if(((i.shoot&&p.weapon==='ak')||i.tap)&&p.cool<=0){
        if(p.mag>0)this.shoot(p,i.shoot&&oldCool>0?dt-oldCool:0,true);
        else if(i.tap&&!p.reload)this.emit('empty',p);
      }
    }
    i.jump=false;i.reload=false;i.tap=false;
    if(!this.ended){
      const stamp=this.splitTiming?this.stamp?.():0;
      for(const b of this.bots){
        const cool=b.cool;
        updateGun(b,dt);
        if(b.hp<=0){b.dead+=dt;continue}
        if(!this.practice)this.think(b,cool);
        if(this.ended)break;
      }
      if(stamp)this.aiCost=(this.aiCost||0)+this.stamp()-stamp;
      separate(this.actors);
      if(p.weapon!=='knife'&&!p.mag&&!p.reserve&&p.idle>1.48&&!this.ended){
        const side=p.weapon!=='deagle',next=p.holster[side?'deagle':p.primary];
        this.weaponKey(next&&(next.mag||next.reserve)?(side?'Digit2':'Digit1'):'Digit3');
      }
    }
    if(!this.ended)this.clock+=dt;
  }
  // Use the active projection, including 4:3 stretch and either AWP zoom.
  inView(b){
    const p=this.player;
    const x=b.x-p.x,z=p.z-b.z,y=eye(b)-eye(p);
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
    if(this.practice===2&&!this.freeze&&!this.ended)checkPreaim(this);
    if(this.flick&&!this.freeze&&!this.ended)trackFlick(this,this.clock);
  }
  observe(b){
    const t=this.clock;
    if((this.duel?.blind&&flashOpacity(this.duel,t)>=.95)||!this.inView(b))return;
    let sight=this.contacts[b.id];
    if(!sight||lostContact(t,sight.last))sight=this.contacts[b.id]={initial:sight?.initial??t,first:t,fire:null};
    sight.last=t;
  }
  think(b,oldCool){
    const a=b.ai,p=this.player,t=this.clock,rng=this.aiRandom,k=difficulties[this.level];
    const hold=this.behavior===2,push=this.behavior===1;
    if(b.hidden)return;
    if(this.duel?.phase==='peek'){
      const duel=this.duel;
      if(duel.visibleAt!=null&&canSee(b,eye(b),p,eye(p)))this.observe(b);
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
    if((a.lane!==null||t<a.wake||t<a.trade?.at)&&canSee(p,eye(p),b,eye(b)))this.observe(b);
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
    const inSight=canSee(b,eye(b),p,eye(p))||
      ((p.y>0||b.y>0)&&canSee(b,eye(b),p,eye(p)-.31));
    if(inSight)this.observe(b);
    const visible=inSight&&(Math.abs(wrap(angle(b,p)-b.yaw))<1.71||d<2.25||b.hurt>.2||t-this.noiseTime<.26);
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
      const dir=angle(b,p),c=Math.cos(dir),s=Math.sin(dir);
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
      }else if(hold){dx=dz=0}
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
        if(!canSee(check,eye(b),p,eye(p)))[dx,dz]=brake(b);
        duck=a.duck&&a.style==='duck'&&t>=a.lowerAt&&canSee(b,b.y+1.15,p,eye(p));
      }else{
        [dx,dz]=brake(b);
        duck=a.duck&&canSee(b,b.y+1.15,p,eye(p));
      }
    }else if(hold){a.contact=false;a.shots=0;return}
    else{
      if(a.contact){
        a.contact=false;a.shots=0;a.plan=[];a.replan=0;a.duck=false;
      }
      const lastKnown=a.remember&&t-a.remember.time<6?a.remember:null;
      const heard=this.lastNoise&&t-this.noiseTime<3.3&&t-this.noiseTime>.09&&dist(this.lastNoise,b)<24?this.lastNoise:null;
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
      lookAt=a.trade||(heard&&t-this.noiseTime<.9?heard:null)||lastKnown||(a.route.length?this.home:wp);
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
    const approach=((p.x-b.x)*dx+(p.z-b.z)*dz)/(Math.max(.1,d)*Math.max(.01,hypot(dx,dz)));
    const advancing=!visible&&approach>.54&&Math.abs(dz)>.51;
    b.pace=advancing&&!push?(a.trade?.84:d<9?.48:.68):1;
    move(b,dx,dz,false,duck,false,dt,this.movementEvent);
    if(visible&&t>=a.ready&&b.cool<=0&&steady(b)&&!b.reload&&Math.abs(da)<.047&&canSee(b,eye(b),p,eye(p))){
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
