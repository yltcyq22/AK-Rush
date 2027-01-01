import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {page,browser}=await visit(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const key=k=>page.keyboard.press(k);
const settle=()=>page.evaluate(async()=>{
  const frame=()=>new Promise(r=>requestAnimationFrame(r));
  for(let i=0;i<4;i++)await frame();
  const t=D.t;
  for(let i=0;i<10;i++)await frame();
  return D.t-t;
});
const state=()=>page.evaluate(()=>[D.game.tape.at,D.game.tape.id,D.game.tape.paused,D.t,D.game.tape.rate,D.game.tape.playing]);
try{
 await page.waitForFunction(()=>window.D?.t>=6);
 await page.evaluate(()=>{
  D.display.canvas.requestPointerLock=()=>Promise.reject(new DOMException('denied','NotAllowedError'));
 });
 await page.click('#start');await page.click('#windowPlay');
 await page.waitForFunction(()=>D.free&&D.running);
 await page.evaluate(()=>{
   D.prefs.inputMeter=true;
   for(const movementX of [1,-1])document.dispatchEvent(new MouseEvent('mousemove',{movementX}));
 });
 await page.waitForFunction(()=>!document.getElementById('inputTime').hidden);
 await page.evaluate(()=>{
   const g=D.game;g.freeze=0;g.think=()=>{};
   const b=g.bots.at(-1),p=g.player;
   Object.assign(p,{x:6,z:6});Object.assign(b,{x:6,z:-8,yaw:Math.PI});
   for(const actor of g.bots)actor.hidden=actor!==b;
   for(let i=0;i<2400;i++){
     if(i===520)b.ai.firstSeen=g.clock;
     if(i>=520)b.ai.seen=g.clock;
     if(i>730)g.observe(b);
     g.step();
   }
   p.hp=1;g.botRandom=()=>0;g.shoot(b);g.pinned=true;
   D.ui.render();D.paint();
 });
 await key('k');
 await page.waitForFunction(()=>D.game.tape.playing&&D.game.tape.paused,null,{timeout:6500});
 const quiet=[await settle()];
 const a=await state();
 await key('j');await page.waitForFunction(n=>D.t>n,a[3],{timeout:1400});
 const b=await state();assert.notEqual(a[1],b[1]);assert(b[2]);
 await key('l');await page.waitForFunction(()=>document.getElementById('replayView').textContent.includes('0.25x'));
 await key('ArrowRight');const c=await state();
 assert(c[0]>a[0]&&c[2]&&c[4]===.25);
 await page.mouse.move(540,452);await page.mouse.down();
 await page.mouse.move(645,452,{steps:5});await page.mouse.up();
 const d=await state();assert(d[0]>c[0]&&d[2]);
 quiet.push(await settle());
 const old=await state();await page.setViewportSize({width:1152,height:768});
 await page.waitForFunction(n=>D.t>n,old[3],{timeout:1600});
 quiet.push(await settle());
 const guide=()=>page.evaluate(()=>{
   const c=document.getElementById('guideOverlay');
   return [c.hidden,c.width,c.height,window.playingClears];
 });
 await page.evaluate(()=>{
   const ctx=document.getElementById('guideOverlay').getContext('2d');
   const clear=ctx.clearRect.bind(ctx);
   window.playingClears=0;
   ctx.clearRect=(...args)=>{
     if(!D.game.tape.paused)window.playingClears++;
     return clear(...args);
   };
 });
 assert.deepEqual(await guide(),[false,1152,768,0]);
 await key('Space');assert((await settle())>0);
 assert.deepEqual(await guide(),[true,1152,768,0]);
 await key('Space');quiet.push(await settle());
 assert.deepEqual(await guide(),[false,1152,768,0]);
 await key('k');assert((await settle())>0);assert(!(await state())[5]);
 const hidden=await page.evaluate(()=>document.getElementById('inputTime').hidden);
 await key('k');await key('ArrowRight');quiet.push(await settle());
 // Grab a running tape between two draws. The cursor must reflect the
 // mouse-down time even when no render callback has occurred in between.
 const grab=await page.evaluate(()=>{
   const tape=D.game.tape,start=performance.now()+5;
   D.advance(start);
   tape.seek(0);tape.rate=1;tape.paused=false;
   const t=start+80;
   Object.defineProperty(performance,'now',{configurable:true,value:()=>t});
   for(const type of ['mousedown','mouseup']){
     const e=new MouseEvent(type,{button:0,bubbles:true});
     Object.defineProperty(e,'timeStamp',{value:t});
     D.display.canvas.dispatchEvent(e);
   }
   delete performance.now;
   return [tape.at,tape.still];
 });
 console.log('At mouse down',grab,'old input hidden',hidden);
 assert(hidden);
 assert(grab[1]&&Math.abs(grab[0]-.08)<.0011);
 await key('b');await page.waitForFunction(()=>D.game.retrying&&!D.game.tape.playing&&!D.game.ended);
 assert((await settle())>0);
 console.log('Idle frames per 10 refreshes',quiet);
 assert.deepEqual(errors,[]);
 assert(quiet.every(n=>n===0));
 console.log('PASS auto-pause, swap, slow motion, single step, scrub, resize, play, exit and B replay');
}finally{await browser.close()}
