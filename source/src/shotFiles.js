import {clipNames} from './audio.js';
const rate=44100,limit=rate*5;
const ids=[['awp','AWP'],['rifle','AK-47'],['deagle','沙鹰'],['usp','USP-S']];
const prefix='akRush.shot.';
// Store up to five seconds of mono PCM. Never keep a filesystem path or
// ship user-selected audio in builds, replays or shared preferences.
function pack(wave){
  const bytes=new Uint8Array(wave.length*2);
  const data=new DataView(bytes.buffer);
  for(let i=0;i<wave.length;i++)data.setInt16(2*i,Math.round(wave[i]*32767),true);
  let raw='';
  for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(raw);
}
function unpack(encoded){
  if(typeof encoded!=='string'||encoded.length>limit*3)throw Error();
  const raw=atob(encoded);
  if(raw.length<32||raw.length>limit*2||raw.length%2)throw Error();
  const wave=new Float32Array(raw.length/2);
  for(let i=0;i<wave.length;i++)wave[i]=((raw.charCodeAt(2*i)|(raw.charCodeAt(2*i+1)<<8))<<16>>16)/32768;
  return wave;
}
async function readShot(file){
  if(!file.size||file.size>12*1024*1024)throw Error('请选择 12 MB 以内的音频');
  let buf;
  try{
    const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
    buf=await new Offline(1,1,rate).decodeAudioData(await file.arrayBuffer());
  }catch{throw Error('无法读取，请试试 WAV 或 MP3 文件')}
  let peak=0,onset=0;
  // Average the first pair. If an out-of-phase stereo file cancels, use L.
  const a=buf.getChannelData(0),b=buf.numberOfChannels>1?buf.getChannelData(1):a;
  const mono=new Float32Array(Math.min(buf.length,rate*15));
  for(let i=0;i<mono.length;i++){
    mono[i]=(a[i]+b[i])*.5;peak=Math.max(peak,Math.abs(mono[i]));
  }
  if(peak<.0002)for(let i=0;i<mono.length;i++){mono[i]=a[i];peak=Math.max(peak,Math.abs(mono[i]))}
  if(!Number.isFinite(peak)||peak<.0002)throw Error('前 15 秒内未检测到声音');
  while(onset<mono.length&&Math.abs(mono[onset])<peak*.024)onset++;
  onset=Math.max(0,onset-60);
  const wave=mono.slice(onset,onset+limit);
  if(wave.length<32)throw Error('音频太短');
  for(let i=0;i<wave.length;i++)wave[i]*=.93/peak*Math.min(1,(wave.length-1-i)/1102,i/4);
  return {name:file.name.slice(0,100),encoded:pack(wave),wave};
}
export function bindShots(sound){
  const panel=document.getElementById('shotOptions'),tray=document.getElementById('shotRows');
  const note=document.getElementById('shotNote');
  const message='导入单发录音，自动去掉开头静音，最多保留 5 秒。仅保存在本机。';
  note.textContent=message;
  const custom=sound.custom;
  let dirty=false,revision=0;
  sound.clipPayload=()=>{
    if(!dirty)return;
    dirty=false;
    return Object.fromEntries(Object.entries(custom).map(([k,v])=>[clipNames.indexOf(k),v.encoded]));
  };
  const rows=[];
  function choose(id,shot){
    let saved=true;
    if(shot)custom[id]=shot;else delete custom[id];
    try{
      if(shot)localStorage.setItem(prefix+id,JSON.stringify({name:shot.name,encoded:shot.encoded}));
      else localStorage.removeItem(prefix+id);
    }catch{saved=false}
    dirty=true;revision++;sound.stop();sound.syncClips();
    for(const update of rows)update();
    note.textContent=saved?message:'本次生效，当前浏览器不允许保存音频。';
  }
  for(const [id,title] of ids){
    try{
      const item=JSON.parse(localStorage.getItem(prefix+id));
      if(item&&typeof item.name==='string'){
        custom[id]={...item,wave:unpack(item.encoded)};dirty=true;
      }
    }catch{}
    const row=document.createElement('div');
    row.className='shotRow';row.dataset.shot=id;
    row.innerHTML='<strong></strong><span></span><button type="button">试听</button><button type="button">导入</button><button type="button">还原</button><input type="file" hidden accept="audio/*,.wav,.mp3,.m4a">';
    const [label,name,play,add,reset,input]=row.children;
    label.textContent=title;
    for(const btn of [play,add,reset])btn.setAttribute('aria-label',btn.textContent+' '+title+' 枪声');
    const update=()=>{
      name.textContent=name.title=custom[id]?.name||'默认录音';
      reset.disabled=!custom[id];
      document.getElementById('shotState').textContent=Object.keys(custom).length?'已自定义':'试听与导入';
    };
    rows.push(update);update();
    play.onclick=async()=>{
      if(!sound.volume){note.textContent='音效已静音，请先调高音量。';return}
      const stamp=++revision;
      await sound.unlock();
      if(stamp!==revision||!panel.open)return;
      if(!sound.initialized){note.textContent='无法启用声音，请检查系统音频设备。';return}
      sound.stop();
      const me={weapon:id==='rifle'?'ak':id,x:0,z:0,mag:1};
      sound.event('shot',me,me,{target:true});
      note.textContent=message;
    };
    add.onclick=()=>input.click();
    reset.onclick=()=>choose(id,null);
    input.onchange=async()=>{
      const file=input.files[0];if(!file)return;
      input.value='';const stamp=++revision;
      note.textContent='正在读取音频…';
      try{
        const sample=await readShot(file);
        if(stamp===revision)choose(id,sample);
      }catch(e){if(stamp===revision)note.textContent=e.message}
    };
    tray.append(row);
  }
  return ()=>{revision++;sound.stop();panel.open=false;note.textContent=message};
}
