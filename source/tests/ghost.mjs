import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {plotReview,reviewText} from '../src/training.js';
import {updateCourse} from '../src/course.js';
import {loseDuel} from './preaim-fixture.mjs';
import {trainingRecord} from '../src/analysis.js';
function validate(g){
 const r=g.ghost;
 assert(g.ghostPage&&g.retrying&&r.ghost);
 assert.equal(trainingRecord(g),null);
 assert.match(reviewText(r)[0],/双轨/);
 const coords=[];
 plotReview(r,208,(x,y,a,b)=>coords.push(x,y,a,b),(x,y)=>coords.push(x,y));
 assert(coords.length>4&&coords.every(c=>c>=-1e-6&&c<=208.0001));
 assert.equal(r.items[0].color,0xff7379);
 assert.equal(r.items[1].color,0x55acff);
 assert(r.items[0].first);
}
for(const leg of [1,-1])for(const auto of [true,false]){
 const g=new Match(undefined,18);g.configure({practice:2,level:1,prep:0});g.reset();
 if(leg<0){
  const d=g.drill;
  for(const b of g.bots)b.hp=0;
  d.left=0;Object.assign(g.player,d.exit);updateCourse(g);
  Object.assign(g.player,d.exit);updateCourse(g);assert.equal(d.leg,-1);
 }
 loseDuel(g);assert(g.ghostOrigin&&!g.ghostPage);
 if(auto){g.prep=1;g.reset('auto')}
 assert(g.rewind());g.freeze=0;assert.equal(g.drill.leg,leg);
 for(let i=0;i<68;i++)g.step();
 g.tracePath.mark('stop',g.player,g.clock);g.finish(true);validate(g);
 assert(g.ghost.items[1].stop);
 g.reset('manual');assert(!g.ghostOrigin&&!g.ghostPage);
}
{
 const g=new Match(undefined,71);g.configure({practice:0,level:2,prep:0});g.reset();
 g.input.s=1;
 for(let i=0;i<16000&&!g.ended;i++)g.step();
 assert(g.death&&g.checkpoint.ghost);
 assert(g.rewind());g.input.s=0;
 for(let i=0;i<50&&!g.ended;i++)g.step();
 g.finish(true);validate(g);
 assert(g.ghost.items[0].path.length<=145);
}
console.log('PASS ghost both sides, countdown and death snapshots, color, bounds, B unrated and clean T');
