import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {steady,eye,speed,STEP} from '../src/physics.js';
import {X,Z,isFree,canSee,dist,spawn,angle,wrap,R,cover,randomStream,clamp} from '../src/arena.js';
const rng=randomStream(3456);
let total=0,late=0,stuck=0,collisions=0,errors=0,maxT=0,maxD=0,bad=null,clips=0,badmove=0;
const log=[];
const start=performance.now();
for(let i=0;i<500;i++){
 let px,pz;
 do{px=X*2*(rng()-.5);pz=Z*2*(rng()-.5)}while(!isFree(px,pz,R+.04));
 const g=new Match((id,a,b,c)=>{
    if(id==='shot'&&a.id>0){assert(steady(a));assert(canSee(a,eye(a),g.player,eye(g.player)));if(a===lastBot)lastShot=g.clock}
 },i*766+368);
 g.level=i%3;g.reset();while(g.freeze)g.step();
 const p=g.player,lastBot=g.bots[i%5];for(const b of g.bots)if(b!==lastBot)b.hp=0;
 p.x=px;p.z=pz;let lastShot=0,lastMove=0,oldPos={...lastBot},c=0;
 for(let j=0;j<25/STEP&&!g.ended;j++){
   if((i%5)===4&&j%547===0){
     p.yaw+=rng()*5-2.5;
     g.input.f=1;g.input.s=(rng()*3|0)-1;
     if(rng()<.45)g.input.jump=true;
   }
   g.input.duck=i%3===0;
   g.step();
   assert(Number.isFinite(p.x+p.z+lastBot.x+lastBot.z));
   if(p.y<.1&&!isFree(p.x,p.z,R-.005))collisions++;
   if(!isFree(lastBot.x,lastBot.z,R-.005))badmove++;
   if(lastShot>0)break;
   if(dist(lastBot,oldPos)>.45){lastMove=g.clock;oldPos={...lastBot}}
   if(g.clock-lastMove>3.4){c++;break}
 }
 const t=g.clock;
 total++;if(t>maxT)maxT=t;
 if(!lastShot){late++; if(c>0)stuck++;
   if(log.length<10)log.push({i,t,bot:g.bots.indexOf(lastBot),start:[px,pz],pos:[lastBot.x,lastBot.z],move:lastMove,goal:lastBot.ai.goal,alert:lastBot.ai.alert,sight:canSee(lastBot,eye(lastBot),p,eye(p)),route:lastBot.ai.plan});
 }
}
console.log({total,late,stuck,maxT,collisions,badmove,seconds:(performance.now()-start)/1000});console.log(JSON.stringify(log,null,1));assert.equal(stuck+badmove+collisions+late,0)
