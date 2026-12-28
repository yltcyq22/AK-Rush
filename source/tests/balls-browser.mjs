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
      let white=0,blue=0,red=0;
      for(let i=0;i<px.length;i+=4){
        const r=px[i],g=px[i+1],b=px[i+2];
        if(r===255&&g===255&&b===255)white++;
        if(b>150&&b>g*1.2&&b>r*2)blue++;
        if(r>150&&r>b*2)red++;
      }
      return {white:white/(w*h),blue,red};
    },leanMode);
    console.log(name,leanMode,counts);
    assert(counts.white>.93&&counts.blue>800&&!counts.red);
  }
};
try{
  await page.waitForFunction(()=>window.D?.t>=4);
  await page.click('[data-drill="3"]');
  await snap('menu118');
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
  await page.evaluate(()=>{D.freeze();const g=D.game;g.roundSeed=1822;g.reset(true);g.freeze=0});
  await tick(760);await snap('static118');
  const hits=await page.evaluate(()=>{
    const g=D.game,p=g.player,b=p.balls;
    const q=b.targets[0];p.yaw=Math.atan2(q.x,-q.z);p.pitch=Math.atan2(q.y-b.center,Math.hypot(q.x,q.z));
    D.thaw();for(const type of ['mousedown','mousedown','mouseup'])document.getElementById('game').dispatchEvent(new MouseEvent(type,{bubbles:true,button:0}));
    D.freeze();return [g.stats.shots,g.stats.hits];
  });
  console.log('hits',hits);assert.deepEqual(hits,[1,1]);
  await tick(29240);await snap('end118');
  assert.equal(await page.innerText('#result'),'静态点球完成');
  assert.equal(await page.innerText('#resultTime'),'100 分');
  await page.evaluate(()=>D.pause());
  await page.waitForFunction(()=>!D.owned());
  await page.click('#ballStop button[value="1"]');
  await page.click('#ballCount button[value="5"]');
  await page.click('#ballSize button[value="0"]');
  await page.click('#start');await page.waitForFunction(()=>D.owned());
  await page.evaluate(()=>{D.freeze();const g=D.game;g.roundSeed=1234;g.reset(true);g.freeze=0;g.input.s=1;});
  await tick(256);await snap('stop118');
  const stop=await page.evaluate(()=>{
    const g=D.game,p=g.player,b=p.balls;
    g.input.s=-1;for(let j=0;j<80;j++)g.step();g.input.s=0;
    const q=b.targets[0];p.yaw=Math.atan2(q.x-p.x,-q.z);p.pitch=Math.atan2(q.y-b.center,Math.hypot(q.x-p.x,q.z));
    D.thaw();for(const button of [2,0,0])for(const type of ['mousedown','mouseup'])document.getElementById('game').dispatchEvent(new MouseEvent(type,{bubbles:true,button}));
    D.freeze();D.ui.render();D.paint();
    return [b.targets.length,b.r,g.stats.shots,g.stats.hits,b.badStop];
  });
  assert.deepEqual(stop,[5,.34,2,1,1]);
  await page.evaluate(()=>D.pause());await page.waitForFunction(()=>!D.owned());
  await page.click('#toMenu');await page.reload();
  await page.waitForFunction(()=>window.D?.t>=4);
  assert.deepEqual(await page.evaluate(()=>[D.prefs.ballMode,D.prefs.ballStop,D.prefs.ballCount,D.prefs.ballSize]),[true,true,5,0]);
  await page.click('[data-drill="0"]');await page.click('#start');await page.waitForFunction(()=>D.owned());
  assert.equal(await page.evaluate(()=>D.game.bots.length),5);
  assert.deepEqual(errors,[]);
  console.log('PASS 10.18 browser');
}finally{await browser.close()}
