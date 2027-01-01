import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createPackage,extractFile} from '@electron/asar';
import * as pe from 'resedit';
import {execFileSync} from 'node:child_process';
import yazl from 'yazl';
import {pipeline} from 'node:stream/promises';
const {join,resolve}=path;
const cache=resolve(process.env.RUSH_CACHE||'build/cache');
const out=resolve(process.env.WIN_OUT||'../outputs');
const stage=resolve('build/standalone');
const src=resolve('build/desktop');
for(const f of [src,out,cache,stage])fs.mkdirSync(f,{recursive:true});
const version='45.8.2';
const hashes={
  x64:'995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3',
  arm64:'5d12016a128e277d8f765daccd6102ceae349f526b6f77879fb7b75fe8a55e94'
};
const html=fs.readFileSync('../outputs/AK Rush.html');
const icon=fs.readFileSync('win/Rush.ico');
const appName='AK Rush';
const release=JSON.parse(fs.readFileSync('package.json','utf8')).version;
const [major,minor,patch]=release.split('.').map(Number);
fs.writeFileSync(join(src,'package.json'),JSON.stringify({
  name:'ak-rush',productName:appName,version:release,main:'main.cjs',private:true
}));
for(const k of ['main.cjs','preload.cjs','Rush.ico'])fs.copyFileSync('win/'+k,join(src,k));
fs.writeFileSync(join(src,'arena.html'),html);
const asar=join(stage,'app.asar');
await createPackage(src,asar);
if(!extractFile(asar,'arena.html').equals(html))throw Error('Game bundle mismatch');

async function getRuntime(arch){
  const file='electron-v'+version+'-win32-'+arch+'.zip',local=join(cache,file);
  if(!fs.existsSync(local)){
    const download=await fetch('https://github.com/electron/electron/releases/download/v'+version+'/'+file);
    if(!download.ok)throw Error('Electron '+download.status);
    await pipeline(download.body,fs.createWriteStream(local+'.part'));
    fs.renameSync(local+'.part',local);
  }
  const digest=createHash('sha256').update(fs.readFileSync(local)).digest('hex');
  if(digest!==hashes[arch])throw Error('Invalid runtime digest for '+file);
  return local;
}
function brand(source,dest){
  const app=pe.NtExecutable.from(fs.readFileSync(source));
  const res=pe.NtExecutableResource.from(app);
  const icons=pe.Data.IconFile.from(icon).icons.map(item=>item.data);
  const group=pe.Resource.IconGroupEntry.fromEntries(res.entries)[0];
  pe.Resource.IconGroupEntry.replaceIconsForResource(res.entries,group.id,group.lang,icons);
  const vi=pe.Resource.VersionInfo.fromEntries(res.entries)[0];
  vi.setFileVersion(major,minor,patch,0,1033);vi.setProductVersion(major,minor,patch,0,1033);
  vi.setStringValues({lang:1033,codepage:1200},{FileDescription:'AK RUSH - Warehouse 01',
    ProductName:appName,InternalName:'AKRush',OriginalFilename:'AK Rush.exe',CompanyName:'AK RUSH'});
  vi.outputToResourceEntries(res.entries);
  res.outputResource(app);
  fs.writeFileSync(dest,Buffer.from(app.generate()));
}
async function pack(arch){
  const dest=join(stage,arch),game=join(dest,appName);
  fs.mkdirSync(dest,{recursive:true});
  const runtime=await getRuntime(arch);
  if(!fs.existsSync(join(game,'.ok-'+version))){
    fs.mkdirSync(game,{recursive:true});
    if(process.platform==='linux')execFileSync('unzip',['-oq',runtime,'-d',game]);
    else execFileSync('tar',['-xf',runtime,'-C',game]);
    fs.writeFileSync(join(game,'.ok-'+version),'');
  }
  brand(join(game,'electron.exe'),join(game,'AK Rush.exe'));
  fs.writeFileSync(join(game,'README.txt'),'\ufeff'+fs.readFileSync('win/README.txt','utf8').replace(/\r?\n/g,'\r\n'));
  fs.copyFileSync(asar,join(game,'resources/app.asar'));
  const zip=new yazl.ZipFile();
  const file=join(out,'AK Rush Windows '+arch+'.zip');
  const done=pipeline(zip.outputStream,fs.createWriteStream(file));
  for(const name of fs.readdirSync(game,{recursive:true}).sort()){
    const rel=name.split(path.sep).join('/');
    if(rel==='electron.exe'||rel==='resources/default_app.asar'||rel.startsWith('.'))continue;
    if(rel.startsWith('locales/')&&!['en-US','zh-CN','zh-TW'].includes(path.basename(rel,'.pak')))continue;
    if(fs.statSync(join(game,name)).isFile())zip.addFile(join(game,name),appName+'/'+rel,{compressionLevel:5});
  }
  zip.end();await done;
  console.log(arch,fs.statSync(file).size,'bytes',file);
}
for(const arch of process.argv.slice(2).length?process.argv.slice(2):Object.keys(hashes))await pack(arch);
