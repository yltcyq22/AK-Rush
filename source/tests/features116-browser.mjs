import {loseDuel} from './preaim-fixture.mjs';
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
      if(d.phase==='pop'&&g.clock>d.pop+.18)p.yaw=Math.atan2(d.spot.x-p.x,p.z-d.spot.z);
      g.step();
    }
    D.ui.render();D.paint();return [g.win,g.stats.dodges,g.stats.shots,g.loopResults.length];
  });
  assert.deepEqual(total,[true,5,0,5]);await capture('returns116');
  await reload();await page.click('#openLog');await page.selectOption('#reportMode','return');
  assert.match(await page.innerText('#logCells'),/回拉完成率\s*100/);await page.click('#closeLog');
  await page.click('[data-drill="2"]');await page.click('[data-kind="2"]');
  assert.match(await page.innerText('#practiceKinds'),/预瞄/);assert(!/压枪/.test(await page.innerText('#practiceKinds')));
  assert(await page.isVisible('#difficulty'));
  assert.equal(await page.innerText('#versusCount'),'4');
  for(const count of [4,5,6]){
    await page.click('#preaimCount button[value="'+count+'"]');
    assert.deepEqual(await page.evaluate(()=>[D.game.count,D.game.bots.length,D.game.guards.flat().length]),[count,count,count*2]);
  }
  for(const [width,height] of [[1280,720],[1024,600],[800,450],[390,844]]){
    await page.setViewportSize({width,height});await page.waitForTimeout(110);
    const start=await page.locator('#start').boundingBox();assert(start&&start.y+start.height<=height,'start clipped '+width);
    if(width===800)await capture('small122');
  }
  await page.setViewportSize({width:1280,height:720});
  for(const level of [0,1,2]){
    await page.click('[data-level="'+level+'"]');
    assert.equal(await page.evaluate(()=>D.game.level),level);
  }
  await capture('preaimMenu120');
  await launch();
  await page.evaluate(()=>{
    D.freeze();const g=D.game;g.reset();g.freeze=0;
    const p=g.player,b=g.bots[0],d=g.drill;
    Object.assign(p,{x:d.side*6.35,z:10.97,yaw:0,pitch:Math.atan2(-.46*b.duck,4.97)});
    Object.assign(b,{x:d.side*6.35,z:6,yaw:Math.PI});
    // Leave a clear lane behind the head so a penetrating round cannot hit a second guard.
    for(const [i,q] of g.bots.entries())if(i){
      Object.assign(q,{x:d.side*[0,4.21,5.35,7.35,8.49,9.63][i],z:1});
      if(q.strafe)Object.assign(q.strafe,{lo:q.x-.48,hi:q.x+.48});
    }
    const saved=g.bots.slice(1).map(q=>({q,x:q.x,z:q.z}));
    g.rng=()=>0;g.triggerDown();g.input.shoot=false;g.step();
    if(d.left!==5||g.stats.kills!==1||b.hp!==0||saved.some(({q,x,z},i)=>g.bots[i+1]!==q||q.hp!==100||q.z!==z||Math.abs(q.x-x)>(q.strafe ? .006 : 0)))throw Error('guard replaced');
    D.ui.render();D.paint();
  });
  assert(await page.isVisible('#routeCard'));assert.match(await page.innerText('#drillHint'),/剩余 5/);
  assert.match(await page.innerText('#levelLabel'),/挑战/);
  await capture('walk116');
  await page.evaluate(loseDuel);await paint();
  assert.match(await page.innerText('#duelResult'),/VEGA.*[\s\S]*对手剩余.*[\s\S]*下次/);await capture('coach116');
  await page.keyboard.press('k');await paint();
  assert.match(await page.innerText('#replayView'),/对手视角.*VEGA/);
  await page.keyboard.press('j');await paint();
  assert.match(await page.innerText('#replayView'),/我的视角/);
  await page.keyboard.press('y');await paint();assert(!await page.isVisible('#replayBar'));
  await reload();await page.click('#openLog');await page.selectOption('#reportMode','preaim');
  assert.match(await page.innerText('#logCells'),/多线暴露占比\s*100/);await page.click('#closeLog');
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
  assert.deepEqual(errors,[]);console.log('PASS 10.16 browser, five returns, archive, six guards, crossfire, replay K J L Y B');
}finally{await browser.close()}
