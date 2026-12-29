import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
const {page,browser,shot}=await visit(1280,720);
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(5800);
const click=s=>page.click(s),wait=()=>page.waitForTimeout(340);
try{
  await page.waitForFunction(()=>window.D?.t>=4);
  await click('#settingsBtn');await page.selectOption('#prep','0');await page.uncheck('#autoNext');await click('#apply');
  await click('[data-drill="2"]');await click('[data-kind="8"]');
  for(const [width,height] of [[390,844],[800,450],[1024,600],[1280,720]]){
    await page.setViewportSize({width,height});await wait();
    await shot('doubleMenu'+width);
    for(const el of ['#start','[data-kind="1"]','[data-kind="8"]']){
      const r=await page.locator(el).boundingBox();
      assert(r&&r.x>=0&&r.x+r.width<=width+.2&&r.y>=0&&r.y+r.height<=height+.2,el+' '+JSON.stringify({width,height,r}));
      assert(await page.locator(el).evaluate(b=>b.scrollWidth<=b.clientWidth+1),el);
    }
  }
  await page.reload();await page.waitForFunction(()=>window.D?.t>=4);
  assert.equal(await page.getAttribute('[data-kind="8"]','aria-pressed'),'true');
  for(const kind of [8,7,6]){
    const sel='[data-kind="'+kind+'"]';
    await click(sel);await wait();
    assert.equal(await page.getAttribute(sel,'aria-pressed'),'true');
    assert.match(await page.innerText('#opponentInfo'),/AK/);
    await click('#start');await page.waitForFunction(()=>D.owned());
    const before=await page.evaluate(()=>[D.game.practice,D.game.bots.length,D.game.drill.side]);
    assert.deepEqual(before.slice(0,2),[kind,kind===6?1:2]);
    await page.keyboard.press('t');await wait();
    const side=await page.evaluate(()=>D.game.drill.side);assert.equal(-before[2],side);
    await page.keyboard.press('y');await wait();
    assert.equal(await page.evaluate(()=>D.game.drill.side),side);
    if(kind===8){
      const key=side===1?'a':'d';
      await page.keyboard.down(key);await page.waitForFunction(()=>D.game.drill.overlap>.042);await page.keyboard.up(key);
      await shot('doublePeek');
      await page.evaluate(()=>{const g=D.game;for(let i=0;i<30000&&!g.ended;i++)g.step()});
      await page.waitForFunction(()=>D.game.ended);
      await wait();await shot('doubleLoss');
      assert.match(await page.innerText('#duelResult'),/同时暴露/);
      await page.keyboard.press('k');await page.waitForFunction(()=>D.game.tape.playing);
      await page.keyboard.press('j');await page.waitForFunction(()=>D.game.tape.id===0);
      await page.keyboard.press('k');await page.keyboard.press('y');
      await page.waitForFunction(()=>!D.game.ended);
    }
    await page.keyboard.press('p');await click('#toMenu');await wait();
  }
  await click('#openLog');await page.selectOption('#reportMode','double');
  assert.match(await page.innerText('#reportTotal'),/1 局/);
  await shot('doubleLog');
  assert.deepEqual(errors,[]);
  console.log('PASS 10.25 menu, 4 sizes, persistence, live peek, Y/T, replay K/J, diary');
}finally{await browser.close()}
