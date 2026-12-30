import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {page,browser,shot}=await visit(1280,720);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const snap=async name=>{await page.waitForTimeout(230);await shot(name)};
try{
  await page.waitForFunction(()=>window.D?.t>=5);
  await page.click('#settingsBtn');await page.selectOption('#prep','0');
  await page.uncheck('#rawInput');await page.check('#coach');await page.click('#apply');
  await page.click('[data-drill="2"]');await page.click('[data-kind="1"]');
  await snap('stop1291Start');await page.click('#start');await page.waitForFunction(()=>D.owned());
  const test=async (delay,brake,body=false)=>page.evaluate(({delay,brake,body})=>{
    D.freeze();const g=D.game;g.reset();g.rng=()=>0;
    const p=g.player,b=g.bots[0],s=g.input.s=g.drill.side;
    const tick=n=>{while(n-->0&&!g.ended)g.step()};
    tick(760);g.input.s=brake?-s:0;
    for(let i=0;i<400&&!g.attempt?.reached;i++)g.step();
    g.input.s=0;tick(delay);
    const el=id=>document.getElementById(id);
    D.ui.render();
    const before=el('speedState').textContent;
    p.yaw=Math.atan2(b.x-p.x,p.z-b.z)-p.rx;
    p.pitch=(body?-.016:0)-p.ry;g.triggerDown();g.input.shoot=false;
    D.ui.render();D.paint();
    return {before,hint:el('drillHint').textContent,win:g.win,hp:b.hp,damage:g.stats.dmg,kills:g.stats.kills,ended:g.ended,
      state:el('speedState').textContent,tip:el('feedback').textContent,
      color:el('feedback').style.color,bar:el('stop').style.getPropertyValue('--speed'),
      title:el('result').textContent,stats:el('resultStats').textContent,review:el('brakeResult').textContent,reviewColor:el('brakeResult').style.color};
  },{delay,brake,body});
  for(const [delay,brake] of [[130,false],[268,true],[101,true]]){
    const r=await test(delay,brake,true);
    assert.equal(r.before,brake?'已超时':'待横拉');assert.equal(r.state,'急停失败');
    assert.equal(r.color,'rgb(255, 118, 89)');assert.equal(r.bar,'#ff7659');assert.equal(r.hint,'伤害 26 · 剩余 74 HP');
    assert.match(r.tip,brake?new RegExp(delay+' ms'):/未反向急停/);
    assert(r.hp===74&&r.damage===26&&!r.ended);
    if(delay===268)await snap('stop1291Body');
    const k=await test(delay,brake);
    assert(k.ended&&!k.win&&!k.hp&&k.kills===1&&k.damage>=100);
    assert.equal(k.title,'已击杀 · 急停失败');assert.match(k.stats,/击杀 1.*伤害 10\d.*急停成功 0\/1/);
    assert.equal(k.reviewColor,r.color);assert.match(k.review,/急停失败/);
    if(delay===268)await snap('stop1291Kill');
  }
  const ok=await test(100,true);
  assert.equal(ok.before,'可开火');assert(ok.win&&ok.ended&&ok.kills===1);
  assert.equal(ok.reviewColor,'rgb(116, 227, 175)');
  assert.match(ok.stats,/急停成功 1\/1/);await snap('stop1291Good');
  assert.deepEqual(errors,[]);
  console.log('PASS 10.29.1 browser drill, live eligibility, hit, kill, grade, colors, retry and inclusive 100 ms boundary');
}finally{await browser.close()}
