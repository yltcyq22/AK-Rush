import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {page,browser}=await visit(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
 await page.waitForFunction(()=>window.D?.t>=4);
 await page.click('[data-drill="2"]');await page.click('[data-kind="2"]');
 await page.click('#start');await page.waitForFunction(()=>D.owned());
 const r=await page.evaluate(()=>{
   D.freeze();
   const g=D.game,p=g.player,d=g.drill,orb=document.getElementById('fireOrb'),plot=document.getElementById('coursePlot');
   g.freeze=0;g.think=()=>{};
   const title=()=>document.getElementById('routeGuide').textContent;
   let n=0,b=0;
   for(const cv of [orb,plot]){
     const c=cv.getContext('2d'),old=c.clearRect;
     c.clearRect=function(...args){if(cv===orb)n++;else b++;return old.apply(this,args)};
   }
   D.ui.render();
   const visit=(count=1,step=0)=>{
     n=b=0;
     for(let i=0;i<count;i++){g.clock+=step;D.ui.render()}
     return [n,b,orb.hidden];
   };
   const idle=visit(240,1/240);
   n=b=0;
   for(let frame=0;frame<240;frame++){
     for(let tick=0;tick<4;tick++)g.step();
     D.ui.render();
   }
   const live=[n,b,orb.hidden];
   p.yaw+=.2;const aim=visit();p.x+=.2;const move=visit();
   d.path.push({x:p.x,z:p.z});const trail=visit();
   d.left--;visit();const count=title(),left=d.left;
   d.left=0;const gate=visit();
   p.zoom=1;const scoped=visit();p.zoom=0;
   d.turn=true;d.exit={x:-d.exit.x,z:d.exit.z};const swap=visit(),turn=title();
   g.noGuide=true;const hide=visit();g.noGuide=false;
   d.turn=false;d.leg=-1;d.left=5;const back=visit(),label=title();
   g.ended=true;g.death={};g.lastEnemy=g.bots[0];
   const death=visit(),note=title(),quiet=visit(10,.01);
   return {idle,live,aim,move,trail,count,left,gate,scoped,swap,turn,hide,back,label,death,note,quiet};
 });

 assert.deepEqual(errors,[]);
 assert.deepEqual(r.idle,[0,0,true]);
 assert.equal(r.live[0],0);assert(r.live[1]>0&&r.live[1]<=17&&r.live[2]);
 for(const v of [r.aim,r.move,r.trail,r.back,r.death])assert.deepEqual(v,[0,1,true]);
 assert(r.count.includes('剩余 '+r.left+' 人'));
 assert.deepEqual(r.gate,[1,1,false]);assert.deepEqual(r.scoped,[0,0,true]);
 assert.deepEqual(r.swap,[1,1,false]);assert(r.turn.includes('换边'));
 assert.deepEqual(r.hide,[0,0,true]);assert(r.label.includes('回程'));
 assert(r.note.includes('致命枪线'));assert.deepEqual(r.quiet,[0,0,true]);
 console.log('PASS preaim gate, same-tick route, turn, death and live plot paints per 240 frames',r.live[1]);
}finally{await browser.close()}
