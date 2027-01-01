import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {page,browser,shot}=await visit(1280,800);
const report={};
// Spawn 4 hits a ramp and spawn 5 hits the wall if we hold A for
// 685 ms. Start timing the brake at full running speed on every spawn.
async function fullStrafe(){
  await page.keyboard.down('a');
  await page.waitForFunction(()=>D.user.vx<=-214.99,null,{timeout:2400});
}
try{
 await page.waitForFunction(()=>window.D?.t>4,null,{timeout:12000});
 await page.click('#settingsBtn');await page.uncheck('#infinite');await page.fill('#sensNumber','0.87');await page.keyboard.press('Tab');
 for(const k of ['follow','leftHand','fps'])await page.check('#'+k);
 await page.click('#colors button:nth-child(2)');await page.selectOption('#quality','0');
 await page.click('#apply');await page.reload();await page.waitForFunction(()=>window.D?.t>5);
 const prefs=await page.evaluate(()=>D.prefs);assert(prefs.follow&&prefs.leftHand&&prefs.fps&&prefs.sensitivity===.87&&prefs.color===1&&prefs.quality===0);
 report.settings=prefs;
 await page.click('#difficulty [data-level="0"]');await page.click('#start');await page.waitForFunction(()=>D.owned());
 await page.waitForFunction(()=>!D.game.freeze);
 await page.keyboard.down('Control');await page.waitForTimeout(227);assert.equal(await page.evaluate(()=>D.user.duck),1);
 await page.keyboard.up('Control');await page.keyboard.down('Shift');await page.keyboard.down('d');await page.waitForTimeout(341);
 report.walk=await page.evaluate(()=>Math.hypot(D.user.vx,D.user.vz));
 assert(Math.abs(report.walk-111.8)<.1);
 await page.keyboard.up('Shift');await page.keyboard.up('d');await page.keyboard.press('KeyT');await page.waitForFunction(()=>!D.game.freeze);
 await page.mouse.down();await page.waitForTimeout(470);await page.mouse.up();
 report.fire=await page.evaluate(()=>[D.user.mag,D.user.ry,D.user.seq]);
 assert(report.fire[0]<=26&&report.fire[1]>.02);
 await shot('left');
 await page.keyboard.press('r');await page.waitForTimeout(98);
 const active=await page.evaluate(()=>[D.user.reload,document.getElementById('reloading').hidden]);assert(active[0]>2&&active[1]===false);
 await page.keyboard.press('KeyP');const paused=await page.evaluate(()=>D.game.clock);
 await page.waitForTimeout(642);assert.equal(paused,await page.evaluate(()=>D.game.clock));
 await page.click('#start');await page.waitForFunction(()=>D.owned());
 await page.waitForFunction(()=>D.user.reload===0,null,{timeout:5500});
 const reserve=await page.evaluate(()=>[D.user.reserve,D.user.mag,D.game.ended]);console.log('reload',reserve);
 if(!reserve[2])assert.deepEqual(reserve.slice(0,2),[2,30]);
 await page.keyboard.press('KeyT');await page.waitForFunction(()=>!D.game.freeze);await fullStrafe();
 await page.keyboard.down('d');await page.waitForTimeout(91);await page.mouse.down();await page.mouse.up();
 report.both=await page.evaluate(()=>D.game.lastShot);
 assert(!report.both.ok&&report.both.v>LIMIT_FLOOR());
 await page.keyboard.up('a');await page.keyboard.up('d');
 await page.keyboard.press('t');await page.waitForFunction(()=>!D.game.freeze);await fullStrafe();await page.keyboard.up('a');await page.keyboard.down('d');await page.waitForTimeout(92);
 await page.mouse.down();await page.mouse.up();await page.keyboard.up('d');report.brake=await page.evaluate(()=>D.game.lastShot);
 assert(report.brake.ok&&report.brake.opposite);
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await page.waitForFunction(()=>!D.owned()&&!D.running);console.log('controls',report,'PASS');
}finally{await browser.close()}
function LIMIT_FLOOR(){return 73.1}
