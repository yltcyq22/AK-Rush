import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {browser,page,shot}=await visit(1280,720);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const ready=()=>page.waitForFunction(()=>window.D?.t>=4);
const launch=async()=>{await page.click('#start');await page.waitForFunction(()=>D.owned())};
const capture=async name=>{await page.waitForTimeout(280);await shot(name)};
const paint=async()=>page.evaluate(()=>{D.ui.render();D.paint()});
const reload=async()=>{await page.reload();await ready()};
try{
  await ready();await page.click('[data-drill="1"]');await page.click('#variant');
  await page.click('#loopBtn');assert.deepEqual(await page.evaluate(()=>[D.game.loopFlash,D.game.advanced,D.game.count,D.prefs.advancedFlash]),[true,false,0,false]);
  assert(!await page.isVisible('#loadout'));assert(!await page.isVisible('#difficulty'));
  for(const [width,height] of [[800,450],[1280,720]]){
    await page.setViewportSize({width,height});
    const r=await page.locator('#loopBtn').boundingBox();assert(r&&r.y+r.height<=height);
  }
  await page.click('[data-timing="1"]');await capture('loop116');await reload();
  assert.equal(await page.getAttribute('#loopBtn','aria-pressed'),'true');await launch();
  const total=await page.evaluate(()=>{
    D.freeze();const g=D.game;g.freeze=0;
    for(let j=0;j<24000&&!g.ended;j++){
      const d=g.duel,p=g.player;
      if(d.phase==='flight'&&g.clock>d.cast+.13)p.yaw=1.95;
      if(d.phase==='pop'&&g.clock>d.pop+.18)p.yaw=0;
      g.step();
    }
    D.ui.render();D.paint();return [g.win,g.stats.dodges,g.stats.shots,g.loopResults.length];
  });
  assert.deepEqual(total,[true,5,0,5]);await capture('returns116');
  await reload();await page.click('#openLog');await page.selectOption('#reportMode','return');
  assert.match(await page.innerText('#logCells'),/回拉完成率\s*100/);await page.click('#closeLog');
  await page.click('[data-drill="2"]');await page.click('[data-kind="2"]');
  assert.match(await page.innerText('#practiceKinds'),/预瞄/);assert(!/压枪/.test(await page.innerText('#practiceKinds')));
  await launch();
  await page.evaluate(()=>{
    D.freeze();const g=D.game;g.freeze=0;
    const p=g.player,b=g.bots[0],d=g.drill;
    Object.assign(b,{x:d.side*6.5,z:6});
    g.input.s=d.side;while(!d.cleared&&g.clock<1.5)g.step();
    g.input.s=0;for(let j=0;j<400;j++)g.step();
    p.yaw=Math.atan2(b.x-p.x,p.z-b.z);p.pitch=0;g.rng=()=>0;g.triggerDown();g.input.shoot=false;
    for(let j=0;j<160;j++)g.step();
    p.yaw=0;D.ui.render();D.paint();
  });
  assert(await page.isVisible('#routeCard'));assert.match(await page.innerText('#drillHint'),/黄圈/);
  await capture('walk116');
  await page.evaluate(()=>{
    const g=D.game;g.input.f=1;
    for(let j=0;j<2400&&!g.ended;j++)g.step();
    D.ui.render();D.paint();
  });
  assert.match(await page.innerText('#duelResult'),/下次/);await capture('coach116');
  await page.keyboard.press('k');await paint();
  assert.match(await page.innerText('#replayView'),/我的视角/);
  await page.keyboard.press('y');await paint();assert(!await page.isVisible('#replayBar'));
  await reload();await page.click('#openLog');await page.selectOption('#reportMode','preaim');
  assert.match(await page.innerText('#logCells'),/漏停占比\s*100/);await page.click('#closeLog');
  await page.click('[data-drill="0"]');await launch();
  await page.evaluate(()=>{
    D.freeze();const g=D.game;g.freeze=0;g.think=()=>{};
    const b=g.bots.at(-1),p=g.player;
    Object.assign(p,{x:6,z:6});Object.assign(b,{x:6,z:-8,yaw:Math.PI});
    for(const other of g.bots)other.hidden=other!==b;
    for(let i=0;i<2400;i++){
      if(i===520)b.ai.firstSeen=g.clock;
      if(i>=520)b.ai.seen=g.clock;
      if(i>730)g.observe(b);
      g.step();
    }
    p.hp=1;g.botRandom=()=>0;g.shoot(b);D.ui.render();D.paint();
  });
  await page.keyboard.press('k');await page.evaluate(()=>{for(let i=0;i<1250;i++)D.game.step()});await paint();
  assert(await page.isVisible('#replayBar'));assert(!await page.isVisible('#hud'));
  assert.match(await page.innerText('#replayView'),/对手视角/);await capture('replay116');
  await page.keyboard.press('j');await page.keyboard.press('l');await paint();
  assert.match(await page.innerText('#replayView'),/我的视角.*0\.25x/);
  await page.keyboard.press('b');await paint();assert(!await page.isVisible('#replayBar'));
  assert.deepEqual(await page.evaluate(()=>[D.game.retrying,D.game.session.rounds]),[true,1]);
  assert.deepEqual(errors,[]);console.log('PASS 10.16 browser, five returns, archive, route, wrong walk, replay K J L Y B');
}finally{await browser.close()}
