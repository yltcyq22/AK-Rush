import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {browser,page,shot}=await visit(1280,720);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(8000);
try{
  await page.waitForFunction(()=>window.D?.t>=4);
  await page.evaluate(()=>{
    // Mix old whole-run scores with section records in an isolated profile.
    localStorage.setItem('akRush.actions.v1',JSON.stringify([
      {preaim:[0,1]},...Array(3).fill({preaim:[7,8,'run']}),{preaim:[8,8,'']}
    ]));
  });
  await page.click('#openPlan');
  assert.match(await page.innerText('#weakDesc'),/29 \/ 32 段\s+常见失误.*回程第 4 段.*己方出生区.*移动开火 ×3/);
  assert.match(await page.innerText('#sessions button'),/预瞄 2′/);
  await page.waitForTimeout(240);await shot('weak1172');
  await page.keyboard.press('Escape');
  await page.click('#start');await page.waitForFunction(()=>D.owned());
  const data=await page.evaluate(()=>{
    D.freeze();const g=D.game;g.freeze=0;g.think=()=>{};
    const p=g.player,b=g.bots.at(-1),other=g.bots[0];
    Object.assign(p,{x:6,z:5,yaw:0,pitch:0,draw:0});
    for(const a of g.bots)a.hidden=a!==b&&a!==other;
    Object.assign(b,{x:6,z:-1,yaw:Math.PI,pitch:0});
    Object.assign(other,{x:-6,z:-8});
    for(let ms=0;ms<1700;ms++){
      p.x=ms>=300&&ms<1300?2:6;p.z=ms>=300&&ms<1300?10.97:5;
      if(ms===150||ms===1300)b.ai.firstSeen=g.clock;
      if(ms>=150&&ms<300||ms>=1300)b.ai.seen=g.clock;
      if(ms>=100&&ms<300||ms>=1350)g.observe(b);
      g.step();
    }
    p.hp=1;g.botRandom=()=>0;g.shoot(b);D.ui.render();D.paint();
    return [g.ended,g.tape.event,g.death?.seen,g.tape.lead,Math.round(1000*g.tape.mark)];
  });
  assert.deepEqual(data,[true,'再次接敌',1350,'对手先发现 50 ms',1350]);
  assert.match(await page.innerText('#duelResult'),/本次可见 1350 ms/);
  await page.keyboard.press('k');
  const paused=await page.evaluate(()=>{
    const g=D.game;
    for(let i=0;i<2900;i++)g.step();
    D.display.render(g,D.mode,.016,1,D.prefs);D.ui.render();D.paint();
    return [g.tape.paused,Math.round(1000*g.tape.at)];
  });
  assert.deepEqual(paused,[true,1350]);
  assert.match(await page.innerText('#cueNote'),/再次接敌/);
  assert.match(await page.innerText('#replayLead'),/对手先发现 50 ms/);
  assert.match(await page.innerText('#cueMap'),/遮挡点/);
  await page.waitForTimeout(250);await shot('repeek1172');
  assert.deepEqual(errors,[]);
  console.log('PASS 10.17.2 browser: section recommendation, second contact, result, K and automatic pause');
}finally{await browser.close()}
