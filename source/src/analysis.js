import {flashHistory} from './flash.js';
import {engagementMode} from './engagement.js';
import {ballRecord} from './balls.js';
import {courseSamples} from './course.js';
import {angle,dist,wrap,canSee} from './arena.js';
import {DEG,eye} from './physics.js';

const ms=x=>Math.round(x*1000);
export function initRound(g){
  g.restHint=false;g.metrics={};g.strafe=null;g.lastTurn=null;g.stopFeedback='';g.feedbackUntil=0;
  g.pendingStop=null;g.archived=false;
  if(g.practice===4)g.flick={trail:[],next:0,exposed:null,entered:null,entryMS:null,entryShotMS:null,scope:null,firstHit:null,shots:0};
  else g.flick=null;
}
function bump(m,key,value=1){m[key]=(m[key]||0)+value}
// Lateral distance in metres from the last change of direction. Classify
// a reversal by the strafe being stopped, not by the key doing the braking.
export function sideStep(g,p){
  const side=g.input.s;
  if(g.practice===1&&g.input.f){g.strafe=null;return}
  if(!side||!p.ground){if(!p.ground)g.strafe=null;return}
  if(!g.strafe||g.strafe.side!==side){
    g.strafe={side,length:0};
  }
  g.strafe.length+=Math.max(0,side*(p.vx*Math.cos(p.yaw)+p.vz*Math.sin(p.yaw)))*.0000254;
}
export function beginBrake(g,a,p){
  const v=p.vx*Math.cos(p.yaw)+p.vz*Math.sin(p.yaw);
  if(Math.abs(v)<Math.abs(p.vx*Math.sin(p.yaw)-p.vz*Math.cos(p.yaw)))return;
  a.lateral=!g.input.f&&g.input.s===-Math.sign(v)&&g.strafe?.side===Math.sign(v)&&g.strafe.length>0;
  a.side=v<0?'left':'right';
  a.size=g.strafe?.length>=1?'wide':'short';
  a.chain=!!g.lastTurn&&g.lastTurn.side!==a.side&&g.clock-g.lastTurn.time<=.55;
  g.lastTurn={time:g.clock,side:a.side};
}
export function scoreBrake(g,shot,hit,attempt){
  if(!attempt?.opposite||!attempt.side||g.practice===2)return;
  const m=g.metrics,dt=shot.offset;
  const timing=!shot.stopError&&shot.ok&&!shot.recover&&dt!=null&&dt>=0&&dt<=100;
  const ok=timing&&hit;
  for(const label of ['stops',attempt.side,attempt.size,...(attempt.chain?['chain']:[])]){
    bump(m,label);if(timing)bump(m,label+'Ready');if(ok)bump(m,label+'Hit');
  }
  if(Number.isFinite(dt)&&dt<0){
    for(const key of [attempt.size,attempt.side]){
      bump(m,key+'Early');bump(m,key+'Lead',Math.round(-dt));
    }
  }
  if(dt==null)bump(m,'unsettled');
  else if(!attempt.rejected)bump(m,dt< -30?'early30':dt<0?'early':dt<=30?'perfect':dt<=100?'ready':'late');
  if(timing&&!hit&&!attempt.rejected)bump(m,attempt.centered?'centerMiss':'aimMiss');
  if(!timing&&attempt.centered&&!attempt.rejected)bump(m,'stopMiss');
  const why=dt>100?'出枪偏晚':shot.recover||'尚未停稳';
  const msg=attempt.rejected||(ok?'停稳命中':timing?(attempt.centered?'已瞄准 · 未命中':'停稳 · 瞄偏'):(attempt.centered?'已瞄准 · ':'')+why);
  g.stopFeedback=(attempt.side==='left'?'左拉':'右拉')+' · '+(attempt.chain?'连续 AD':attempt.size==='wide'?'大身位':'小身位')+' · '+msg;
  g.feedbackUntil=g.clock+.9;
}
export function resolveStop(g,force=false){
  const a=g.pendingStop;
  if(!a)return;
  if(a.opposite&&a.early?.offset==null&&g.attempt===a&&!force)return;
  scoreBrake(g,a.early,a.hit,a);g.pendingStop=null;
}
// Select one intended opponent. Prefer the actual hit or the
// nearest visible silhouette. Never charge a shot to every visible enemy.
export function intended(g,contacts,yaw,pitch){
  if(contacts.length)return contacts[0].target;
  const p=g.player;let best=null,err=Infinity;
  for(const b of g.bots){
    if(b.hidden||!b.hp||g.contacts[b.id]?.last!==g.clock)continue;
    const range=dist(p,b),off=wrap(angle(p,b)-yaw);
    const head=Math.atan2(eye(b)-eye(p),range),feet=Math.atan2(b.y-eye(p),range);
    const e=Math.hypot(off,Math.max(0,pitch-head,feet-pitch));
    if(e<err&&e<.09+Math.atan2(.25,range)){err=e;best=b}
  }
  return best;
}
// Resolve entry before fire() collapses the scope. A packet may move the
// reticle across a target between two physics updates, even in one batch.
function append(f,x,y,tx,ty){
  const a=f.trail;
  if(a.length>=192)a.shift();
  a.push({x,y,tx,ty});
}
export function trackFlick(g,t,force=false){
  const f=g.flick,b=g.bots[0],p=g.player;
  if(!f||b.hidden||!b.hp)return;
  if(f.exposed==null){
    f.exposed=t;f.base=p.yaw;f.up=p.pitch;
    f.sweep={dir:0,extreme:0,turns:0,over:0};
  }
  if(f.entered==null&&p.zoom&&g.inView(b)&&canSee(p,eye(p),b,eye(b))){
    // Preserve first acquisition for the round, but exclude time with
    // the scope down from the next entry-to-shot measurement.
    f.entered=t;
    if(f.entryMS==null){f.entryZoom=p.zoom;f.entryMS=ms(t-f.exposed)}
  }
  if(!force&&t<f.next&&p.yaw===f.yaw&&p.pitch===f.pitch)return;
  const x=wrap(p.yaw-f.base)/DEG,y=(p.pitch-f.up)/DEG;
  f.yaw=p.yaw;f.pitch=p.pitch;
  const tx=wrap(angle(p,b)-f.base)/DEG,ty=(Math.atan2(eye(b)-.22-eye(p),dist(p,b))-f.up)/DEG;
  // Keep running extrema at input rate without allocating one path point
  // per mouse report. Retain turns between the chart's regular samples.
  const s=f.sweep??={dir:0,extreme:x,turns:0,over:0},dx=x-s.extreme;
  if(!s.dir&&Math.abs(dx)>=.25)s.dir=Math.sign(dx);
  const reversed=s.dir&&s.dir*dx<=-.25;
  if(reversed){
    if(!s.saved)append(f,s.extreme,s.y,s.tx,s.ty);
    s.turns++;s.dir=-s.dir;
  }
  if(s.dir*dx>0){
    s.extreme=x;s.y=y;s.tx=tx;s.ty=ty;s.saved=false;
  }
  if(s.dir&&!s.turns)s.over=Math.max(s.over,s.dir*(x-tx));
  if(force||reversed||t+1e-9>=f.next||!f.trail.length){
    append(f,x,y,tx,ty);f.next=t+.008;
    if(x===s.extreme)s.saved=true;
  }
}
export function flickShot(g,scoped,hit){
  const f=g.flick;
  if(!f||f.exposed==null)return;
  f.shots++;
  const elapsed=Math.max(0,ms(g.clock-f.exposed));
  if(hit&&f.firstHit==null)f.firstHit=elapsed;
  if(f.firstShot==null){
    f.firstShot=elapsed;
    const q=f.trail.at(-1);
    if(q&&Math.abs(q.x)>1.5&&q.x*q.tx>0&&Math.abs(q.tx)>1.5){
      const dx=q.x-q.tx;
      const limit=Math.atan2(.14,dist(g.player,g.bots[0]))/DEG;
      const key=Math.abs(dx)<=limit?'onAim':q.x*dx>0?'overAim':'underAim';
      bump(g.metrics,'aimTurns');bump(g.metrics,key);
    }
  }
  if(scoped&&f.entered!=null&&f.entryShotMS==null)f.entryShotMS=Math.max(0,ms(g.clock-f.entered));
  f.scoped=!!scoped;f.scopeMS=scoped&&f.scope!=null?ms(g.clock-f.scope):null;
  f.entered=f.scope=null;
  f.over=+f.sweep.over.toFixed(2);f.reversals=f.sweep.turns;
  f.path=f.trail;f.trail=[];f.sweep=null;
}
export function drawFlick(f,size,line,point){
  const path=f?.path;if(!path?.length)return;
  let extent=2;
  for(const p of path)extent=Math.max(extent,Math.abs(p.x),Math.abs(p.y),Math.abs(p.tx),Math.abs(p.ty));
  const mid=size*.5,k=(mid-8)/extent;
  line(mid,0,mid,size,1,0x3b4b58);line(0,mid,size,mid,1,0x3b4b58);
  for(const target of [true,false]){
    const color=target?0xffbe40:0x67ebde;
    let u,v;
    for(const p of path){
      const x=mid+(target?p.tx:p.x)*k,y=mid-(target?p.ty:p.y)*k;
      if(u!=null&&(x!==u||y!==v))line(u,v,x,y,target?1.5:2,color);
      u=x;v=y;
    }
    point(u,v,6,color);
  }
}
export function flickText(f){
  return ['甩狙复盘',f.scoped?'开镜 · '+(f.scopeMS??'—')+' ms':'盲狙 · 独立成绩',
    '首次命中 '+(f.firstHit??'—')+' ms','目标轨迹','鼠标轨迹','横向过甩 '+f.over+'°','回拉 '+f.reversals+' 次','出现到首枪 '+f.firstShot+' ms'];
}
export function stopNotes(g){
  const m=g.metrics;
  if(!m?.stops||g.practice===2)return [];
  const pct=k=>m[k]?Math.round((m[k+'Ready']||0)*100/m[k])+'%':'—';
  const lines=['急停时机  左 '+pct('left')+'  /  右 '+pct('right')+'  ·  停稳命中 '+(m.stopsHit||0)+' / '+m.stops];
  if(g.practice===1)lines.push('小身位 '+pct('short')+'  ·  大身位 '+pct('wide')+'  ·  连续 AD '+pct('chain'),
    '提前 '+((m.early||0)+(m.early30||0))+'  /  窗口内 '+((m.ready||0)+(m.perfect||0))+'  /  偏晚 '+(m.late||0));
  return lines;
}
import {watchForm} from './coachLog.js';
import {observeBlock} from './adaptive.js';
import {collectPlan} from './plan.js';
import {encode,daily} from './scenarios.js';
// Only aggregate counters and the reproducible scenario leave the match.
function report(g,mode,m){
  const record={mode,m,context:{level:g.level,gun:g.startPistol?g.secondary:g.primary,seconds:Math.round(g.clock),
    block:g.plan?.slots[g.plan.i][0]||'',side:g.plan?.slots[g.plan.i][2]||0,repeat:!!(g.exercise?.retry||g.plan?.coach?.repeat),mixed:g.exercise?.kind==='mixed'}};
  if(g.plan?.coach)record.context.coached=true;
  if(g.session)watchForm(g,record);
  if(g.plan){
    const summary=collectPlan(g.plan,m);
    observeBlock(g,m);
    if(summary)record.planSummary=summary;
  }
  const code=encode(g);
  if(!code)return record;
  const day=g.exercise?.kind==='daily'?daily():null;
  return {...record,scenario:{code,ms:Math.round(g.clock*1000),daily:day?.code===code?day.day:null,filler:g.exercise?.filler,variant:g.exercise?.variant}};
}
// Infinite waves supply the same skill counters, without creating a rated round.
export function trainingRecord(g){
  if(g.run!==3)return roundData(g);
  if(!g.ended||g.retrying||g.archived)return null;
  const record=roundData(g,true);
  return record?{mode:record.mode,m:record.m,context:record.context,learningOnly:true}:null;
}
export function roundData(g,unrated=false){
  if(g.run===3&&!unrated||g.retrying||g.archived)return null;
  g.archived=true;
  if(g.ballMode){
    const record=ballRecord(g,unrated);
    if(record)return report(g,record.mode,record.m);
    return g.plan?report(g,g.ballStop?'brakeBall':'staticBall',{rounds:1,wins:0,empty:true}):null;
  }
  const m={...g.metrics,rounds:1,wins:+g.win};
  // Old days mix prefire and real reactions. Keep old totals readable,
  // with a separate denominator for the corrected diary series.
  if(m.prefires||m.reactions||m.sameTick){
    m.contactsScored=(m.reactions||0)+(m.prefires||0)+(m.sameTick||0);
    m.responses=m.reactions||0;m.responseSum=m.reactionMS||0;
  }
  for(const k of ['kills','hs','shots','hits','first','openHits','flashes','dodges'])m[k]=g.stats[k];
  const f=g.flick;
  if(f?.entryMS!=null){bump(m,'entries');bump(m,'entrySum',f.entryMS)}
  if(f?.entryShotMS!=null){bump(m,'entryShots');bump(m,'entryShotSum',f.entryShotMS)}
  if(f?.firstHit!=null){
    bump(m,'flicks');bump(m,'flickMS',f.firstHit);bump(m,'overSum',f.over);bump(m,'corrections',f.reversals);
    if(f.scopeMS!=null){bump(m,'scopeMS',f.scopeMS);bump(m,'scopedShots')}
  }
  for(const d of g.loopFlash?g.loopResults:flashHistory(g.duel))if(d){
    if(d.type==='fake'&&d.pop!=null){bump(m,'fakes');if(d.fakeTurned)bump(m,'fooled')}
    if(d.real&&d.pop!=null){
      bump(m,'angleSum',d.angle);bump(m,'blindSum',ms(d.blind));
      const side=d.side<0?'left':'right';
      bump(m,side+'Flash');if(d.dodged)bump(m,side+'Dodge');
      bump(m,'extraAngle',Math.max(0,d.angle-90));bump(m,'turnSamples');
      if(d.reactMS!=null){bump(m,'turns');bump(m,'turnMS',d.reactMS)}
      if(g.loopFlash){bump(m,'loopTries');if(d.returnMS!=null)bump(m,'loopDone')}
    }
    if(d.grade){bump(m,'graded');bump(m,'returnError',d.returnError);if(d.grade==='S'||d.grade==='A')bump(m,'accurate')}
    if(d.returnMS!=null){bump(m,'returns');bump(m,'returnSum',d.returnMS)}
    if(d.lockMS!=null){bump(m,'locks');bump(m,'lockSum',d.lockMS)}
    if(d.real&&d.killMS!=null){bump(m,'flashKills');bump(m,'flashKillMS',d.killMS)}
  }
  if(g.practice===2){
    const d=g.drill;m.course=1;m.gates=d.rounds.length;m.guards=d.total;m.guardArea=(d.leg===1?0:4)+d.zone;
    if(g.death){
      if(!d.fault)m.duelFail=1;
      m.guardDeaths=1;m.multiFire=+(g.death.attackers>1);m.exposedSum=d.threats;
    }
    if(d.fault){
      m.walkFail=1;m.airJudged=1;
      const code=d.fault.code;
      m[code==='skip'?'skipFail':code==='stand'||code==='duck'?'stanceFail':code==='moving'?'runFail':code==='jump'?'jumpFail':code==='cross'?'crossFail':'pathFail']=1;
    }
    for(const q of courseSamples(g))if(q.error){
      if(q.pose==='crouch'||q.pose==='ad'||q.pose==='stand'){
        bump(m,q.pose+'Seen');bump(m,q.pose+'Bias',q.error.y);
        if(Math.abs(q.error.y)<=10)bump(m,q.pose+'Aligned');
      }
      bump(m,'preSeen');bump(m,'preX',Math.abs(q.error.x));bump(m,'preY',Math.abs(q.error.y));
      bump(m,'signedSamples');
      bump(m,'height'+(q.error.y>35?0:q.error.y>20?1:q.error.y>10?2:q.error.y>=-10?3:q.error.y>=-20?4:q.error.y>=-35?5:6));
      bump(m,'biasX',q.error.x);bump(m,'biasY',q.error.y);
      if(q.error.x)bump(m,q.error.x<0?'aimLeft':'aimRight');
      if(q.error.y)bump(m,q.error.y<0?'aimLow':'aimHigh');
      if(q.direct)bump(m,'direct');
      if(q.ms!=null){bump(m,'preHits');bump(m,'preTime',q.ms);bump(m,'preFix',q.adjust)}
    }
  }
  if(g.practice===5){
    if(!g.stats.shots)return g.plan?report(g,'placement',{rounds:1,wins:0,empty:true}):null;
    // Range stats are separate from combat, including plan recaps.
    return report(g,'placement',{rounds:1,rangeRounds:1,rangeKills:m.kills,rangeHeads:m.hs,
      rangeShots:m.shots,rangeHits:m.hits,rangeOpen:m.openHits,rangeFirst:m.first,
      rangeMinutes:g.clock/60});
  }
  if(g.practice>=6){
    const d=g.drill;
    if(d.opening){m.duelOpen=1;m.duelOpenHits=+d.opening.hit}
    for(const b of g.bots){
      const v=b.vision;
      if(v.you==null||v.them==null)continue;
      bump(m,'visionCount');bump(m,'visionLate',ms(Math.max(0,v.you-v.them)));
    }
    if(g.practice===7&&d.firstKill!=null){
      m.tradeFirst=d.coverChecks||1;m.tradeCovered=d.coveredCount??+d.covered;
      if(d.secondReaction!=null){m.tradeHits=1;m.tradeTime=d.secondReaction}
    }
    if(g.practice===8){
      m.pairRounds=1;m.collateralJudged=1;m.bothTime=ms(d.overlap);
      if(d.switchHit!=null){m.switchShots=1;m.switchHits=+d.switchHit}
      if(d.collateral)m.pairCollateral=1;
      if(d.transfer!=null){m.pairTransfers=1;m.pairTime=d.transfer}
    }
    if(g.practice===9){m.slices=1;m.isolated=+g.win;m.sliceMS=ms(d.overlap)}
    if(g.practice===10){
      m.supports=1;m.assists=+g.win;
      if(d.spacing!=null){m.spacings=1;m.spacing=Math.round(d.spacing*100)}
      if(d.tradeMS!=null){m.trades=1;m.tradeMS=d.tradeMS}
    }
    if(g.practice===11&&d.predicted!=null){m.cues=1;m.predictions=+d.predicted}
    return report(g,engagementMode[g.practice-6],m);
  }
  const mode=g.duelType===1?'wounded':g.duelType===2?'survival':g.loopFlash?'return':g.practice===2?'preaim':g.flashMode?(g.advanced?'mixed':'flash'):g.practice===4?(f.scoped?'scope':'blind'):g.practice===3?'transfer_'+g.transferGun:g.practice===1?(g.burst?'burst':'stop'):'duel';
  return report(g,mode,m);
}
