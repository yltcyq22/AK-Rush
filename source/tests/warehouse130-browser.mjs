import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {browser,page,shot}=await visit(1280,720),errors=[];
page.on('pageerror',e=>errors.push(e.message));
const wait=()=>page.waitForTimeout(270);
const click=s=>page.click(s,{timeout:3200});
const pick=i=>click('[data-kind="'+i+'"]');
const ready=()=>page.waitForFunction(()=>window.D?.t>=4);
try{
 await ready();await click('[data-drill="2"]');
 for(const [kind,n,min,max] of [[7,4,2,5],[8,3,2,3],[9,5,2,5],[10,5,1,5]]){
   await pick(kind);await wait();
   assert.equal(await page.locator('#tacticCount button:visible').count(),max-min+1);
   await click('#tacticCount button[value="'+n+'"]');await wait();
   const info=await page.evaluate(()=>[D.game.count,D.game.bots.length,D.game.actors.length,document.querySelector('#briefCount').textContent]);
   assert.deepEqual(info,[n,n,n+(kind===10?2:1),(kind===10?2:1)+' V '+n]);
   if(kind===8||kind===10)await shot('size130-'+kind);
 }
 assert.equal(await page.innerText('[data-kind="8"]'),'手撕三架');
 await click('#start');await page.waitForFunction(()=>D.owned());
 await page.keyboard.press('KeyP');await page.waitForSelector('#pauseTitle');
 await click('#tacticCount button[value="4"]');
 assert.match(await page.innerText('#pauseData'),/2 V 4/);
 await click('#tacticCount button[value="5"]');
 await page.reload();await ready();
 for(const [kind,n] of [[7,4],[8,3],[9,5],[10,5]]){
   await pick(kind);assert.equal(await page.evaluate(()=>D.game.count),n);
 }
 for(const [width,height] of [[1280,720],[1024,600],[800,450],[390,800]]){
   await page.setViewportSize({width,height});await wait();
   const rect=await page.locator('#tacticRow').boundingBox();assert(rect&&rect.x>=-1&&rect.x+rect.width<=width+1);
   for(const b of await page.locator('#tacticCount button:visible').all()){
     assert(await b.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   }
 }
 await page.setViewportSize({width:1280,height:720});await pick(1);
 assert(!await page.isVisible('#tacticRow'));await click('[data-drill="1"]');await wait();
 assert.equal(await page.evaluate(()=>D.game.count),5);
 await click('#loopBtn');assert.deepEqual(await page.evaluate(()=>[D.game.count,D.game.loopFlash]),[0,true]);
 await click('#loopBtn');await click('[data-drill="0"]');await click('#duelTypes button[value="2"]');await wait();
 assert.equal(await page.evaluate(()=>D.game.level),0);
 await shot('survival130');await click('#start');await page.waitForFunction(()=>D.owned());
 const stages=await page.evaluate(()=>{
   D.freeze();const g=D.game;g.freeze=0;
   return [0,9,10,19,20,180].map(k=>{
    g.stats.kills=k;g.emit('kill',g.player,g.bots[0],'head');D.ui.render();
    return document.querySelector('#rndLabel').textContent;
   });
 });
 assert.deepEqual(stages.map(s=>s.trim().slice(-2)),['热身','热身','标准','标准','挑战','挑战']);
 assert.deepEqual(errors,[]);
 console.log('PASS 10.30 tactical selectors, persistence, 4 viewports, flash warmup and capped survival HUD');
}finally{await browser.close()}
