import {clamp,dist,canSee,FIRST_EDGE,angle,wrap,randomStream} from './arena.js';
import {eye,DEG} from './physics.js';

// The drill's scoring threshold is independent of the continuous flash curve.
export const DODGE_ANGLE=70;
const FULL_ANGLE=10,CLEAR_ANGLE=90,MAX_BLIND=1.5;
export function flashStrength(degrees){
  const u=clamp((degrees-FULL_ANGLE)/(CLEAR_ANGLE-FULL_ANGLE),0,1);
  return (1-u*u)**1.5;
}

// Each route uses the existing corners on its own half. Coordinates
// are expressed as distance from the divider and signed arena Z, in m.
const exits=[
  {name:'中箱外沿',start:[2.60,-8.94],path:[[4.47,-8.94],[5.53,-7.6]],arc:[[3.38,-8.56],[5.1,-8.48],[5.05,-5.78]]},
  {name:'边箱内侧',start:[8.76,-14.78],path:[[7.54,-14.78],[7.11,-11.5]],arc:[[8.05,-12.72],[6.57,-12.28],[6.86,-9.12]]},
  {name:'边箱外侧',start:[10.36,-14.78],path:[[11.49,-14.78],[11.48,-10.99],[9.87,-10.96]],arc:[[11.11,-12.97],[11.81,-11.23],[9.53,-9.1]]}
];
const marks=[[3,2,5],[1,4]];
// Search the playable corridor only if the player breaks line of sight.
const sweep=[[7.22,15.28],[11.84,15.28],[11.84,10.99],[5.48,9.8],[5.55,0],[5.47,-9.9],[11.84,-10.99],[11.84,-15.28],[7.22,-15.28]];
export const patrols=[sweep.map(([x,z])=>[-x,z]),sweep];
export function drillStart(side,rng,central,skip){
  const active=marks[+(side>0)];
  if(central)return active[0];
  const choices=active.filter(i=>i!==skip);
  return choices[Math.floor(rng()*choices.length)];
}
// Use a separate seeded stream for throw geometry. Retrying an encounter
// reproduces the curve even if a different number of shots were fired.
function throwPath(g,exit,index,side){
  const draw=randomStream(g.roundSeed^Math.imul(index+1,0x75bcb1d)^0x56ea141);
  const long=draw()<.5,hand=draw()<.5?-1:1;
  const [[x,z],[u,v]]=exit.arc;
  const reach=long?-.6-draw()*2.7:-5.3-draw()*2.7;
  const end=hand<0?4.75+draw()*1.5:8.35+draw()*1.85;
  // Retain the box-corner release, then curl left or right into the lane.
  // Bend around the outside box only after clearing its front face.
  const outer=x>10;
  const arc=[{x:side*x,z:outer?-11.94:z},{x:side*(outer?11.12:u+hand*.38),z:outer?-9.15:v},{x:side*end,z:reach}];
  return {arc,long,hand:side*hand,flight:(long?.535:.407)+.095*draw()};
}
export function flashHistory(d){
  const list=[];
  for(;d;d=d.previous)list.push(d);
  return list.reverse();
}
export function makeDrill(g,rng,prior=-1,index=prior<0?0:1){
  const side=g.flashSide,idx=prior<0?Math.floor(rng()*3):(prior+1+Math.floor(rng()*2))%3,exit=exits[idx];
  const type=!g.advanced||prior>=0&&!g.flashFive?'normal':['normal','dry','fake','delay','double'][Math.floor(rng()*5)];
  const real=type!=='dry'&&type!=='fake';
  const world=([x,z])=>({x:side*x,z});
  const delay=g.flashRandom?.85+rng()*1.5:.3+rng()*.62;
  return {side,idx,type,real,index,lockMS:null,portal:exit.name,spawn:world(exit.start),path:exit.path.map(world),
    ...(g.classicFlash?{arc:exit.arc.map(world),flight:.5}:throwPath(g,exit,index,side)),delay,cast:g.flashRandom?delay:null,phase:'waiting',pop:null,
    emerge:type==='delay'?.42+.45*rng():.064+.07*rng(),spot:null,wasFacing:false,turned:null,margin:null,dodged:false,blind:0,peak:0,angle:0,
    covered:false,visibleAt:null,killMS:null,returnMS:null};
}
export function orbAt(d,t){
  const [a,b,c]=d.arc,u=1-t;
  return {x:u*u*a.x+2*t*u*b.x+t*t*c.x,z:u*u*a.z+2*t*u*b.z+t*t*c.z,
    y:1.67+.48*t+1.18*t*u};
}
export function inLane(g){
  const p=g.player,x=p.x*g.flashSide;
  if(g.exercise?.current?.opts?.mixedStart){
    const pop=g.duel.arc[2];
    return dist(p,g.origin)>.32&&canSee(p,eye(p),pop,2.15);
  }
  return x>FIRST_EDGE+.32&&p.z<11.5&&dist(p,g.origin)>.32&&
    canSee(p,eye(p),{x:6.95*g.flashSide,z:-6.5},1.58);
}
export function viewAngle(p,s){
  const pitch=p.pitch+(p.zoom?p.ry:p.camY-p.hurt*.003),yaw=p.yaw+(p.zoom?p.rx:p.camX);
  const x=s.x-p.x,z=s.z-p.z,y=s.y-eye(p);
  const dot=(Math.cos(pitch)*(x*Math.sin(yaw)-z*Math.cos(yaw))+Math.sin(pitch)*y)/Math.max(.001,Math.hypot(x,y,z));
  return Math.acos(clamp(dot,-1,1))/DEG;
}
// Judge the recovery after settling, not at the first crossing of the
// wide completion cone. In empty lanes use the exit bearing at head height.
export function gradeReturn(d,p,target){
  const yaw=wrap(angle(p,target)-p.yaw)/DEG;
  const pitch=(Math.atan2(target===d.spot?1.6256-eye(p):eye(target)-eye(p),dist(p,target))-p.pitch)/DEG;
  d.returnError=Math.hypot(yaw,pitch);
  d.grade=d.returnError<=2?'S':d.returnError<=5?'A':d.returnError<=10?'B':'C';
}
const gradeText=d=>d.grade?'  ·  '+d.grade+' '+d.returnError.toFixed(1)+'°':'';
export function updateDrill(g){
  const d=g.duel,p=g.player,b=g.bots[d.index],t=g.clock;
  if(d.phase==='waiting'){
    if(d.cast===null&&inLane(g))d.cast=t+d.delay;
    if(d.cast===null||t+1e-9<d.cast)return;
    if(d.type==='dry'){d.phase='pop';d.pop=t;d.emerge=0}
    else{
      d.phase='flight';d.cast=t;d.spot=orbAt(d,1);d.startAngle=viewAngle(p,d.spot);g.emit('cast',d.arc[0]);
    }
  }
  if(d.type==='fake'&&(d.phase==='flight'||d.phase==='pop')&&viewAngle(p,d.spot)-d.startAngle>=35)d.fakeTurned=true;
  if(d.phase==='flight'){
    if(!d.real){if(t<d.cast+.28)return;d.phase='pop';d.pop=t;d.emerge=.18;return}
    const look=viewAngle(p,d.spot);
    if(d.reactMS==null&&d.startAngle<DODGE_ANGLE&&look-d.startAngle>=5)d.reactMS=Math.round((t-d.cast)*1000);
    // A turn must cross the scoring boundary during flight. Starting at
    // 70–89 degrees reduces exposure, but holding there earns no dodge.
    if(look+1e-9<DODGE_ANGLE){d.wasFacing=true;d.turned=null}
    else if(d.wasFacing&&d.turned==null)d.turned=t;
    if(t+1e-9<d.cast+d.flight)return;
    d.phase='pop';d.pop=t;d.angle=look;
    d.covered=!canSee(p,eye(p),d.spot,d.spot.y);
    d.dodged=!d.covered&&d.turned!=null;
    if(d.dodged)d.margin=Math.round((t-d.turned)*1000);
    d.peak=d.covered||look+1e-9>=CLEAR_ANGLE?0:flashStrength(look);
    d.blind=MAX_BLIND*d.peak*d.peak;
    g.stats.flashes++;if(d.dodged)g.stats.dodges++;if(d.covered)g.stats.covered++;
    g.emit('pop',d.spot,d.blind,d.peak);
  }
  // Centre the corridor independently of the hidden opponent.
  if(d.returnMS==null&&d.dodged&&Math.abs(wrap(angle(p,d.spot)-p.yaw))<20*DEG&&Math.abs(p.pitch)<.35)
    d.returnMS=Math.round((t-d.pop)*1000);
  if(g.loopFlash){
    if(d.returnMS!=null){
      if(t+1e-9<d.pop+d.returnMS/1000+.08)return;
      gradeReturn(d,p,d.spot);
    }
    if(d.returnMS==null&&t+1e-9<d.pop+1.2)return;
    g.loopResults.push(d);
    if(g.loopResults.length===5){
      g.finish(g.loopResults.every(x=>x.returnMS!=null));return;
    }
    const next=makeDrill(g,g.peekRandom,d.idx,g.loopResults.length);
    next.index=0;next.cast=Math.max(t+.62,d.pop+d.blind+.2)+next.delay*.35;
    g.duel=next;return;
  }
  if(d.phase==='pop'&&t+1e-9>=d.pop+d.emerge){
    d.phase='peek';b.hidden=false;
  }
  if(d.phase==='peek'||d.phase==='fight'){
    checkLock(g);
  }
}
export function checkLock(g){
  const d=g.duel,p=g.player,t=g.clock,b=g.bots[d.index];
  if(!b||b.hidden||!b.hp)return;
  // First lock and the 80 ms return sample can occur in either order.
  const gradeDue=!d.grade&&d.returnMS!=null&&t+1e-9>=d.pop+d.returnMS/1000+.08;
  if((d.lockMS!=null&&!gradeDue)||!canSee(b,eye(b),p,eye(p)))return;
  if(d.visibleAt==null)d.visibleAt=t;
  if(flashOpacity(d,t)>=.95)return;
  if(gradeDue)gradeReturn(d,p,b);
  if(d.lockMS!=null)return;
  const r=dist(p,b),yaw=p.yaw+(p.zoom?p.rx:p.camX),pitch=p.pitch+(p.zoom?p.ry:p.camY-p.hurt*.003);
  if(Math.abs(wrap(angle(p,b)-yaw))<=Math.atan2(.24,r)&&
    Math.abs(Math.tan(pitch)*r+eye(p)-eye(b)+.2)<.36)d.lockMS=Math.round((t-d.visibleAt)*1000);
}
export function flashOpacity(d,t){
  if(!d?.blind||d.pop==null||t<d.pop||t>=d.pop+d.blind)return 0;
  const u=(t-d.pop)/d.blind;
  // A glancing flash starts fading almost immediately.
  const fade=clamp((1-u)/(1-.575*d.peak),0,1);
  return d.peak*fade*fade*(3-2*fade);
}
function flashOutcome(d){
  if(d.pop==null)return '未出闪';
  if(!d.real)return d.type==='dry'?'干拉':'假闪';
  return d.covered?'遮挡':d.dodged?'背闪成功':!d.wasFacing?'提前背身':'中闪';
}
export function drillHint(g){
  const d=g.duel;
  if(!d||g.ended)return '';
  if(g.loopFlash){
    const prefix='回拉  '+(g.loopResults.length+1)+' / 5  ·  ';
    if(d.cast===null)return prefix+'进入'+(d.side>0?'右':'左')+'侧走廊';
    if(d.phase==='waiting')return prefix+'等待出闪';
    if(d.phase==='flight')return prefix+'转开视角';
    return prefix+(d.dodged?'回正':d.covered?'掩体挡闪':!d.wasFacing?'提前背身':'中闪');
  }
  if(g.flashFive){
    const prefix='背闪  '+(d.index+1)+' / 5  ·  ';
    if(g.freeze)return '背闪后击杀  ·  五人依次出场';
    if(d.cast===null)return prefix+'进入'+(d.side>0?'右':'左')+'侧走廊';
    if(d.phase==='waiting'||d.phase==='flight')return prefix+'准备接敌';
    return prefix+(!d.real?'回拉击杀':d.covered?'掩体挡闪':flashOutcome(d)+' · 回拉击杀');
  }
  if(g.freeze)return '背闪后击杀  ·  每轮一人';
  if(d.cast===null)return '进入'+(d.side>0?'右':'左')+'侧走廊';
  if(d.pop==null||!d.real||g.clock-d.pop>1.38)return '';
  return d.dodged?'背闪成功  ·  回拉击杀':d.covered?'掩体挡闪':!d.wasFacing?'提前背身':'中闪 '+Math.round(d.blind*1000)+' ms';
}
export function drillReview(g){
  const d=g.duel;
  if(!d)return [];
  if(g.loopFlash)return g.loopResults.map((x,i)=>(i+1)+'  ·  '+x.portal+'  ·  '+Math.floor(x.angle)+'°  ·  '+(x.returnMS!=null?'回正 '+x.returnMS+' ms'+gradeText(x):x.covered?'掩体挡闪':x.dodged?'回正超时':!x.wasFacing?'提前背身':'中闪'));
  if(g.flashFive)return flashHistory(d).map((q,i)=>{
    const result=flashOutcome(q);
    const end=q.killMS!=null?'击杀 '+q.killMS+' ms':g.player.hp<=0?'阵亡':'未击杀';
    return (i+1)+'  ·  '+q.portal+'  ·  '+result+'  ·  '+end;
  });
  if(d.previous||d.next){
    const first=d.previous||d,second=d.next||d;
    const line=(m,i)=>{
      if(m===d.next)return '出口 2 · 未开始';
      const kill=m.killMS!=null?'击杀 '+m.killMS+' ms':m===d&&g.player.hp<=0?'阵亡':'未击杀';
      return '出口 '+i+' · '+m.portal+' · '+flashOutcome(m)+' · '+kill+gradeText(m);
    };
    const times=m=>[m.returnMS,m.lockMS].map(t=>t??'—').join('/');
    return [line(first,1),line(second,2),'回正/锁定 ms · ① '+times(first)+' · ② '+times(second)];
  }
  if(d.pop==null)return ['未出闪'];
  if(!d.real)return [d.portal+' · '+(d.type==='dry'?'直接干拉':d.fakeTurned?'假闪受骗':'识破假闪')+' · '+(d.killMS==null?'未击杀':'击杀 '+d.killMS+' ms'),'可见后锁定 '+(d.lockMS==null?'—':d.lockMS+' ms')];
  const result=d.covered?'遮挡':d.dodged?'背闪成功  ·  提前 '+d.margin+' ms':!d.wasFacing?'提前背身':'中闪 '+Math.round(d.blind*1000)+' ms';
  return [d.portal+'  ·  '+Math.floor(d.angle+1e-9)+'°  ·  '+result,
    (d.dodged?'余闪 '+Math.round(d.blind*1000)+' ms  /  ':'')+'回拉 '+(d.returnMS==null?'—':d.returnMS+' ms')+'  /  击杀 '+(d.killMS==null?'—':d.killMS+' ms'),
    '可见后锁定 '+(d.lockMS==null?'—':d.lockMS+' ms')+gradeText(d)+(d.type==='delay'?'  ·  延迟拉出':''),
    '转身反应 '+(d.reactMS==null?'—':d.reactMS+' ms')+'  /  超过 90°  '+Math.max(0,Math.round(d.angle-90))+'°'];
}
// One camera projection and curve for WebGL and Metal, including both scope
// zooms and stretch. Occlusion is evaluated per trail point, in world space.
export function paintOrb(g,m,w,h,line,disc){
  const d=g.duel;
  if(!d||g.ended||d.phase!=='flight')return;
  const t=clamp((g.clock-d.cast)/d.flight,0,1),p=g.player;
  let last=null;
  for(let i=9;i>=0;i--){
    const s=t-i*.029;if(s<0)continue;
    const a=orbAt(d,s),{x,y,z}=a;
    const q=m[3]*x+m[7]*y+m[11]*z+m[15];
    if(q<=.04||!canSee(p,eye(p),a,y)){last=null;continue}
    const u=(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/q)*w/2;
    const v=(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/q)*h/2;
    const r=clamp(h*.175/q,h*.009,h*.034)*(1+.28*t),alpha=1-i/10;
    if(last){
      line(last.u,last.v,u,v,r*1.34,0xff5b0d,.27*alpha);
      line(last.u,last.v,u,v,r*.54,0xffb53a,.9*alpha);
    }
    last={u,v};
    if(i)continue;
    for(let n=5;n>=2;n--)disc(u,v,r*n*.82,0xff650c,.072+.015*(5-n));
    disc(u,v,r*1.34,0xff6815,1);disc(u,v,r*.99,0xffc538,1);
    disc(u,v,r*.68,0xfffeed,1);
    for(let k=0;k<4;k++){
      const a=t*3.6+k*Math.PI*.5,c=Math.cos(a)*r,l=Math.sin(a)*r;
      line(u+c*1.5,v+l*1.5,u+c*2.14,v+l*2.14,.19*r,0xffed89,.96);
    }
  }
}
