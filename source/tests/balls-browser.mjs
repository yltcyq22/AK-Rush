import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {page,browser,shot}=await visit(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(6000);
const tick=n=>page.evaluate(n=>{
  const g=D.game;while(n-->0)g.step();D.ui.render();D.paint();
},n);
const snap=async name=>{
  await page.waitForTimeout(460);await shot(name);
  if(!['static118','stop118'].includes(name))return;
  for(const leanMode of [true,false]){
    const counts=await page.evaluate(leanMode=>{
      const d=D.display,gl=d.gl,w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
      d.render(D.game,'locked',.016,1,{...D.prefs,leanMode});
      const px=new Uint8Array(w*h*4);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,px);
      let white=0,blue=0,red=0,floor=0,brick=0;
      for(let i=0;i<px.length;i+=4){
        const r=px[i],g=px[i+1],b=px[i+2];
        if(r>65&&r<200&&Math.abs(r-g)<18&&Math.abs(g-b)<20)floor++;
        if(r===255&&g===255&&b===255)white++;
        if(b>150&&b>g*1.2&&b>r*2)blue++;
        if(r>150&&r>b*2)red++;
        if(r>g+12&&g>b+10)brick++;
      }
      return {white:white/(w*h),floor:floor/(w*h),blue,red,brick,calls:d.batches[d.fx.mask][0]};
    },leanMode);
    console.log(name,leanMode,counts);
    assert(counts.blue>800&&!counts.red);
    assert(counts.white<.20&&counts.floor>.25,'visible floor');
    if(name==='stop118'){assert.equal(counts.brick,0);assert.equal(counts.calls,1)}
    else {assert(counts.brick>1000);assert.equal(counts.calls,3)}
  }
};
try{
  await page.waitForFunction(()=>window.D?.t>=4);
  await page.click('[data-drill="3"]');
  await snap('menu118');
  for(const id of ['#angles','#tabletop','#ballOpts'])assert(await page.isVisible(id),id);
  assert.match(await page.getAttribute('#tabletop','aria-label'),/3 个中球/);
  const model=()=>page.evaluate(()=>document.getElementById('tabletop').toDataURL());
  const before=await model();
  await page.click('#angles button:last-child');await page.waitForTimeout(465);
  assert((await model())!==before,'top view did not change');
  await page.click('#angles button:first-child');
  assert.deepEqual(await page.evaluate(()=>[D.game.ballMode,D.game.ballStop,D.game.ballCount,D.game.ballSize]),[true,false,3,1]);
  for(const width of [1440,1024,850,768,640,390]){
    await page.setViewportSize({width,height:width<600?844:width<820?650:720});
    const overlap=await page.evaluate(()=>{
      const r=x=>document.querySelector(x).getBoundingClientRect(),a=r('#drills'),b=r('nav'),c=r('.brand');
      return [a.right>b.left&&a.top<b.bottom,a.left<c.right&&a.top<c.bottom,r('#start').bottom>innerHeight];
    });
    assert.deepEqual(overlap,[false,false,false],String(width));
  }
  await page.setViewportSize({width:1280,height:720});
  await page.click('#start');await page.waitForFunction(()=>D.owned());
  await page.evaluate(()=>{D.freeze();const g=D.game;g.roundSeed=1822;g.reset(true)});
  await tick(420);await snap('prep1181');
  assert(await page.isVisible('#ready'));assert.equal(await page.innerText('#seconds'),'3');
  assert.equal(await page.innerText('#levelLabel'),'静态点球');
  assert(!await page.isVisible('#stop'));
  await tick(2580);
  await tick(760);await snap('static118');
  assert.equal(await page.innerText('#timer'),'00:29.3');
  assert(await page.isVisible('#hudRound'));assert(!await page.isVisible('#ready'));
  assert(!await page.isVisible('#weapon'));
  const hits=await page.evaluate(()=>{
    const g=D.game,p=g.player,b=p.balls;
    const q=b.targets[0];p.yaw=Math.atan2(q.x,-q.z);p.pitch=Math.atan2(q.y-b.center,Math.hypot(q.x,q.z));
    D.thaw();for(const type of ['mousedown','mousedown','mouseup'])document.getElementById('game').dispatchEvent(new MouseEvent(type,{bubbles:true,button:0}));
    D.freeze();return [g.stats.shots,g.stats.hits];
  });
  console.log('hits',hits);assert.deepEqual(hits,[1,1]);
  await tick(0);
  assert.equal(await page.innerText('#ballScore'),'100');
  assert.equal(await page.innerText('#ballAccuracy'),'100%');
  await page.evaluate(()=>D.ui.tab(true));await snap('tab1181');
  assert(!/场均击杀/.test(await page.innerText('#sessionLegend')));
  await page.evaluate(()=>D.ui.tab(false));
  await tick(29240);await snap('end118');
  assert.equal(await page.locator('#resultStats b').count(),3);
  assert.equal(await page.innerText('#result'),'静态点球完成');
  assert.equal(await page.innerText('#resultTime'),'100 分');
  await page.evaluate(()=>D.pause());
  await page.waitForFunction(()=>!D.owned());
  await page.click('#ballStop button[value="1"]');
  await page.click('#ballCount button[value="5"]');
  await page.click('#ballSize button[value="0"]');
  await snap('freeMenu121');assert.match(await page.innerText('#drillRule'),/WASD/);
  await page.click('#start');await page.waitForFunction(()=>D.owned());
  await page.evaluate(()=>{D.freeze();const g=D.game;g.roundSeed=1234;g.reset(true);g.freeze=0;g.input.s=1;});
  assert.match(await page.getAttribute('#game','aria-label'),/开放地板/);
  // An invalid click should show the actual scoring reason in the HUD.
  await page.evaluate(()=>{D.game.triggerDown();D.game.input.shoot=false;D.ui.render()});
  assert.equal(await page.innerText('#ballHint'),'先移动再急停');
  assert(await page.locator('#ballHint').evaluate(el=>el.classList.contains('miss')));
  await page.evaluate(()=>{const g=D.game;g.reset(true);g.freeze=0;g.input.s=1});
  await tick(256);await snap('stop118');
  assert(await page.isVisible('#stop'));
  assert(await page.isVisible('#ballHint'));
  assert(await page.evaluate(()=>document.getElementById('keyD').classList.contains('on')));
  assert.equal(await page.innerText('#speedState'),'移动中');
  await page.evaluate(()=>{D.prefs.minimal=true;D.ui.refresh();D.ui.render()});
  assert(!await page.isVisible('#stop')&&!await page.isVisible('#ballScore')&&await page.isVisible('#timer'));
  await page.evaluate(()=>{D.prefs.minimal=false;D.ui.refresh();D.ui.render()});
  const stop=await page.evaluate(()=>{
    const g=D.game,p=g.player,b=p.balls;
    g.input.s=-1;for(let j=0;j<80;j++)g.step();g.input.s=0;
    const q=b.targets[0];p.yaw=Math.atan2(q.x-p.x,-q.z);p.pitch=Math.atan2(q.y-b.center,Math.hypot(q.x-p.x,q.z));
    D.thaw();for(const button of [2,0,0])for(const type of ['mousedown','mouseup'])document.getElementById('game').dispatchEvent(new MouseEvent(type,{bubbles:true,button}));
    D.freeze();D.ui.render();D.paint();
    return [b.targets.length,b.r,g.stats.shots,g.stats.hits,b.badStop];
  });
  assert.deepEqual(stop,[5,.34,2,1,0]);
  await page.keyboard.down('w');await tick(310);
  assert(await page.evaluate(()=>D.game.player.z<-.4&&document.querySelector('#keyW').classList.contains('on')));
  await page.keyboard.up('w');await tick(800);
  assert.equal(await page.innerText('#speedState'),'可点击');
  await snap('freeStop121');
  await tick(30000);
  assert.match(await page.innerText('#duelResult'),/脱靶 1.*急停失误 0/);
  await page.evaluate(()=>D.pause());await page.waitForFunction(()=>!D.owned());
  await page.click('#toMenu');await page.reload();
  await page.waitForFunction(()=>window.D?.t>=4);
  assert.deepEqual(await page.evaluate(()=>[D.prefs.ballMode,D.prefs.ballStop,D.prefs.ballCount,D.prefs.ballSize]),[true,true,5,0]);
  await page.click('#openLog');
  assert.equal(await page.inputValue('#reportMode'),'brakeBall');
  assert.equal(await page.inputValue('#ballFilter'),'5_0');
  assert.match(await page.innerText('#logCells'),/场均得分\s*75/);
  assert.match(await page.innerText('#logCells'),/停稳点击率\s*100%/);
  assert.match(await page.innerText('#logCells'),/停稳命中率\s*50%/);
  assert.match(await page.innerText('#weekBest'),/七天最佳 50%.*历史单日最佳 50%/);
  assert(!/胜率/.test(await page.innerText('#logCells')));
  assert.equal(await page.evaluate(()=>localStorage.getItem('akRush.actions.v1')),null);
  for(const [width,height] of [[390,740],[768,480],[1280,720]]){
    await page.setViewportSize({width,height});await page.waitForTimeout(240);
    assert(await page.evaluate(()=>{
      const panel=document.querySelector('.logPanel'),body=document.querySelector('.logBody');
      return panel.scrollWidth<=panel.clientWidth+1&&body.scrollWidth<=body.clientWidth+1
        &&body.clientHeight>90&&document.querySelector('#archiveInfo').getBoundingClientRect().bottom<=innerHeight+1;
    }),'diary fit '+width);
  }
  await shot('archive119');
  await page.selectOption('#ballFilter','1_2');assert(await page.isVisible('#emptyLog'));
  await page.selectOption('#reportMode','staticBall');
  assert.equal(await page.inputValue('#ballFilter'),'');
  assert.match(await page.innerText('#logCells'),/场均得分\s*100/);
  await page.evaluate(()=>{
    const date=new Date();date.setDate(date.getDate()-8);
    const key='akRush.days.v1.'+[date.getFullYear(),date.getMonth()+1,date.getDate()].map(x=>String(x).padStart(2,'0')).join('-');
    localStorage.setItem(key,JSON.stringify({brakeBall_5_0:{rounds:1,ballRounds:1,ballClicks:3,ballHits:3,ballPeak:3,ballPoints:300,ballPace:6}}));
  });
  await page.selectOption('#reportMode','brakeBall');
  assert.match(await page.innerText('#weekBest'),/七天最佳 50%.*历史单日最佳 100%/);
  await page.selectOption('#reportMode','');assert(!await page.isVisible('#ballFilter'));
  assert.match(await page.innerText('#reportTotal'),/^2 局/);
  await page.click('#closeLog');
  await page.click('[data-drill="0"]');
  assert.equal(await page.innerText('#modelOrigin'),'自己');
  await page.click('#start');await page.waitForFunction(()=>D.owned());
  assert.equal(await page.evaluate(()=>D.game.bots.length),5);
  assert(!await page.isVisible('#ballHud'));
  await page.keyboard.down('Tab');await page.waitForSelector('#sessionLegend');
  assert.match(await page.innerText('#sessionLegend'),/场均击杀/);
  await page.keyboard.up('Tab');
  // The native event bridge persists PBs immediately, and out-of-order
  // messages cannot replace them with a worse value.
  await page.addInitScript(()=>{window.webkit={messageHandlers:{akRush:{postMessage(){}}}}});
  await page.reload();await page.waitForFunction(()=>typeof window.akHost==='function');
  const scores=await page.evaluate(()=>{
    for(const [i,v] of [[262,125],[262,50],[2,4.6],[2,6.4]]){
      window.akHost('saveRound',{mode:'duel',m:{rounds:1},best:[i,v]});
    }
    const saved=JSON.parse(localStorage.getItem('akRush.warehouse.01'));
    return [saved.best[262],saved.best[2]];
  });
  assert.deepEqual(scores,[125,4.6]);assert.deepEqual(errors,[]);
  console.log('PASS 10.18 browser');
}finally{await browser.close()}
