import {clamp,dist,canSee,FIRST_EDGE,angle,wrap} from './arena.js';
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
export function makeDrill(g,rng){
  const side=g.flashSide,idx=Math.floor(rng()*3),exit=exits[idx];
  const world=([x,z])=>({x:side*x,z});
  const delay=g.flashRandom?.85+rng()*1.5:.3+rng()*.62;
  return {side,idx,portal:exit.name,spawn:world(exit.start),path:exit.path.map(world),
    arc:exit.arc.map(world),delay,cast:g.flashRandom?delay:null,phase:'waiting',pop:null,
    emerge:.064+.07*rng(),spot:null,wasFacing:false,turned:null,margin:null,dodged:false,blind:0,peak:0,angle:0,
    covered:false,visibleAt:null,killMS:null,returnMS:null};
}
export function orbAt(d,t){
  const [a,b,c]=d.arc,u=1-t;
  return {x:u*u*a.x+2*t*u*b.x+t*t*c.x,z:u*u*a.z+2*t*u*b.z+t*t*c.z,
    y:1.67+.48*t+1.18*t*u};
}
export function inLane(g){
  const p=g.player,x=p.x*g.flashSide;
  return x>FIRST_EDGE+.32&&p.z<11.5&&dist(p,g.origin)>.32&&
    canSee(p,eye(p),{x:6.95*g.flashSide,z:-6.5},1.58);
}
export function viewAngle(p,s){
  const pitch=p.pitch+(p.zoom?p.ry:p.camY-p.hurt*.003),yaw=p.yaw+(p.zoom?p.rx:p.camX);
  const x=s.x-p.x,z=s.z-p.z,y=s.y-eye(p);
  const dot=(Math.cos(pitch)*(x*Math.sin(yaw)-z*Math.cos(yaw))+Math.sin(pitch)*y)/Math.max(.001,Math.hypot(x,y,z));
  return Math.acos(clamp(dot,-1,1))/DEG;
}
export function updateDrill(g){
  const d=g.duel,p=g.player,b=g.bots[0],t=g.clock;
  if(d.phase==='waiting'){
    if(d.cast===null&&inLane(g))d.cast=t+d.delay;
    if(d.cast===null||t+1e-9<d.cast)return;
    d.phase='flight';d.cast=t;d.spot=orbAt(d,1);
    g.emit('cast',d.arc[0]);
  }
  if(d.phase==='flight'){
    const look=viewAngle(p,d.spot);
    // A turn must cross the scoring boundary during flight. Starting at
    // 70–89 degrees reduces exposure, but holding there earns no dodge.
    if(look+1e-9<DODGE_ANGLE){d.wasFacing=true;d.turned=null}
    else if(d.wasFacing&&d.turned==null)d.turned=t;
    if(t+1e-9<d.cast+.5)return;
    d.phase='pop';d.pop=t;d.angle=look;
    d.covered=!canSee(p,eye(p),d.spot,d.spot.y);
    d.dodged=!d.covered&&d.turned!=null;
    if(d.dodged)d.margin=Math.round((t-d.turned)*1000);
    d.peak=d.covered||look+1e-9>=CLEAR_ANGLE?0:flashStrength(look);
    d.blind=MAX_BLIND*d.peak*d.peak;
    g.stats.flashes++;if(d.dodged)g.stats.dodges++;if(d.covered)g.stats.covered++;
    g.emit('pop',d.spot,d.blind,d.peak);
  }
  if(d.returnMS==null&&d.dodged&&Math.abs(wrap(angle(p,b)-p.yaw))<20*DEG&&Math.abs(p.pitch)<.35)
    d.returnMS=Math.round((t-d.pop)*1000);
  if(d.phase==='pop'&&t+1e-9>=d.pop+d.emerge){
    d.phase='peek';b.hidden=false;
  }
  if(d.phase==='peek'||d.phase==='fight'){
    if(d.visibleAt==null&&canSee(b,eye(b),p,eye(p)))d.visibleAt=t;
  }
}
export function flashOpacity(d,t){
  if(!d?.blind||d.pop==null||t<d.pop||t>=d.pop+d.blind)return 0;
  const u=(t-d.pop)/d.blind;
  // A glancing flash starts fading almost immediately.
  const fade=clamp((1-u)/(1-.575*d.peak),0,1);
  return d.peak*fade*fade*(3-2*fade);
}
export function drillHint(g){
  const d=g.duel;
  if(!d||g.ended)return '';
  if(g.freeze)return '背闪后击杀  ·  每轮一人';
  if(d.cast===null)return '进入'+(d.side>0?'右':'左')+'侧走廊';
  if(d.pop==null||g.clock-d.pop>1.38)return '';
  return d.dodged?'背闪成功  ·  回拉击杀':d.covered?'掩体挡闪':!d.wasFacing?'提前背身':'中闪 '+Math.round(d.blind*1000)+' ms';
}
export function drillReview(g){
  const d=g.duel;
  if(!d)return [];
  if(d.pop==null)return ['未出闪'];
  const result=d.covered?'遮挡':d.dodged?'背闪成功  ·  提前 '+d.margin+' ms':!d.wasFacing?'提前背身':'中闪 '+Math.round(d.blind*1000)+' ms';
  return [d.portal+'  ·  '+Math.floor(d.angle+1e-9)+'°  ·  '+result,
    (d.dodged?'余闪 '+Math.round(d.blind*1000)+' ms  /  ':'')+'回拉 '+(d.returnMS==null?'—':d.returnMS+' ms')+'  /  击杀 '+(d.killMS==null?'—':d.killMS+' ms')];
}
// One camera projection and curve for WebGL and Metal, including both scope
// zooms and stretch. Occlusion is evaluated per trail point, in world space.
export function paintOrb(g,m,w,h,line,disc){
  const d=g.duel;
  if(!d||g.ended||d.phase!=='flight')return;
  const t=clamp((g.clock-d.cast)*2,0,1),p=g.player;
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
