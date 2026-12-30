import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {page,browser,shot}=await visit(1280,720);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const ready=()=>page.waitForFunction(()=>window.D?.t>=5);
const launch=async()=>{await page.click('#start');await page.waitForFunction(()=>D.owned())};
const snap=async id=>{await page.waitForTimeout(250);await shot(id)};
const reload=async()=>{await page.reload();await ready()};
try{
 await ready();
 await page.click('#settingsBtn');await page.selectOption('#prep','0');await page.uncheck('#rawInput');await page.click('#apply');
 await page.click('[data-drill="2"]');await page.click('[data-kind="4"]');await launch();
 const meta=await page.evaluate(()=>{
   const g=D.game;g.reset();g.rng=()=>0;g.scope();g.scope();
   while(!g.flick.exposed)g.step();
   const p=g.player,b=g.bots[0];for(let i=0;i<120;i++)g.step();
   const a=Math.atan2(b.x-p.x,p.z-b.z),scale=.022*D.prefs.sensitivity*Math.PI/180/9;
   D.thaw();
   const dx=Math.round(a/scale),extra=Math.sign(dx)*430;
   const first=new MouseEvent('mousemove',{movementX:dx+extra,bubbles:true});
   const back=new MouseEvent('mousemove',{movementX:-extra,bubbles:true});
   document.dispatchEvent(first);document.dispatchEvent(back);
   g.triggerDown();g.input.shoot=false;D.freeze();D.ui.render();D.paint();
   return [g.win,g.flick.reversals,g.flick.entryMS,g.flick.entryShotMS];
 });
 assert(meta[0]&&meta[1]===1&&meta[2]>=120&&meta[3]>=0,JSON.stringify(meta));
 assert.match(await page.innerText('#duelResult'),/出场到入镜.*入镜到首枪/);
 await snap('zoom1151');
 await reload();await page.click('[data-kind="3"]');await page.click('[data-primary="awp"]');
 await launch();
 const result=await page.evaluate(()=>{
   D.freeze();const g=D.game;
   g.reset();g.rng=()=>0;
   const primary=g.recordIndex;
   g.weaponKey('Digit2');
   const tick=n=>{while(n-->0&&!g.ended)g.step()};
   tick(999);
   if(!g.player.draw)throw Error('early Deagle draw');
   tick(1);
   if(g.player.draw)throw Error('late Deagle draw');
   for(const b of g.bots){
     const p=g.player;p.yaw=Math.atan2(b.x-p.x,p.z-b.z)-p.rx;p.pitch=-p.ry;
     g.triggerDown();g.input.shoot=false;tick(225);
   }
   D.ui.render();D.paint();
   return [g.win,g.transferGun,g.recordIndex,D.prefs.best[primary],D.prefs.best[g.recordIndex]];
 });
 assert(result[0]&&result[1]==='deagle'&&!result[3]&&result[4]>0,JSON.stringify(result));
 assert.match(await page.innerText('#duelResult'),/转火计分.*沙鹰/);
 await snap('transfer1151');
 await page.evaluate(()=>D.pause());await page.waitForSelector('#pauseTitle');
 assert.match(await page.innerText('#drillRule'),/沙鹰/);
 await page.click('#toMenu');assert.match(await page.innerText('#drillRule'),/沙鹰/);
 await reload();
 assert.match(await page.innerText('#drillRule'),/沙鹰/);assert(!await page.isVisible('#pb'));
 await page.click('[data-drill="0"]');await page.click('[data-primary="ak"]');await launch();
 await page.evaluate(()=>{
   D.freeze();const g=D.game;
   g.reset();g.think=()=>{};g.rng=()=>0;
   const p=g.player,b=g.bots[0];Object.assign(p,{x:6,z:6,yaw:0,pitch:0});
   for(const t of g.bots)t.hidden=t!==b;Object.assign(b,{x:6,z:-6});
   g.freeze=10;g.triggerDown();for(let i=0;i<11;i++)g.step();g.input.shoot=false;g.finish(false);
   D.ui.render();D.paint();
 });
 assert.match(await page.innerText('#duelResult'),/预开枪/);
 await reload();await page.click('#openLog');
 await page.selectOption('#reportMode','transfer_deagle');
 assert.match(await page.innerText('#reportTotal'),/^1 局/);
 await page.selectOption('#reportMode','transfer_awp');assert(await page.isVisible('#emptyLog'));
 await page.selectOption('#reportMode','duel');assert.match(await page.innerText('#logCells'),/预开枪占比\s*100/);
 assert(!/首枪反应/.test(await page.innerText('#logCells')));
 await page.selectOption('#reportMode','scope');
 assert.match(await page.innerText('#logCells'),/出场到入镜/);
 await page.selectOption('#reportMode','');await snap('archive1151');
 await page.keyboard.press('Escape');await page.click('[data-drill="1"]');
 await page.click('#variant');await launch();
 await page.evaluate(()=>{
   D.freeze();const g=D.game;g.configure({...D.prefs,classicFlash:true});
   for(let i=0;i<200;i++){
     g.reset();if(!g.duel.next)continue;
     const prev=g.duel;prev.dodged=true;prev.pop=.5;prev.returnMS=195;prev.lockMS=153;
     g.stats.kills=1;g.clock=1.2;g.nextExit();g.clock=3;g.player.hp=0;
     Object.assign(g.duel,{dodged:true,pop:1.95,returnMS:171,lockMS:247});
     g.death={enemy:'NOVA',meters:'15.2',damage:0,seen:2500,reaction:null,reason:'未向该目标开火'};
     g.finish(false);D.ui.render();D.paint();return;
   }
   throw Error('no double flash');
 });
 assert.match(await page.innerText('#result'),/第二个出口阵亡/);
 assert.match(await page.innerText('#duelResult'),/出口 1.*背闪成功.*击杀\s*700.*\n出口 2.*背闪成功.*阵亡/);await snap('double1151');
 await page.setViewportSize({width:720,height:460});await page.waitForTimeout(130);
 const box=await page.locator('.resultBox').boundingBox();
 assert(box.y>=0&&box.y+box.height<=461,JSON.stringify(box));
 assert.deepEqual(errors,[]);
 console.log('PASS 10.15.1 browser raw events, scope time, weapon records, prefire, diary and dual flash review');
}finally{await browser.close()}
