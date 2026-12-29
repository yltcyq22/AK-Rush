import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {page,browser,shot}=await visit(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(6200);
const click=s=>page.click(s), wait=()=>page.waitForTimeout(315);
const start=async()=>{await click('#start');await page.waitForFunction(()=>D.owned())};
const home=async()=>{await page.keyboard.press('p');await click('#toMenu')};
try{
  await page.waitForFunction(()=>window.D?.t>=4);
  await click('#settingsBtn');await page.selectOption('#prep','0');await page.uncheck('#autoNext');await click('#apply');
  await click('[data-drill="2"]');await click('[data-kind="5"]');
  assert(!await page.isVisible('#seriesPick'));
  for(const [width,height] of [[390,844],[800,450],[1024,600],[1280,720]]){
    await page.setViewportSize({width,height});await wait();
    for(const el of ['#start','#placementGoal button[value="0"]','[data-kind="5"]']){
      const r=await page.locator(el).boundingBox();
      assert(r&&r.x>=0&&r.x+r.width<=width+.2&&r.y>=0&&r.y+r.height<=height+.2,el+' '+JSON.stringify({width,height,r}));
    }
    if(width===800)await shot('smallPlacement');
  }
  await shot('placementMenu');
  await page.focus('#placementCount');
  assert.equal(await page.evaluate(()=>{
    const select=document.getElementById('placementCount');
    return select.dispatchEvent(new KeyboardEvent('keydown',{code:'Enter',cancelable:true,bubbles:true}));
  }),true);
  assert.equal(await page.evaluate(()=>D.mode),'menu');
  await start();await wait();await shot('placement');
  assert.equal(await page.evaluate(()=>D.game.practice),5);
  assert.match(await page.innerText('#placementScore'),/0 杀/);
  await page.evaluate(()=>{D.user.yaw=Math.PI;D.user.pitch=0});await wait();await shot('wallControls');
  const panel=async delta=>{
    await page.evaluate(delta=>{
      const p=D.user;
      p.yaw=Math.atan2(-delta*.61-p.x,p.z-14.59);p.pitch=0;
    },delta);
    await page.mouse.down();await page.waitForTimeout(165);await page.mouse.up();
  };
  await panel(-1);await page.waitForFunction(()=>D.game.count===4);
  await panel(1);await page.waitForFunction(()=>D.game.count===5);
  await page.evaluate(()=>{
    const g=D.game;g.rng=()=>0;
    for(let i=0;i<6;i++){
      const p=g.player;p.yaw=Math.atan2(-.61,p.z-14.59);p.pitch=0;
      for(let j=0;j<440;j++)g.step();g.triggerDown();g.input.shoot=false;
    }
    g.player.yaw=g.player.pitch=0;
  });
  await wait();await shot('tenTargets');
  assert.deepEqual(await page.evaluate(()=>[D.game.count,D.game.bots.length,D.game.stats.shots,D.game.stats.kills]),[10,10,0,0]);
  assert.match(await page.innerText('#placementScore'),/10 人/);
  await page.keyboard.press('p');await page.waitForSelector('#placementCount');
  assert.equal(await page.inputValue('#placementCount'),'10');assert(await page.isDisabled('#placementMore'));
  await start();await page.waitForFunction(()=>D.game.count===10);await wait();
  await page.evaluate(()=>{const g=D.game,b=g.bots[9],p=g.player;g.rng=()=>0;
    p.yaw=Math.atan2(b.x-p.x,p.z-b.z);p.pitch=0;g.triggerDown();g.input.shoot=false});
  await page.waitForFunction(()=>D.game.stats.kills===1&&D.game.bots.every(b=>b.hp>0));
  const snap=await page.evaluate(()=>({clock:D.game.clock,stats:D.game.stats,bots:D.game.bots.slice(0,3).map(b=>[b.x,b.z])}));
  await page.keyboard.press('p');await page.waitForSelector('#placementCount');
  await click('#placementLess');await page.selectOption('#placementCount','3');
  assert.match(await page.innerText('#startText'),/继续训练/);
  await start();await page.waitForFunction(()=>D.game.count===3);
  assert.deepEqual(await page.evaluate(()=>D.game.stats),snap.stats);
  assert.deepEqual(await page.evaluate(()=>D.game.bots.map(b=>[b.x,b.z])),snap.bots);
  assert(await page.evaluate(()=>D.game.clock)>=snap.clock);
  await page.keyboard.press('p');await page.waitForSelector('#placementCount');await click('#placementMore');
  await start();await page.waitForFunction(()=>D.game.count===4);
  assert.deepEqual(await page.evaluate(()=>D.game.stats),snap.stats);
  await page.waitForFunction(()=>document.querySelector('#placementScore').textContent.includes('4 人'));
  console.log('PASS 10.24.2 browser pause 10 → 3 → 4, retained kills, timing and positions');
  await page.keyboard.press('Enter');await page.waitForSelector('#end');await wait();await shot('placementResult');
  assert.equal(await page.innerText('#result'),'站桩定位结算');
  assert(!await page.isVisible('#progress'));await page.keyboard.press('Enter');
  await page.waitForFunction(()=>!D.game.ended&&D.game.stats.kills===0);
  await home();await click('#openLog');assert.equal(await page.inputValue('#reportMode'),'placement');
  assert.match(await page.innerText('#logCells'),/定位命中率/);assert.doesNotMatch(await page.innerText('#logCells'),/胜率/);
  await click('#closeLog');await click('#placementGoal button[value="30"]');await page.selectOption('#placementCount','3');
  await page.selectOption('#series','2');await page.reload();await page.waitForFunction(()=>window.D?.t>=4);
  assert.deepEqual(await page.evaluate(()=>[D.game.practice,D.game.count,D.game.goal,D.game.run]),[5,3,30,2]);
  await start();await page.keyboard.press('Enter');assert(!await page.evaluate(()=>D.game.ended));
  await page.keyboard.press('p');await click('#toMenu');
  await click('[data-kind="2"]');await click('[data-level="2"]');await click('#preaimCount button[value="6"]');await wait();await shot('randomMenu');
  for(const n of [0,1,2]){
    await click('[data-level="'+n+'"]');await wait();
    assert.match(await page.innerText('#briefTitle'),/随机/);
    assert(await page.evaluate(()=>D.game.drill.spots.length===12&&D.game.drill.spots.every(b=>b.kind==='free')));
  }
  await start();await wait();assert(await page.evaluate(()=>D.game.drill.spots.length===12&&D.game.drill.spots.every(b=>b.kind==='free')));
  assert(!await page.isVisible('#placementScore'));
  assert.deepEqual(errors,[]);
  console.log('PASS 10.24.1 panels and ten targets, placement, menu sizes, kill, respawn, exit, resume, switch to challenge');
}finally{await browser.close()}
