import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
import {loseDuel} from './preaim-fixture.mjs';
const {page,browser,shot}=await visit(1280,720);
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8000);
const paint=()=>page.evaluate(()=>{D.ui.render();D.paint()});
try{
  await page.waitForFunction(()=>window.D?.t>=4);
  await page.click('#settingsBtn');await page.selectOption('#prep','3');await page.check('#autoNext');await page.click('#apply');
  await page.click('[data-drill="2"]');await page.click('[data-kind="2"]');
  await page.click('#preaimCount button[value="6"]');await page.click('#start');await page.waitForFunction(()=>D.owned());
  for(const leg of [1,-1]){
    const prior=await page.evaluate(leg=>{
      D.freeze();const g=D.game;
      g.reset('manual');g.freeze=0;
      if(leg===-1){
        for(const b of g.bots)b.hp=0;
        g.drill.left=0;Object.assign(g.player,g.drill.exit);g.step();
        Object.assign(g.player,g.drill.exit);g.step();
      }
      return [g.roundSeed,JSON.stringify(g.drill.spots)];
    },leg);
    await page.evaluate(loseDuel);
    const can=await page.evaluate(()=>{
      const g=D.game;g.reset('auto');
      for(let j=0;j<1435;j++)g.step();
      return !g.ended&&g.canRetry&&g.freeze===1565;
    });
    assert(can);await paint();
    assert.match(await page.innerText('#drillHint'),leg===1?/B 重练上局去程/:/B 重练上局回程/);
    if(leg===-1)await shot('returnReady');
    await page.keyboard.press('b');await paint();
    assert.deepEqual(await page.evaluate(()=>{
      const g=D.game;return [g.retrying,g.drill.single,g.drill.leg,g.drill.total,g.canRetry,g.roundSeed,JSON.stringify(g.drill.spots)];
    }),[true,true,leg,6,false,...prior]);
    assert.match(await page.innerText('#routeLabel'),/本侧重练/);
    assert.match(await page.innerText('#drillHint'),/不计战绩/);
    if(leg===-1)await shot('returnRetry');
    await page.keyboard.press('y');await paint();
    assert.deepEqual(await page.evaluate(()=>{
      const g=D.game;return [g.retrying,g.drill.leg,g.drill.total,g.roundSeed,JSON.stringify(g.drill.spots)];
    }),[false,1,12,...prior]);
    await page.keyboard.press('t');assert.notEqual(await page.evaluate(()=>D.game.roundSeed),prior[0]);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS 10.28.1 prep B on both legs, return HUD, Y then T');
}finally{await browser.close()}
