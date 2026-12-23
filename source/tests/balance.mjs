import { Match } from '../src/match.js';
import {steady,eye,speed} from '../src/physics.js';
import {isFree,canSee,dist,spawn,angle,wrap,R} from '../src/arena.js';
import assert from 'node:assert/strict';
const round=x=>Math.round(x*100)/100;
const avg=a=>round(a.reduce((p,v)=>p+v,0)/a.length),quant=(a,p)=>round([...a].sort((a,b)=>a-b)[Math.floor((a.length-1)*p)]);
for(const level of [0,1,2]){
  for(const skill of [0,.54,.34]){
    const times=[],firstHits=[],kills=[],firstSeen=[],wins=[],shots=[],encounters=[];
    for(let i=0;i<66;i++){
      const hits=[],seen=new Map();let sb=0;
      const game=new Match((event,a,h)=>{
        if(event==='shot'&&a.id){assert(steady(a));sb++;if(h.target)hits.push(game.clock);}
      },i*1452+23482);
      game.level=level;game.reset();while(game.freeze)game.step();
      let focus=null,next=0,previous=0;
      for(let t=0;t<1000*25&&!game.ended;t++){
        const p=game.player;
        for(const b of game.bots){
          if(b.hp>0&&canSee(p,eye(p),b,eye(b))&&!seen.has(b.id))seen.set(b.id,game.clock);
          if(!isFree(b.x,b.z,R-.0001))throw new Error('bad collider '+JSON.stringify(b));
        }
        if(skill){
          const visible=game.bots.filter(b=>b.hp>0&&canSee(p,eye(p),b,eye(b))&&Math.abs(wrap(angle(p,b)-p.yaw))<1.12);
          visible.sort((a,b)=>dist(p,a)-dist(p,b));
          if(!visible.includes(focus)){focus=visible[0];next=game.clock+skill;}
          if(focus&&game.clock>next){
            p.yaw=angle(p,focus);p.pitch=Math.atan2(eye(focus)-eye(p),dist(p,focus));game.input.tap=true;next=game.clock+skill*.91;
          }
          if(!focus&&game.clock-previous>1.2){p.yaw=wrap(p.yaw+.00256)}else if(focus)previous=game.clock;
        }
        game.step();
      }
      shots.push(sb);firstHits.push(hits[0]??25);times.push(game.clock);wins.push(game.win?1:0);encounters.push(seen.size);
      kills.push(game.stats.kills);firstSeen.push([...seen.values()].sort((a,b)=>a-b));
    }
    console.log({level,skill,avg:avg(times),p10:quant(times,.1),p90:quant(times,.9),firstHit:quant(firstHits,.5),shots:avg(shots),seen:avg(encounters),kills:avg(kills),wins:avg(wins),sight:skill?undefined:[0,1,2,3,4].map(i=>quant(firstSeen.map(a=>a[i]??25),.5))});
  }
}
