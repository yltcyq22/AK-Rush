import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
const {page,browser,shot}=await visit(1440,900);
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(9000);
try{
  await page.waitForFunction(()=>window.D?.t>=4);
  await page.click('#settingsBtn');await page.selectOption('#prep','0');await page.uncheck('#autoNext');await page.click('#apply');
  await page.click('[data-drill="2"]');await page.click('[data-kind="2"]');
  await page.click('[data-level="1"]');await page.click('#preaimCount button[value="6"]');
  assert.match(await page.innerText('#drillRule'),/站架、蹲架和原地 AD/);
  await page.waitForTimeout(490);await shot('mixedMenu');
  await page.click('#start');await page.waitForFunction(()=>D.owned());
  const result=await page.evaluate(()=>{
    D.freeze();const g=D.game,old=g.seeds;
    g.seeds=()=>32993205/4294967296;g.reset();g.seeds=old;
    const p=g.player,positions=g.bots.map(b=>b.x),layout=JSON.stringify(g.drill.spots);
    const tick=n=>{while(n-->0&&!g.ended)g.step()};
    tick(450);
    const ok=g.bots.every((b,i)=>b.stance==='ad'?!!b.strafe:b.x===positions[i]&&b.duck===+(b.stance==='crouch'));
    const moved=g.bots.some((b,i)=>b.stance==='ad'&&Math.abs(b.x-positions[i])>.08);
    const left=g.player.hp;
    g.input.s=g.drill.side;tick(900);g.input.s=0;tick(90);
    D.ui.render();D.paint();
    return [ok,moved,left,g.ended,layout];
  });
  assert.deepEqual(result.slice(0,4),[true,true,100,false]);
  await shot('mixedLane');
  const killer=await page.evaluate(()=>{
    const g=D.game;
    for(let t=0;t<12000&&!g.ended;t++)g.step();
    D.ui.render();D.paint();return g.lastEnemy.stance;
  });
  assert((await page.innerText('#duelResult')).includes({ad:'AD 架枪',stand:'站架',crouch:'蹲架'}[killer]));
  await page.waitForTimeout(380);await shot('mixedReview');
  await page.keyboard.press('b');
  assert.deepEqual(await page.evaluate(()=>[D.game.retrying,JSON.stringify(D.game.drill.spots)]),[true,result[4]]);
  await page.keyboard.press('y');
  assert.deepEqual(await page.evaluate(()=>[D.game.retrying,JSON.stringify(D.game.drill.spots)]),[false,result[4]]);
  await page.keyboard.press('t');
  assert.notEqual(await page.evaluate(()=>JSON.stringify(D.game.drill.spots)),result[4]);
  assert.deepEqual(errors,[]);console.log('PASS mixed holds menu, movement, death, B/Y and T');
}finally{await browser.close()}
