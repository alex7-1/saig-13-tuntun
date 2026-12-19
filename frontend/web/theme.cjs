'use strict'
// 明暗模式（2026-12-19 现场规则：明暗两种主题都要有）。
// 1）boot：放在每个页面 <head> 最前面，首屏前就定好明暗，不闪白。
//    记忆用 localStorage 的 saig-theme（light / dark，没有就跟手机或电脑的系统设置），
//    在 <html> 上写 data-theme 和 color-scheme。各站共用部件读同一个 data-theme。
// 2）dark(css)：从亮色样式自动生成暗色覆盖。浅底变深底、深字变浅字、品牌色和插画不变，
//    每条带颜色的规则都在前面加 html[data-theme="dark"]，层叠顺序和原来一样。
const boot=`(function(){var d=document.documentElement,k='saig-theme',q=window.matchMedia?matchMedia('(prefers-color-scheme: dark)'):null;
function saved(){try{var v=localStorage.getItem(k);return v==='dark'||v==='light'?v:''}catch(e){return ''}}
function apply(){var t=saved()||(q&&q.matches?'dark':'light');d.setAttribute('data-theme',t);d.style.colorScheme=t;
var m=document.querySelector('meta[name="theme-color"]');if(m){if(!m.getAttribute('data-light'))m.setAttribute('data-light',m.getAttribute('content')||'');m.setAttribute('content',t==='dark'?'${'#'}DARKBAR':m.getAttribute('data-light'))}
else if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',apply,{once:true});
try{window.dispatchEvent(new CustomEvent('saig-theme',{detail:t}))}catch(e){}}
window.SaigTheme={get:function(){return d.getAttribute('data-theme')||'light'},choice:function(){return saved()||'auto'},
set:function(t){try{if(t==='dark'||t==='light')localStorage.setItem(k,t);else localStorage.removeItem(k)}catch(e){}apply()},
toggle:function(){this.set(this.get()==='dark'?'light':'dark');return this.get()}};
apply();if(q){var f=function(){if(!saved())apply()};q.addEventListener?q.addEventListener('change',f):q.addListener&&q.addListener(f)}
window.addEventListener('storage',function(e){if(e.key===k)apply()})})();`

