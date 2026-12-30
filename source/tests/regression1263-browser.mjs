import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
const {page,browser,shot}=await visit(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8000);
const click=s=>page.click(s),key=k=>page.keyboard.press(k);
const locked=()=>page.waitForFunction(()=>D.owned());
const menu=async()=>{
  await key('p');await page.waitForSelector('#pauseTitle');
  await page.waitForFunction(()=>!D.owned());await click('#toMenu');
};
try{
  await page.waitForFunction(()=>window.D?.t>3);
  await page.evaluate(()=>{
    localStorage.setItem('akRush.lastPlan.v1','{');
    localStorage.setItem('akRush.learning.v1',JSON.stringify([{left:[0,12],near:[0,8],far:[0,6]}]));
  });
  await click('#openPlan');assert(!await page.isVisible('#lastPlan'));
  await click('#smartPlan');await click('#sessions button:first-child');await locked();
  const slots=await page.evaluate(()=>D.game.plan.slots);
  assert.deepEqual(slots,[['stop',2,-1],['near',2,0],['far',1,0]]);
  for(let i=0;i<3;i++){
    await page.waitForFunction(i=>D.game.plan.i===i&&!D.game.ended,i);
    await page.evaluate(i=>{
      const g=D.game;g.freeze=0;g.plan.left=0;
      Object.assign(g.metrics,[{stopsHit:1,stops:2},{nearHits:2,near:2},{farHits:0,far:1}][i]);
      g.finish(i!==2);
    },i);
    await page.waitForSelector('#end');
    if(i<2){
      assert.equal(await page.evaluate(()=>localStorage.getItem('akRush.lastPlan.v1')),'{');
      await key('Enter');
    }
  }
  const saved=await page.evaluate(()=>localStorage.getItem('akRush.lastPlan.v1'));
  assert.deepEqual(JSON.parse(saved).slots,slots);
  await menu();await page.reload();await page.waitForFunction(()=>window.D?.t>3);
  await click('#openPlan');await click('#lastPlan');await page.waitForSelector('#repeatPlan');
  assert.match(await page.innerText('#planTotals'),/3 局 2 胜/);
  const results=await page.innerText('#planRows');
  for(const label of ['左拉急停','1 / 2','近点首枪','2 / 2','远点首枪','0 / 1'])assert(results.includes(label),label);
  assert(!await page.isVisible('#sessions'));await page.waitForTimeout(410);
  await shot('recap1263');
  await click('#regularPlan');assert(!await page.isVisible('#repeatPlan'));await click('#lastPlan');
  await page.setViewportSize({width:800,height:500});
  await page.waitForTimeout(200);
  assert(await page.evaluate(()=>[...document.querySelectorAll('#planRows li,#planTabs,#planRecap')].every(e=>e.scrollWidth<=e.clientWidth+1)));
  await click('#repeatPlan');await locked();
  assert.deepEqual(await page.evaluate(()=>D.game.plan.slots),slots);
  assert.deepEqual(await page.evaluate(()=>[D.game.stopSide,D.game.drill.side,D.game.plan.rounds]),[-1,-1,0]);
  await menu();assert.equal(await page.evaluate(()=>localStorage.getItem('akRush.lastPlan.v1')),saved);
  assert.deepEqual(errors,[]);
  console.log('PASS 10.26.3 Chrome plan recap, reload, direction, repeat and early exit');
}finally{await browser.close()}
