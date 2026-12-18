const fs=require('node:fs'),path=require('node:path');process.chdir(__dirname);
const source=f=>fs.readFileSync(f,'utf8');
const scripts=['core.js','support.js','art.js','ui.js','city.js','voice.js','desk.js','events.js'].map(source).join('\n');
new Function(scripts);
const html=source('index.tpl').replace('/*CSS*/',()=>source('mobile.css')).replace('/*CITY*/',()=>source('city.css')+source('plus.css')+source('travel.css')).replace('/*JS*/',()=>scripts);
if(html.includes('\uFFFD')||scripts.includes('</script>'))throw Error('build error');
fs.writeFileSync('index.html',html);