// ---------- 颜色 ----------
const toLin=c=>{c/=255;return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4}
const fromLin=c=>c<=0.0031308?12.92*c:1.055*Math.max(c,0)**(1/2.4)-0.055
function toLab([r,g,b]){
 r=toLin(r);g=toLin(g);b=toLin(b)
 const l=Math.cbrt(0.4122214708*r+0.5363325363*g+0.0514459929*b),m=Math.cbrt(0.2119034982*r+0.6806995451*g+0.1073969566*b),s=Math.cbrt(0.0883024619*r+0.2817188376*g+0.6299787005*b)
 const L=0.2104542553*l+0.793617785*m-0.0040720468*s,A=1.9779984951*l-2.428592205*m+0.4505937099*s,B=0.0259040371*l+0.7827717662*m-0.808675766*s
 return {L,C:Math.hypot(A,B),h:Math.atan2(B,A)}
}
function linRgb(L,C,h){
 const a=C*Math.cos(h),b=C*Math.sin(h)
 const l=(L+0.3963377774*a+0.2158037573*b)**3,m=(L-0.1055613458*a-0.0638541728*b)**3,s=(L-0.0894841775*a-1.291485548*b)**3
 return [4.0767416621*l-3.3077115913*m+0.2309699292*s,-1.2684380046*l+2.6097574011*m-0.3413193965*s,-0.0041960863*l-0.7034186147*m+1.707614701*s]
}
function fromLab({L,C,h}){
 L=Math.min(1,Math.max(0,L))
 let v=linRgb(L,C,h)
 for(let i=0;i<24&&v.some(x=>x<-1e-4||x>1+1e-4);i++){C*=0.88;v=linRgb(L,C,h)}
 return v.map(x=>Math.round(Math.min(1,Math.max(0,fromLin(x)))*255))
}
const NAMED={white:[255,255,255],black:[0,0,0]}
function parse(t){
 t=t.trim().toLowerCase()
 if(NAMED[t])return {rgb:NAMED[t],a:1}
 if(t[0]==='#'){
  let h=t.slice(1)
  if(h.length===3||h.length===4)h=[...h].map(x=>x+x).join('')
  if(h.length!==6&&h.length!==8)return null
  const n=[0,2,4,6].map(i=>parseInt(h.slice(i,i+2),16))
  return {rgb:n.slice(0,3),a:h.length===8?n[3]/255:1}
 }
 const m=t.match(/^(rgba?|hsla?)\((.*)\)$/);if(!m)return null
 const parts=m[2].replace(/\s*\/\s*/,',').split(/[\s,]+/).filter(Boolean)
 const num=(x,scale)=>x.endsWith('%')?parseFloat(x)*scale/100:parseFloat(x)
 const a=parts[3]==null?1:num(parts[3],1)
 if(m[1].startsWith('rgb'))return {rgb:parts.slice(0,3).map(x=>num(x,255)),a}
 const H=parseFloat(parts[0])/360,S=num(parts[1],1),Li=num(parts[2],1)
 const f=n=>{const k=(n+H*12)%12,q=S*Math.min(Li,1-Li);return 255*(Li-q*Math.max(-1,Math.min(k-3,9-k,1)))}
 return {rgb:[f(0),f(8),f(4)],a}
}
function format(rgb,a){
 if(a>=0.999)return '#'+rgb.map(x=>x.toString(16).padStart(2,'0')).join('')
 return 'rgba('+rgb.join(',')+','+(+a.toFixed(3))+')'
}
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
// 按用途换色。fg 字和图标，bg 底色，line 边框，shadow 阴影，keep 品牌色不动。
const ROLE={
 fg(c,a){if(c.L<0.62)return [{L:0.95-c.L*0.36,C:Math.min(c.C,0.14),h:c.h},a];return [c,a]},
 // 页面底（约 0.97）最深，白卡片略亮一点，浅色小块再亮一点并保留一点原来的色调；没有色调的加一点蓝。
 bg(c,a){
  if(a<0.3&&c.L<0.5)return [{L:1,C:0,h:0},a]
  const tint=c.C<0.012?{C:0.014,h:4.5}:{C:Math.min(c.C*0.8,0.06),h:c.h}
  if(c.L>=0.965)return [{L:0.17+(c.L-0.965)*1.3,...tint},a]
  if(c.L>=0.8&&c.C<0.12)return [{L:0.215+(0.965-c.L)*0.55,...tint},a]
  if(c.C<0.045&&c.L>=0.35)return [{L:clamp(1.05-c.L,0.3,0.62),C:c.C,h:c.h},a]
  return [c,a]
 },
 // 品牌色变量（按钮底和链接字都用）：太深的提亮一点，深底上的字看得清，按钮上的白字也还清楚。
 accent(c,a){if(c.L<0.62&&c.C>=0.05)return [{L:0.63,C:c.C,h:c.h},a];return [c,a]},
 line(c,a){
  if(a<0.35&&c.L<0.5)return [{L:1,C:0,h:0},a*0.9]
  if(c.L>=0.75&&c.C<0.12)return [{L:0.3+(1-c.L)*0.35,C:Math.min(c.C,0.04),h:c.h},a]
  if(c.L<0.4&&c.C<0.06)return [{L:0.9-c.L,C:c.C,h:c.h},a]
  return [c,a]
 },
 shadow(c,a){if(c.L>0.7)return ROLE.bg(c,a);return [c,a]},
 keep:(c,a)=>[c,a]
}
function convert(token,role){
 const p=parse(token);if(!p)return token
 const [c,a]=ROLE[role](toLab(p.rgb),p.a)
 return format(fromLab(c),a)
}
const COLOR=/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\([^()]*\)|\b(?:white|black)\b/g
// 只换 url(...) 以外的颜色，图片和内嵌图标保持原样。
function recolor(value,role){
 let out='',i=0
 for(const m of value.matchAll(/url\((?:[^()"']|"[^"]*"|'[^']*')*\)/gi)){out+=value.slice(i,m.index).replace(COLOR,t=>convert(t,role))+m[0];i=m.index+m[0].length}
 return out+value.slice(i).replace(COLOR,t=>convert(t,role))
}

// ---------- 样式表 ----------
function stripComments(s){
 let out='',q=null
 for(let i=0;i<s.length;i++){
  const c=s[i]
  if(q){out+=c;if(c==='\\'){out+=s[++i]||''}else if(c===q)q=null;continue}
  if(c==='"'||c==="'"){q=c;out+=c;continue}
  if(c==='/'&&s[i+1]==='*'){const e=s.indexOf('*/',i+2);i=e<0?s.length:e+1;continue}
  out+=c
 }
 return out
}
function blocks(s){
 const out=[];let depth=0,q=null,par=0,start=0,pre='',body=0
 for(let i=0;i<s.length;i++){
  const c=s[i]
  if(q){if(c==='\\')i++;else if(c===q)q=null;continue}
  if(c==='"'||c==="'"){q=c;continue}
  if(c==='('){par++;continue}
  if(c===')'){par=Math.max(0,par-1);continue}
  if(par)continue
  if(c==='{'){if(!depth){pre=s.slice(start,i).trim();body=i+1}depth++}
  else if(c==='}'){depth--;if(!depth){out.push([pre,s.slice(body,i)]);start=i+1}if(depth<0)depth=0}
  else if(c===';'&&!depth)start=i+1
 }
 return out
}
function split(s,sep){
 const out=[];let q=null,par=0,brk=0,start=0
 for(let i=0;i<s.length;i++){
  const c=s[i]
  if(q){if(c==='\\')i++;else if(c===q)q=null;continue}
  if(c==='"'||c==="'")q=c
  else if(c==='(')par++
  else if(c===')')par--
  else if(c==='[')brk++
  else if(c===']')brk--
  else if(c===sep&&!par&&!brk){out.push(s.slice(start,i));start=i+1}
 }
 out.push(s.slice(start));return out
}
const FG=new Set(['color','-webkit-text-fill-color','caret-color','text-decoration-color','fill','stroke'])
const BG=new Set(['background','background-color','background-image'])
const SHADOW=new Set(['box-shadow','text-shadow'])
const KEEP=new Set(['accent-color'])
const isLine=p=>p==='outline'||p==='outline-color'||p==='column-rule-color'||p==='text-decoration'||/^border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?$/.test(p)
function varRole(name,opt){
 if(opt.skipVar&&opt.skipVar.test(name))return null
 if(/shadow/i.test(name))return 'shadow'
 if(/line|border|stroke/i.test(name))return 'line'
 if(/ink|muted|gray|grey|dim|text|title|fg/i.test(name))return 'fg'
 if(/paper|light|bg|surface|card|panel|sheet|white/i.test(name))return 'bg'
 return 'accent'
}
function role(prop,opt){
 if(prop.startsWith('--'))return varRole(prop,opt)
 if(FG.has(prop))return 'fg'
 if(BG.has(prop))return 'bg'
 if(SHADOW.has(prop))return 'shadow'
 if(KEEP.has(prop))return 'keep'
 if(isLine(prop))return 'line'
 return null
}
const D='html[data-theme="dark"]'
function darkSelector(sel){
 sel=sel.trim()
 if(/^:root\b/.test(sel))return D+sel.slice(5)
 if(/^html(?![\w-])/.test(sel))return D+sel.slice(4)
 return D+' '+sel
}
function rules(css,opt){
 let out=''
 for(const [pre,body] of blocks(css)){
  if(pre.startsWith('@')){
   if(/^@(media|supports|container|layer)\b/.test(pre)){const inner=rules(body,opt);if(inner)out+=pre+'{'+inner+'}\n'}
   continue
  }
  const sels=split(pre,',').map(s=>s.trim()).filter(Boolean)
  const keep=opt.skip?sels.filter(s=>!opt.skip.test(s)):sels
  if(!keep.length)continue
  const decls=[]
  for(const d of split(body,';')){
   const k=d.indexOf(':');if(k<0)continue
   const prop=d.slice(0,k).trim(),p=prop.toLowerCase()
   const r=role(prop.startsWith('--')?prop:p,opt);if(!r)continue
   const value=d.slice(k+1).trim()
   if(prop.startsWith('--')&&!COLOR.test(value)){COLOR.lastIndex=0;continue}
   COLOR.lastIndex=0
   decls.push(prop+':'+recolor(value,r))
   // 和原变量写在同一处，层叠关系不变。
   if(r==='accent'&&opt.accents&&opt.accents.has(prop))decls.push(prop+'-solid:'+recolor(value,'keep'))
  }
  // 白字压在主色上（选中的标签、按钮）：主色在暗色里提亮了，白字会看不清，这里改回原来的主色（-solid）。
  if(opt.accents&&opt.accents.size){
   const get=p=>{for(const d of split(body,';')){const k=d.indexOf(':');if(k>0&&d.slice(0,k).trim().toLowerCase()===p)return d.slice(k+1).trim()}return ''}
   const fg=parse(get('color').replace(/!important/,'')),bg=get('background')||get('background-color')
   if(fg&&fg.a>0.8&&toLab(fg.rgb).L>0.9&&/var\(--/.test(bg)){
    const solid=bg.replace(/var\((--[\w-]+)\)/g,(m,v)=>opt.accents.has(v)?'var('+v+'-solid,var('+v+'))':m)
    if(solid!==bg){
     const i=decls.findIndex(d=>/^background(-color)?:/.test(d));const d='background'+(get('background')?'':'-color')+':'+recolor(solid,'keep')
     if(i<0)decls.push(d);else decls[i]=d
    }
   }
  }
  if(decls.length)out+=keep.map(darkSelector).join(',')+'{'+decls.join(';')+'}\n'
 }
 return out
}
// 主色变量（role 是 accent、值是纯色）：暗色里在原处另存一份原色 --名字-solid，给白字底用。
function accentVars(css,opt){
 const names=new Set()
 for(const m of css.matchAll(/(?:^|[;{\s])(--[\w-]+)\s*:\s*([^;{}]+)/g)){
  const [,name,value]=m
  if(varRole(name,opt)!=='accent'||/var\(|gradient/.test(value)||!COLOR.test(value)){COLOR.lastIndex=0;continue}
  COLOR.lastIndex=0;names.add(name)
 }
 return names
}
// 插画（豚豚、换装、圆桌场景、城市景点图）不变色，像一张图片放在暗色页面上。
const ART=/#palTable\b|\.tt(Mascot|Body|Lid|Cheek|Mood|Bubbles|Boing|Float|Left|Right|Own)\b|\.pw(Room|Pet|Lid|Skin|Model|Pose|Cloud|Star|Love|Z|Pod|Studio|Cell|Shelf|Tiny|Banner|Icon)\b|\.pt(Emblem|Try)\b|\.swim\b|\.coopart\b/
const ART_VAR=/^--(coat|lid|pwSky|ptColor|ptDance|ptListen|skin|tt-|pv|pw|tilt|brow|lift|size)/
function dark(css,opt={}){
 const o={skip:opt.skip===undefined?ART:opt.skip,skipVar:opt.skipVar===undefined?ART_VAR:opt.skipVar}
 css=stripComments(css)
 return rules(css,{...o,accents:accentVars(css,o)})
}
// 页面脚本里直接写在 style="..." 上的颜色（如登录页的「管理后台」链接），样式表管不到，
// 按属性值另生成覆盖，带 !important 才压得过行内样式。
function inline(text){
 const seen=new Set();let out=''
 for(const m of text.matchAll(/style=\\?["']([^"'<>]{0,400})["']/g))
  for(const d of m[1].split(';')){
   const k=d.indexOf(':');if(k<0)continue
   const prop=d.slice(0,k).trim().toLowerCase(),value=d.slice(k+1).trim()
   // 插画里的 fill、stroke、--变量不动，只管字、底色和边框。
   const r=/^(fill|stroke|--)/.test(prop)?null:role(prop,{});if(!r||!COLOR.test(value)){COLOR.lastIndex=0;continue}
   COLOR.lastIndex=0
   const raw=prop+':'+value;if(seen.has(raw))continue;seen.add(raw)
   const sel=['^="'+raw+'"','*=";'+raw+'"','*="; '+raw+'"'].map(x=>D+' [style'+x+']').join(',')
   out+=sel+'{'+prop+':'+recolor(value,r)+'!important}\n'
  }
 return out
}
// 暗色时手机状态栏的颜色：用页面底色换出来。
const darkBar=convert('#f3f6fb','bg')
const bootScript=boot.replace('#DARKBAR',darkBar)
module.exports={dark,inline,boot:bootScript,convert,darkBar}
