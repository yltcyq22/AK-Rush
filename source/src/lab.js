import {cover,banks} from './arena.js';
import {validLayout,decode,editorCode,daily,journal} from './scenarios.js';
import {modes} from './diary.js';
const $=id=>document.getElementById(id);
const savedKey='akRush.layout.v1';
function loadLayout(){
  try{const v=JSON.parse(localStorage.getItem(savedKey));if(validLayout(v))return v}catch{}
  return [];
}
export function bindLab(prefs,play){
  const panel=$('lab'),canvas=$('layoutMap'),ctx=canvas.getContext('2d'),out=$('labMessage');
  let layout=loadLayout(),selected=layout.length-1,source;
  const tell=s=>out.textContent=s;
  function close(){panel.hidden=true;$('front').inert=false;source?.focus()}
  function launch(kind,codes){
    if(!codes.length||!codes.every(code=>decode(code))){tell('挑战码无效，请检查完整内容和版本。');return}
    close();play({kind,codes});
  }
  function code(c){$('shareCode').value=c||'';$('copyCode').disabled=!c}
  function paint(){
    ctx.setTransform(20,0,0,20,270,340);
    ctx.fillStyle='#f7faff';ctx.fillRect(-13.5,-17,27,34);
    ctx.strokeStyle='#dbe6f6';ctx.lineWidth=.04;
    for(let x=-12;x<=12;x+=2){ctx.beginPath();ctx.moveTo(x,-16);ctx.lineTo(x,16);ctx.stroke()}
    for(let z=-16;z<=16;z+=2){ctx.beginPath();ctx.moveTo(-13,z);ctx.lineTo(13,z);ctx.stroke()}
    ctx.fillStyle='#aebfd5';
    for(const b of [...banks,...cover]){
      const pts=b.corners||[[b.x0,b.z0],[b.x1,b.z0],[b.x1,b.z1],[b.x0,b.z1]];
      ctx.beginPath();for(const [x,z] of pts)ctx.lineTo(x,z);ctx.closePath();ctx.fill();
    }
    for(const [i,q] of [...layout,{x:0,z:10.97,yaw:0}].entries()){
      ctx.save();ctx.translate(q.x,q.z);ctx.rotate(q.yaw*Math.PI/180);
      ctx.fillStyle=i===layout.length?'#167dff':'#ec4257';
      ctx.beginPath();ctx.moveTo(0,-1.55);ctx.lineTo(.55,-.54);ctx.lineTo(-.55,-.54);ctx.fill();
      ctx.beginPath();ctx.arc(0,0,.74,0,2*Math.PI);ctx.fill();
      if(i===selected){ctx.lineWidth=.17;ctx.strokeStyle='#172b46';ctx.stroke()}
      ctx.rotate(-q.yaw*Math.PI/180);ctx.fillStyle='white';ctx.font='bold 1px Arial';ctx.textAlign='center';ctx.fillText(i===layout.length?'P':String(i+1),0,.34);ctx.restore();
    }
    const q=layout[selected];
    $('slotLabel').textContent=q?'红方 '+(selected+1)+' / '+layout.length:'点击地图放置红方';
    for(const k of ['face','delay','stance','deleteGuard','tryLayout'])$(k).disabled=!q;
    $('face').value=q?.yaw||0;$('delay').value=q?.delay||0;$('stance').value=+!!q?.duck;
    $('faceLabel').textContent=$('face').value+'°';$('delayLabel').textContent=$('delay').value+' s';
    code(q?editorCode(layout,prefs):'');
    try{localStorage.setItem(savedKey,JSON.stringify(layout))}catch{tell('无法保存布点，仍可复制挑战码。')}
  }
  canvas.onclick=e=>{
    const r=canvas.getBoundingClientRect();
    const x=Math.round(((e.clientX-r.left)/r.width-.5)*270)/10,z=Math.round(((e.clientY-r.top)/r.height-.5)*340)/10;
    const i=layout.findIndex(q=>Math.hypot(q.x-x,q.z-z)<.8);
    tell('');
    if(i>=0)selected=i;
    else{
      if(layout.length>=5)return tell('已放满 5 人。点击编号选中，再移除。');
      const yaw=(Math.round(Math.atan2(-x,z-10.97)*180/Math.PI)+360)%360;
      const next=[...layout,{x,z,yaw,delay:0,duck:false}];
      if(!validLayout(next))return tell('请放在空地上，离出生点至少 3 米。');
      layout=next;selected=layout.length-1;
    }
    paint();
  };
  for(const k of ['face','delay','stance'])$(k).oninput=()=>{
    if(!layout[selected])return;
    Object.assign(layout[selected],{yaw:+$('face').value,delay:+$('delay').value,duck:!!+$('stance').value});
    paint();
  };
  $('deleteGuard').onclick=()=>{layout.splice(selected,1);selected=layout.length-1;paint();tell('')};
  $('tryLayout').onclick=()=>launch('editor',[editorCode(layout,prefs)]);
  $('dailyStart').onclick=()=>launch('daily',[daily().code]);
  $('startCode').onclick=()=>{
    const c=$('enterCode').value.trim().toUpperCase();
    if(!decode(c))return tell('挑战码无效，请核对内容。');
    launch('friend',[c]);
  };
  $('enterCode').onkeydown=e=>{if(e.key==='Enter')$('startCode').click()};
  $('copyCode').onclick=async()=>{
    const input=$('shareCode');input.select();
    try{await navigator.clipboard.writeText(input.value);tell('已复制挑战码')}
    catch{tell('已选中挑战码，按 ⌘C 或 Ctrl+C 复制。')}
  };
  function select(i){
    tell('');
    [...$('labTabs').children].forEach((b,j)=>{
      b.setAttribute('aria-pressed',String(i===j));b.classList.toggle('on',i===j);
      $(['dailyPanel','bookPanel','layoutPanel'][j]).hidden=i!==j;
    });
    const data=journal(),today=daily();
    $('codeRow').hidden=i===1;
    $('dayLabel').textContent=today.day+' UTC  ·  往返预瞄  ·  每侧 5 人';
    $('dailyBest').textContent=data.day===today.day&&data.best?'本机最佳 '+(data.best/1000).toFixed(3)+' s':'今日尚未通关';
    $('bookTitle').textContent=data.book.length?'待复习 '+data.book.length+' 局':'没有待复习的局面';
    $('startBook').disabled=!data.book.length;
    $('startBook').onclick=()=>launch('book',data.book.map(r=>r.code));
    $('bookList').replaceChildren(...data.book.map((r,j)=>{
      const b=document.createElement('button');b.textContent=String(j+1).padStart(2,'0')+'　'+(modes[r.mode]||'训练')+'　·　'+r.code.slice(3,10)+'　重练 →';
      b.onclick=()=>launch('book',[r.code]);return b;
    }));
    if(i===2)paint();
    else{code(today.code);$('lastCode').disabled=!decode(data.last)}
  }
  $('lastCode').onclick=()=>{code(journal().last);tell('已显示最近完成的对局码。')};
  $('todayCode').onclick=()=>{code(daily().code);tell('已显示今日挑战码。')};
  [...$('labTabs').children].forEach((b,j)=>b.onclick=()=>select(j));
  function open(el,i){source=el;panel.hidden=false;$('front').inert=true;select(i);$('closeLab').focus()}
  $('openLab').onclick=e=>open(e.currentTarget,0);
  $('openEditor').onclick=e=>open(e.currentTarget,2);
  $('closeLab').onclick=close;panel.onclick=e=>{if(e.target===panel)close()};
}
