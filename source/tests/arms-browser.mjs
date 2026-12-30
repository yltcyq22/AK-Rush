import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
const {page,browser,shot}=await visit(1366,768);
const errors=[];page.on('pageerror',e=>errors.push(e));
const state=()=>page.evaluate(()=>{const p=D.user;return [p.weapon,p.mag,D.game.bots.length,p.zoom,D.game.stats.shots]});
const ready=()=>page.waitForFunction(()=>window.D?.t>4,null,{timeout:8000});
async function scopeCheck(){
 const [h,v]=await page.evaluate(()=>['.lens i','.lens b'].map(q=>{
   const el=document.querySelector(q),r=el.getBoundingClientRect(),css=getComputedStyle(el);
   return [r.x+r.width/2-innerWidth/2,r.y+r.height/2-innerHeight/2,r.width,r.height,css.backgroundImage,css.backgroundColor];
 }));
 for(const line of [h,v]){
   assert(Math.abs(line[0])<.05&&Math.abs(line[1])<.05);
   assert.equal(line[4],'none');assert.equal(line[5],'rgb(4, 5, 9)');
 }
 assert(h[2]>700&&h[3]>=2&&v[2]===h[3]&&v[3]===h[2]);
 assert(!await page.isVisible('#aimPoint'));
}
try{
 await ready();await shot('10menu');
 await page.click('#settingsBtn');await page.uncheck('#infinite');await page.click('#apply');
 for(const n of [4,3]){
   await page.click('[data-count="'+n+'"]');assert.equal(await page.locator('#enemies .botMark').count(),n);
 }
 await page.click('[data-primary="awp"]');await page.click('[data-level="0"]');
 await page.reload();await ready();
 assert.deepEqual(await state(),['awp',5,3,0,0]);
 await shot('10awpmenu');
 await page.click('#start');await page.waitForFunction(()=>D.owned());
 await page.evaluate(()=>{for(const b of D.game.bots)b.ai.wake=100});
 await page.waitForFunction(()=>!D.game.freeze);await shot('10awp');
 await page.mouse.click(650,365,{button:'right'});await page.waitForTimeout(220);
 assert.equal((await state())[3],1);await scopeCheck();await shot('10scope');
 await page.keyboard.press('KeyV');await page.waitForTimeout(220);assert.equal((await state())[3],2);await scopeCheck();await shot('10scope2');
 await page.mouse.click(650,365);await page.waitForTimeout(170);assert.deepEqual(await state(),['awp',4,3,0,1]);
 await page.waitForFunction(()=>D.user.zoom===2,null,{timeout:2700});
 await page.keyboard.press('2');await page.waitForFunction(()=>D.user.weapon==='deagle'&&!D.user.draw);
 assert.deepEqual(await state(),['deagle',7,3,0,1]);await shot('10deagle');
 await page.mouse.down();await page.waitForTimeout(550);await page.mouse.up();
 assert.deepEqual(await state(),['deagle',6,3,0,2]);
 await page.keyboard.press('q');assert.deepEqual(await state(),['awp',4,3,0,2]);
 await page.keyboard.press('3');await page.keyboard.press('1');assert.equal((await state())[0],'awp');
 await page.keyboard.press('p');await page.waitForFunction(()=>D.mode==='paused');await shot('10pause');
 await page.click('[data-count="4"]');await page.click('[data-primary="ak"]');
 await page.click('#start');await page.waitForFunction(()=>D.owned());
 assert.deepEqual(await state(),['ak',30,4,0,0]);
 await page.waitForFunction(()=>!D.game.freeze);await shot('10ak');
 await page.keyboard.press('p');await page.waitForFunction(()=>D.mode==='paused');
 for(const [width,height] of [[1280,720],[1024,640],[800,500],[720,460],[390,780]]){
   await page.setViewportSize({width,height});await page.waitForTimeout(98);
   const layout=await page.evaluate(()=>{const rect=q=>document.querySelector(q).getBoundingClientRect();return [rect('.intro').top-rect('header').bottom,rect('footer').top-rect('.intro').bottom,rect('.intro').right]});
   console.log(width,height,layout);await shot('10size'+width);
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: UI, persistence, counts, both zoom levels, bolt, deagle, independent magazines, pause loadout, re-entry');
}finally{await browser.close()}
