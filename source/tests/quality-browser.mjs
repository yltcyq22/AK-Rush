import {loseDuel} from './preaim-fixture.mjs';
import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {browser,page,shot}=await visit(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const ready=()=>page.waitForFunction(()=>window.D?.t>3,null,{timeout:10000});
const mode=n=>page.click('[data-drill="'+n+'"]');
const kind=n=>page.click('[data-kind="'+n+'"]');
const launch=async()=>{
  await page.click('#start');await page.waitForFunction(()=>D.owned());
};
const fits=async(selector)=>{
  await page.waitForTimeout(225);
  const r=await page.locator(selector).boundingBox(),v=page.viewportSize();
  assert(r&&r.x>=-1&&r.y>=-1&&r.x+r.width<=v.width+1&&r.y+r.height<=v.height+1,JSON.stringify({selector,r,v}));
};
try{
  await ready();await page.click('[data-count="4"]');await mode(2);
  for(let n=1;n<=4;n++){
    await kind(n);
    assert.deepEqual(await page.evaluate(()=>[D.game.practice,D.game.primary,D.game.count]),[n,n===4?'awp':'ak',n===3||n===2?4:1]);
    assert(await page.isVisible('#practiceOpts'));assert(!await page.isVisible('#opponents'));
    assert.equal(await page.isVisible('#difficulty'),n>=2);
    assert.equal(await page.isDisabled('[data-primary="ak"]'),n===4);
    assert.equal(await page.isDisabled('[data-primary="awp"]'),false);
  }
  await mode(1);await mode(0);assert.equal(await page.evaluate(()=>D.game.count),4);
  await mode(2);assert.equal(await page.evaluate(()=>D.game.practice),4);
  for(const [width,height] of [[390,780],[720,460],[854,480],[1280,720]]){
    await page.setViewportSize({width,height});await fits('#practiceKinds');await fits('#start');
  }
  await kind(2);await page.waitForTimeout(300);await shot('practice113');
  await page.click('#settingsBtn');await page.fill('#dpi','1600');await page.fill('#sensNumber','1.25');await page.locator('#sensNumber').blur();
  await page.check('#frameGraph');
  assert.match(await page.innerText('#calibration'),/2000 eDPI.*20.78 cm/);
  await page.click('#profiles summary');await page.fill('#profileName','测试配置');
  await page.click('#saveProfile');
  await page.locator('#profiles').scrollIntoViewIfNeeded();
  await page.waitForSelector('#info',{state:'hidden'});await shot('settings113');
  const result=page.waitForEvent('download');await page.click('#exportProfile');
  const data=JSON.parse(await readFile(await (await result).path(),'utf8'));
  assert.equal(data.prefs.practice,2);assert(!('best' in data.prefs));assert(!('customAK' in data.prefs));
  await page.fill('#dpi','800');await page.fill('#sensNumber','2');
  await page.fill('#profileName','备用');await page.click('#saveProfile');
  await page.evaluate(()=>D.prefs.best[0]=19);
  const upload=file=>page.setInputFiles('#profileFile',{name:'config.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
  await upload(data);await page.waitForFunction(()=>D.prefs.dpi===1600);
  assert.deepEqual(await page.evaluate(()=>[D.prefs.best[0],D.prefs.sensitivity,D.prefs.practice]),[19,1.25,2]);
  assert.equal(await page.locator('#profilePick option').count(),4);
  await upload({...data,prefs:{...data.prefs,best:[],sensitivity:7}});
  await page.waitForFunction(()=>document.querySelector('#info').textContent.includes('导入失败'));
  assert.equal(await page.evaluate(()=>D.prefs.sensitivity),1.25);
  await page.selectOption('#profilePick','1');await page.click('#loadProfile');
  assert.equal(await page.evaluate(()=>D.prefs.dpi),800);
  await page.selectOption('#profilePick','0');await page.click('#loadProfile');await page.click('#apply');
  await page.reload();await ready();
  assert.deepEqual(await page.evaluate(()=>[D.prefs.dpi,D.prefs.sensitivity,D.prefs.frameGraph,D.prefs.best[0],D.prefs.practice]),[1600,1.25,true,19,2]);
  await launch();
  await page.waitForFunction(()=>document.querySelector('#frameDetail').textContent.includes('0.1%'));
  await page.waitForTimeout(1600);await shot('graph113');
  const preaim=await page.evaluate(()=>{
    D.freeze();const g=D.game;g.reset();g.freeze=0;g.level=2;
    // Use the real roster. Moving a guard directly into the starting
    // sightline can cause a legitimate AK hit during the first strafe.
    const p=g.player;
    g.input.s=g.drill.side;for(let i=0;i<315;i++)g.step();
    g.triggerDown();g.input.shoot=false;D.ui.render();D.paint();
    return [p.hp,g.drill.note?.code,g.stats.shots,g.ended];
  });
  assert.deepEqual(preaim,[100,'moving',1,false]);
  assert(!await page.isVisible('#end'));
  await page.evaluate(loseDuel);await page.evaluate(()=>{D.ui.render();D.paint()});
  assert.match(await page.innerText('#duelResult'),/移动中开枪/);
  assert.equal(await page.innerText('#result'),'预瞄阵亡复盘');
  await fits('.resultBox');await shot('preaim116');
  await page.reload();await ready();await mode(0);await launch();
  const review=await page.evaluate(()=>{
    D.freeze();const g=D.game;g.freeze=0;g.think=()=>{};
    const p=g.player,b=g.bots[0];Object.assign(p,{x:6,z:6});
    for(const x of g.bots)x.hidden=x!==b;
    Object.assign(b,{x:6,z:-8,yaw:Math.PI});
    const tick=n=>{while(n-->0)g.step()};
    tick(2100);g.observe(b);tick(200);p.pitch=-.023;
    g.triggerDown();g.input.shoot=false;tick(100);
    p.hp=1;g.botRandom=()=>0;g.shoot(b);
    D.ui.render();D.paint();return [g.ended,g.canRetry,g.session.rounds];
  });
  assert.deepEqual(review,[true,true,1]);
  assert.match(await page.innerText('#duelResult'),/首次可见 2100 ms.*首发反应 200 ms\n对手发现时间未知\n首发距头.*\n.*预瞄偏低/);
  await fits('.resultBox');await shot('death113');
  for(const [width,height] of [[854,480],[720,460],[1280,720]]){
    await page.setViewportSize({width,height});await fits('.resultBox');
  }
  await page.keyboard.down('KeyD');await page.keyboard.down('Shift');
  await page.keyboard.press('KeyB');
  const controls=()=>page.evaluate(()=>{const i=D.game.input;return [i.s,i.walk,i.jump,i.shoot]});
  assert.deepEqual(await controls(),[1,true,false,false]);
  await page.keyboard.up('KeyD');await page.keyboard.up('Shift');
  assert.deepEqual(await controls(),[0,false,false,false]);
  assert.deepEqual(await page.evaluate(()=>[D.game.retrying,D.game.freeze,D.game.session.rounds,Math.round(D.game.clock*1000),D.user.hp]),[true,3000,1,400,100]);
  await page.keyboard.press('KeyY');assert(!await page.evaluate(()=>D.game.retrying));
  const hints=await page.evaluate(()=>{
    const box=document.getElementById('drillHint'),ui=D.ui;
    const g={duelType:1,count:2,freeze:2000,clock:0};
    ui.flashFrame(g,D.prefs);
    const countdown=!box.hidden&&box.textContent.includes('残血残局');
    g.freeze=0;ui.flashFrame(g,D.prefs);
    const expired=box.hidden;
    Object.assign(g,{duelType:0,stopFeedback:'TEST',feedbackUntil:1});
    ui.flashFrame(g,D.prefs);
    const visible=!box.hidden&&box.textContent==='TEST';
    g.clock=1;ui.flashFrame(g,D.prefs);
    const gone=box.hidden;
    g.clock=0;ui.flashFrame(g,D.prefs);
    ui.round();
    return [countdown,expired,visible,gone,box.hidden];
  });
  assert.deepEqual(hints,[true,true,true,true,true]);
  console.log('PASS low-health countdown and no stale hint on expiry or round change');
  // The event itself can advance physics across the finish line.
  const finalView=await page.evaluate(()=>{
    const g=D.game,step=g.step;
    const clock=performance.now.bind(performance);
    performance.now=()=>clock()-10;D.thaw();delete performance.now;
    g.freeze=0;
    g.step=()=>{g.ended=true};
    const start=D.user.yaw;
    document.dispatchEvent(new MouseEvent('mousemove',{movementX:150}));
    g.step=step;D.freeze();
    return [g.ended,D.user.yaw===start];
  });
  assert.deepEqual(finalView,[true,true]);
  console.log('PASS held movement and key-up through retry, final view locked on last tick');
  assert.deepEqual(errors,[]);
  console.log('PASS 10.13 browser drills, profile round trip, invalid import, frame graph, preaim and death review, B and Y');
}finally{await browser.close()}
