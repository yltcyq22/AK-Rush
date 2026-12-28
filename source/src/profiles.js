// Files contain one explicit set of preferences, never stats, sounds or paths.
const key='akRush.profiles.v1';
const safeName=name=>(String(name||'').replace(/[\u0000-\u001f\\/:*?"<>|]/g,' ').trim().slice(0,28)||'我的训练');
export function calibration(dpi,sens){
  const edpi=dpi*sens;
  return {edpi,cm:360*2.54/(.022*edpi)};
}
export function bindProfiles(ui,defaults,normalize,notice){
  const $=id=>document.getElementById(id),pick=$('profilePick'),name=$('profileName'),p=ui.prefs;
  const snapshot=obj=>{
    const result={};
    for(const k in defaults)if(Object.hasOwn(obj,k)&&typeof obj[k]===typeof defaults[k])result[k]=obj[k];
    return result;
  };
  let entries=[];
  try{
    const stored=JSON.parse(localStorage.getItem(key)||'[]');
    if(Array.isArray(stored))entries=stored.filter(x=>x?.name&&x?.prefs).slice(0,32);
  }catch{}
  function render(index){
    pick.replaceChildren(new Option('选择已保存的配置',''));
    entries.forEach((x,i)=>pick.add(new Option(safeName(x.name),String(i))));
    pick.value=index==null?'':String(index);
    $('loadProfile').disabled=pick.value==='';
  }
  const save=(title,values,imported)=>{
    let n=safeName(title);
    if(imported){
      const base=n.slice(0,22);let seq=2;
      while(entries.some(x=>x.name===n))n=base+' ('+(seq++)+')';
    }
    const i=entries.findIndex(x=>x.name===n);
    if(i<0&&entries.length>=32)throw Error('配置已满，请用已有名称保存');
    const next=entries.slice(),target=i<0?entries.length:i;
    next[target]={name:n,prefs:snapshot(values)};
    localStorage.setItem(key,JSON.stringify(next));entries=next;
    render(target);name.value=n;
  };
  const apply=values=>{
    const best=p.best;
    Object.assign(p,normalize(snapshot(values)),{best});
    ui.match.configure(p);ui.match.setRecoil(p.recoil);
    ui.match.nativeRestart=true;ui.match.resetSession();ui.match.reset();
    ui.refresh();
    if(ui.mode==='paused'){
      $('pauseData').textContent='训练配置已切换 · 新回合';
      $('startText').textContent='开始训练';
    }
    notice('已应用配置 · '+name.value);
  };
  render();
  pick.onchange=()=>{
    $('loadProfile').disabled=!pick.value;
    name.value=entries[pick.value]?.name||'';
  };
  $('saveProfile').onclick=()=>{
    try{save(name.value,p,false);notice('配置已保存 · '+name.value)}catch{notice('无法保存，检查本地空间或配置数量')}
  };
  $('loadProfile').onclick=()=>{if(pick.value!=='')apply(entries[pick.value].prefs)};
  $('exportProfile').onclick=async()=>{
    const body=JSON.stringify({type:'AK Rush',version:1,name:safeName(name.value),prefs:snapshot(p)},null,2);
    try{
      const host=location.protocol==='file:'&&window.webkit?.messageHandlers?.akRush;
      if(host){host.postMessage({action:'exportProfile',data:body});return}
      if(window.akWindows?.saveProfile){
        if(await window.akWindows.saveProfile(body))notice('配置已导出');
        return;
      }
      const a=document.createElement('a');a.download='AK Rush - '+safeName(name.value)+'.json';
      a.href=URL.createObjectURL(new Blob([body],{type:'application/json'}));a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),3000);
    }catch{notice('导出失败')}
  };
  const file=$('profileFile');
  $('importProfile').onclick=()=>file.click();
  file.onchange=async()=>{
    const f=file.files[0];if(!f)return;
    file.value='';
    try{
      if(f.size>65536)throw Error();
      const item=JSON.parse(await f.text()),v=item?.prefs;
      if(item?.type!=='AK Rush'||item.version!==1||!v||Array.isArray(v)||typeof v!=='object'||
        !Number.isFinite(v.sensitivity)||Object.keys(v).some(k=>!Object.hasOwn(defaults,k)||typeof defaults[k]!==typeof v[k]||(typeof v[k]==='number'&&!Number.isFinite(v[k]))))throw Error();
      save(item.name,normalize(v),true);apply(entries[pick.value].prefs);
    }catch{notice('导入失败，请检查 AK Rush 配置文件和存储空间')}
  };
  const dpi=$('dpi');
  function paint(){
    const {edpi,cm}=calibration(p.dpi,p.sensitivity);
    $('calibration').textContent=Math.round(edpi*100)/100+' eDPI   ·   '+cm.toFixed(2)+' cm/360°';
  }
  dpi.oninput=()=>{if(+dpi.value>=50&&+dpi.value<=100000){p.dpi=Math.round(+dpi.value);paint()}};
  dpi.onchange=()=>{dpi.value=p.dpi;ui.refresh()};
  $('sensNumber').addEventListener('input',paint);
  return ()=>{dpi.value=p.dpi;paint()};
}
