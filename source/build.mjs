import {build} from 'esbuild';
import fs from 'node:fs';
const base64=path=>fs.readFileSync(path).toString('base64');
const fonts={Display:'anton/files/anton-latin-400-normal.woff2',Figures:'rajdhani/files/rajdhani-latin-700-normal.woff2'};
let faces='';
for(const [name,f] of Object.entries(fonts)){
  faces+="@font-face{font-family:"+name+";src:url(data:font/woff2;base64,"+base64("node_modules/@fontsource/"+f)+") format('woff2');font-display:block}\n";
}
const test=process.argv.includes('--test');
const out=await build({entryPoints:['src/main.js'],bundle:true,minify:!test,legalComments:'inline',format:'iife',write:false,target:['chrome110','safari16.4'],define:{__TEST__:String(test)}});
const js=out.outputFiles[0].text.replaceAll('</script>','<\\/script>');
const license='\n<!--\n'+fs.readFileSync('node_modules/gl-matrix/LICENSE.md','utf8')+'\n'+['anton','rajdhani'].map(k=>fs.readFileSync('node_modules/@fontsource/'+k+'/LICENSE','utf8')).join('\n')+'\n-->\n';
const release=JSON.parse(fs.readFileSync('package.json','utf8')).version.replace(/\.0$/,'');
const body=fs.readFileSync('src/index.html','utf8').replaceAll('__RELEASE__',release).replace('/*FONTS*/',()=>faces).replace('/*CSS*/',()=>fs.readFileSync('src/game.css','utf8')+'\n'+fs.readFileSync('src/front.css','utf8')).replace('/*GAME*/',()=>js)+license;
fs.mkdirSync(test?'shots':'../outputs',{recursive:true});
const filename=test?'test.html':'../outputs/AK Rush.html';
fs.writeFileSync(filename,body);
console.log(filename,(Buffer.byteLength(body)/1048576).toFixed(2)+' MiB');
