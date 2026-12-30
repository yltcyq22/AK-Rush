import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
const {page,browser,shot}=await visit(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8500);
const click=s=>page.click(s),key=k=>page.keyboard.press(k);
const locked=()=>page.waitForFunction(()=>D.owned());
const menu=async()=>{
  await key('p');await page.waitForSelector('#pauseTitle');
  await page.waitForFunction(()=>!D.owned());await click('#toMenu');
};
try{
  await page.waitForFunction(()=>window.D?.t>3);
  await click('#openPlan');await click('#smartPlan');
  assert.match(await page.innerText('#advice'),/平时练任意模式/);
  assert(!/先测|单独测试/.test(await page.innerText('#advice')));
  await page.focus('#regularPlan');await key('End');assert(await page.evaluate(()=>document.activeElement.id==='smartPlan'));
  await click('#closePlan');
  await page.evaluate(()=>{
    localStorage.setItem('akRush.days.v1.2026-08-04',JSON.stringify({
      staticBall_3_1:{rounds:6,ballRounds:6,ballHits:20,ballClicks:100},
      brakeBall_1_1:{rounds:5,ballRounds:5,brakeClicks:60,brakeValid:23,brakeHits:21},
      placement:{rounds:8,rangeFirst:90,rangeOpen:53,rangeRounds:8},
      preaim:{rounds:7,course:7,walkFail:1},
      duel:{rounds:18,left:42,leftReady:41,first:90,openHits:80}
    }));
    localStorage.setItem('akRush.learning.v1',JSON.stringify([{left:[0,200]}]));
  });
  await page.reload();await page.waitForFunction(()=>window.D?.t>3);
  await click('#openPlan');
  const advice=await page.innerText('#advice');
  assert.match(advice,/5 种模式.*44 局/);assert.match(advice,/静态点球 20\/100.*点球急停 23\/60.*站桩首发 53\/90/);
  assert.equal(await page.locator('#sessions button').count(),3);
  await page.waitForTimeout(650);
  assert(await page.evaluate(()=>{
    const b=id=>document.querySelector('#planTabs '+id).getBoundingClientRect();
    const one=b('.puck'),two=b('#smartPlan');
    return Math.abs(one.left-two.left)<2&&Math.abs(one.width-two.width)<2;
  }));
  await shot('profile1264');
  await click('#sessions button:first-child');await locked();
  assert.deepEqual(await page.evaluate(()=>D.game.plan.slots.map(s=>s[0])),['staticBall','brakeBall','placement']);
  for(const [i,name] of ['静态点球','急停点球','站桩定位'].entries()){
    await page.waitForFunction(i=>D.game.plan.i===i&&!D.game.ended,i);
    await page.waitForSelector('#planClock');
    await page.waitForFunction(name=>document.querySelector('#planClock').innerText.includes(name),name);
    if(i===0){
      await key('p');await page.waitForSelector('#pauseTitle');await page.waitForFunction(()=>!D.owned());
      assert.match(await page.innerText('#pauseData'),/静态点球/);
      await click('#start');await locked();
    }
    await page.evaluate(()=>{
      const g=D.game;g.freeze=0;
      if(!g.ballMode)g.player.pitch=1;
      g.triggerDown();g.input.shoot=false;
      if(g.ballMode){g.plan.left=20;g.player.balls.ticks=29980}
      else g.plan.left=20;
    });
    await page.waitForSelector('#end');
    assert.equal(await page.evaluate(()=>D.game.plan.left),0);
    if(i<2)await key('Enter');
  }
  assert.equal(await page.evaluate(()=>D.game.plan.done),true);
  await menu();await click('#openPlan');
  assert.match(await page.innerText('#advice'),/5 种模式.*47 局/);
  await click('#lastPlan');assert.match(await page.innerText('#planTotals'),/3 局$/);
  const rows=await page.innerText('#planRows');
  assert.match(rows,/点球命中/);assert.match(rows,/急停并命中/);assert.match(rows,/定位首发/);
  await click('#repeatPlan');await locked();assert(await page.evaluate(()=>D.game.ballMode&&!D.game.ballStop));
  await menu();assert.deepEqual(errors,[]);
  console.log('PASS 10.26.4 Chrome archived skills, no assessment, plan clocks, switching, recap and repeat');
}finally{await browser.close()}
