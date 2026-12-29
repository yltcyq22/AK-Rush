import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
import {loseDuel} from './preaim-fixture.mjs';
const {page,browser,shot}=await visit(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8000);
const click=s=>page.click(s),key=k=>page.keyboard.press(k);
const locked=()=>page.waitForFunction(()=>D.owned());
const pause=async()=>{await key('p');await page.waitForSelector('#pauseTitle');await page.waitForFunction(()=>!D.owned())};
const lose=async()=>{
  await page.evaluate(()=>{D.game.freeze=0;D.game.plan&&(D.game.plan.left=1)});
  await page.evaluate(loseDuel);await page.waitForSelector('#end');
};
try{
  await page.waitForFunction(()=>window.D?.t>3);
  await page.evaluate(()=>localStorage.setItem('akRush.learning.v1',JSON.stringify([{near:[0,12],far:[0,7],heights:[0,4]}])));
  await click('#openPlan');await click('#smartPlan');await click('#sessions button:last-child');await locked();
  await page.waitForFunction(()=>document.querySelector('#planClock').innerText.includes('15:00'));
  await shot('clock1262');
  await pause();assert.match(await page.innerText('#pauseData'),/近点\s+15:00/);
  await click('#start');await locked();
  for(const i of [1,2]){
    await page.evaluate(()=>{D.game.plan.left=0});await key('t');
    await page.waitForFunction(i=>D.game.plan.i===i,i);
  }
  assert.equal(await page.evaluate(()=>D.game.practice),2);await lose();
  await page.waitForFunction(()=>D.game.plan.done);
  await key('k');await page.waitForSelector('#replayBar');await key('ArrowRight');await key('j');
  const at=()=>page.evaluate(()=>[D.game.tape.at,D.game.tape.id,D.game.tape.paused,D.game.plan?.done,D.game.roundSeed]);
  const last=await at();assert(last[2]&&last[3]);
  await pause();assert.equal(await page.innerText('#startText'),'继续复盘');
  await click('#start');await locked();await page.waitForSelector('#replayBar');
  assert.deepEqual(await at(),last);
  await key('k');await key('t');await page.waitForFunction(()=>!D.game.plan&&!D.game.ended);
  await pause();await click('#toMenu');await click('#openLab');await click('#labTabs button:nth-child(2)');
  await click('#startBook');await locked();
  const original=await page.evaluate(()=>D.game.roundSeed);assert.equal(original,last[4]);
  await lose();await key('b');await page.waitForFunction(()=>D.game.retrying);await lose();
  await key('Enter');await page.waitForFunction(()=>D.game.exercise.filler);
  assert.deepEqual(await page.evaluate(()=>[D.game.exercise.turn,D.game.exercise.queue.length,D.game.session.rounds]),[1,1,1]);
  for(let i=0;i<2;i++){
    assert.notEqual(await page.evaluate(()=>D.game.roundSeed),original);
    await lose();await key('Enter');await page.waitForFunction(()=>!D.game.ended);
  }
  assert.deepEqual(await page.evaluate(()=>[D.game.roundSeed,D.game.exercise.filler,D.game.exercise.turn]),[original,false,3]);
  assert.deepEqual(errors,[]);
  console.log('PASS 10.26.2 Chrome plan clock, final replay pause and resume, B and two intervening rounds');
}finally{await browser.close()}
