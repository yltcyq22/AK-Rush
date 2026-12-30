import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
const {page,browser,shot}=await visit(1280,720);
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8500);
try{
  await page.waitForFunction(()=>window.D?.t>3);
  await page.click('[data-primary="awp"]');
  await page.click('#settingsBtn');await page.uncheck('#infinite');await page.selectOption('#prep','0');await page.click('#apply');
  await page.click('[data-drill="2"]');await page.click('[data-kind="5"]');await page.click('[data-secondary="usp"]');
  await page.click('#start');await page.waitForFunction(()=>D.owned()&&!D.game.freeze);
  const cycle=await page.evaluate(()=>{
    D.freeze();const g=D.game,p=g.player;
    const tick=n=>{while(n-->0)g.step()};
    const read=()=>{D.ui.render();return [D.ui.els.speedState.textContent,D.ui.els.stop.style.getPropertyValue('--speed')]};
    const out=[read()];p.mag=1;p.pitch=.2;g.triggerDown();g.input.shoot=false;
    out.push(read());tick(160);out.push(read());D.paint();return out;
  });
  assert.deepEqual(cycle,[['已停稳','var(--good)'],['空弹匣','var(--bad)'],['换弹中','var(--bad)']]);
  await shot('reload1272');
  const deploy=await page.evaluate(()=>{
    const g=D.game,p=g.player,el=D.ui.els;
    const frame=()=>{D.ui.render();return el.speedState.textContent};
    const tick=n=>{while(n-->0)g.step()};
    tick(3700);const out=[frame()];g.weaponKey('Digit2');out.push(frame());
    tick(1000);out.push(frame());
    p.vx=120;out.push(frame(),el.speedBar.style.transform,parseFloat(el.speedBase.querySelector('i').style.left));
    p.vx=0;D.ui.render();D.thaw();return out;
  });
  assert.deepEqual(deploy,['已停稳','切枪中','已停稳','移动中','scaleX(0.5)',34]);
  await page.mouse.down();await page.waitForFunction(()=>D.user.mag===11&&!D.user.cool);
  await page.evaluate(()=>window.dispatchEvent(new MouseEvent('mousedown',{button:0,buttons:1,bubbles:true})));
  assert.equal(await page.evaluate(()=>D.user.mag),11);
  await page.mouse.up();await page.mouse.click(640,360);
  assert.equal(await page.evaluate(()=>D.user.mag),10);
  assert.deepEqual(errors,[]);
  console.log('PASS 10.27.2 AWP empty, auto reload, draw state, USP-S speed scale and trigger edges');
}finally{await browser.close()}
