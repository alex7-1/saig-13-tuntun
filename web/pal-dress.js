'use strict'
// 形象分层绘制，底图沿用站内透明头像。搭配只存选项代号。
const PalWear=(()=>{
const photo='/wuhan/img/avatar-256.png'
const fields=['color','shape','coat','hat','bag','move']
const tabs={set:'套装',persona:'性格',color:'颜色',shape:'形象',coat:'衣服',hat:'头饰',bag:'挂件',move:'动作'}
const colors={
 sea:['晴空蓝','#86c9ff','#448ce0','#d3efff'],mint:['薄荷绿','#6ce5cd','#25ab97','#c5f6e8'],
 rose:['蜜桃粉','#ffa4c3','#f36893','#ffe2eb'],peach:['杏子橙','#ffc372','#f68a37','#ffebc5'],
 lemon:['奶油黄','#ffdf77','#dfac37','#fff2c2'],lilac:['香芋紫','#bda8ff','#8967de','#ebe3ff'],
 berry:['珊瑚红','#ff9186','#f64a57','#ffdad2'],ink:['雾霾蓝','#87a2c2','#3f5b88','#d8e6f4']
}
const choices={
 color:Object.fromEntries(Object.entries(colors).map(([v,a])=>[v,a[0]])),
 shape:{plain:'江豚',bunny:'小白兔',bear:'小熊',kitten:'奶猫',dino:'小龙',angel:'天使'},
 coat:{plain:'不穿',sailor:'海军衫',hoodie:'连帽衫',overalls:'背带裤',berry:'草莓裙',mandarin:'如意衫'},
 hat:{none:'不戴',crown:'小皇冠',sprout:'小嫩芽',bow:'蝴蝶结',cap:'棒球帽',beret:'贝雷帽',flower:'小雏菊',star:'星星夹'},
 bag:{none:'不挂',camera:'小相机',satchel:'邮差包',shell:'贝壳包',heart:'爱心包',lemon:'柠檬包'},
 move:{float:'轻轻飘',bounce:'蹦蹦跳',nod:'点点头',roll:'转一圈',kiss:'送爱心',sleep:'打瞌睡'}
}
const pack=(...args)=>Object.fromEntries(fields.map((k,i)=>[k,args[i]]))
const sets=[
 ['江城船长',pack('sea','plain','sailor','crown','none','float')],
 ['草莓奶昔',pack('rose','bunny','berry','bow','heart','kiss')],
 ['森系小熊',pack('mint','bear','overalls','sprout','camera','bounce')],
 ['落日旅行',pack('peach','kitten','hoodie','beret','satchel','nod')],
 ['星月天使',pack('lilac','angel','sailor','star','shell','roll')],
 ['如意小龙',pack('lemon','dino','mandarin','flower','lemon','bounce')]
]
const standard=sets[0][1]
const safe=p=>Object.fromEntries(fields.map(k=>[k,Object.hasOwn(choices[k],p?.[k])?p[k]:standard[k]]))
const same=(a,b)=>fields.every(k=>a[k]===b[k])
const iconPaths={
 yuan:'M13 2 4 14h7l-1 8 10-13h-7z',wen:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM8 11l3 3 5-6',
 meng:'M12 21C9 18 2 14 2 8a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 6-7 10-10 13z',qiao:'M12 2 2 9l10 13L22 9zM2 9h20M12 2 8 9l4 13 4-13z',
 back:'M14 5l-7 7 7 7', undo:'M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12',redo:'M15 5l5 5-5 5m5-5H10a6 6 0 0 0 0 12',
 pen:'m4 16 11-11a3 3 0 0 1 4 4L8 20l-5 1zM13 7l4 4',
 dice:'M5 6q-3 .8-2 4l3 10q.7 2 3 1l11-3q2-.7 1-3L18 5q-.7-3-4-2zM8 10h.2M12 12h.2M16 14h.2',
 check:'m5 12 4 4 10-10', reset:'M4 5v6h6M4 11a8 8 0 1 1 1 6', close:'M6 6l12 12M6 18 18 6',
 shine:'M10 3c0 6 2 9 8 9-6 0-8 3-8 9 0-6-2-9-8-9 6 0 8-3 8-9zM19 3v5m-2.5-2.5h5',
 shirt:'M9 4 3 7l2 5 3-1v9h9v-9l3 1 2-5-6-3q-3 6-7 0z', play:'M7 5l11 7-11 7z',
 right:'M9 5l7 7-7 7',none:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M6.5 6.5l11 11'
}
const icon=k=>'<svg class="pwIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" aria-hidden="true"><path d="'+iconPaths[k]+'"/></svg>'
const star=(x,y,s,c='#ffdf68')=>'<path transform="translate('+x+' '+y+') scale('+s+')" d="M-2-12Q0-17 2-12L5-6 12-5Q17-4 13 0L8 5 9 12Q10 16 5 14L0 11-6 14Q-10 15-9 11L-8 5-13 0Q-17-4-12-5L-5-6Z" fill="'+c+'"/>'
const heart='<path d="M0-8C-12-27-36-5 0 16 36-5 12-27 0-8" fill="#ff647f"/><path d="M-11-6q1-4 5-3" stroke="#fff" stroke-width="3" stroke-linecap="round"/>'
const pair=p=>p+'<g transform="translate(256 0) scale(-1 1)">'+p+'</g>'
const dot=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
const seam=(d,col,w=2)=>'<path d="'+d+'" stroke="'+col+'" fill="none" stroke-width="'+w+'" stroke-linecap="round"/>'
const path=(d,c)=>'<path d="'+d+'" fill="'+c+'"/>'
const gradients={
 gold:['#fff4a8','#ffd339','#ff8a19'],red:['#ff989f','#ff536d','#c82b54'],pink:['#ffd4eb','#ff96c6','#e84a94'],
 blue:['#77cdff','#398aff','#1455c5'],navy:['#5475b8','#294d99','#182f65'],cream:['#fff','#fffbee','#e7cda5'],
 lilac:['#e7d4ff','#b695ff','#815ce2'],green:['#c9ffb1','#55d497','#199f77'],brown:['#ffe6ad','#e69850','#b3612d'],
 aqua:['#ccfff6','#6de9df','#31a0c4'],white:['#fff','#f2f8ff','#b3d0ed']
}
let serial=0
function layer(content,cls){
 if(!content)return ''
 const id='pwG'+(++serial)+'-'
 const defs=Object.keys(gradients).filter(k=>content.includes('~'+k+'~')).map(k=>{
  const [a,b,c]=gradients[k]
  return '<linearGradient id="'+id+k+'" x1="0" x2=".22" y2="1"><stop stop-color="'+a+'"/><stop offset=".54" stop-color="'+b+'"/><stop offset="1" stop-color="'+c+'"/></linearGradient>'
 }).join('')
 return '<svg class="pwLayer '+cls+'" viewBox="0 0 256 288" aria-hidden="true"><defs>'+defs+'</defs>'+content.replace(/~(\w+)~/g,(_,k)=>'url(#'+id+k+')')+'</svg>'
}
const shapes={
 bunny:pair(path('M59 72C-10-25 43-86 79 4L99 55Z','~white~')+path('M65 58C15-20 45-56 68 4L84 51Z','#ffb7d0')),
 bear:pair(dot(54,48,36,'~brown~')+dot(54,48,23,'~cream~')+dot(53,50,16,'#e89481')),
 kitten:pair(path('M34 111Q11 55 31 16Q40 3 99 42Z','~cream~')+path('M39 86Q27 55 40 30Q54 31 83 52Z','#ffacb0')),
 dino:pair(path('M54 82Q29 19 39 3C47-11 49 17 61 19Q76-10 79 7L75 41 93 58Z','~gold~')+seam('M45 10l4 20','#fff3b1',5)),
 angel:pair(path('M64 158C35 143 5 136-9 108Q-28 109-11 143Q-36 146-8 169Q-16 181 29 194L63 191Z','~white~')+seam('M-9 144Q2 153 18 154M-7 169L11 173','#acbfe5',3))
}
const details={
 kitten:pair(seam('M19 131l26 7M15 147l29-1M23 162l22-8','#775358',3)),
 dino:pair(path('M27 107Q-5 30 55 64L71 85Z','~green~')+path('M29 90Q12 48 53 73Z','#caff9f')),
 bear:pair(dot(39,138,4,'#fff9ce')+dot(52,142,3,'#fff9ce')),
 angel:'<ellipse cx="129" cy="5" rx="60" ry="13" fill="none" stroke="#ffe375" stroke-width="7"/>'
}
const bib='M47 164Q128 192 209 164Q224 194 202 225Q180 258 128 260Q76 258 54 225Q32 194 47 164Z'
const coats={
 sailor:path(bib,'~white~')+path('M43 166Q128 194 213 166Q215 208 129 228Q42 207 43 166','~navy~')+
  seam('M47 175Q61 202 128 221Q194 202 209 175','#fff',3)+path('M74 174L128 214 183 174Q128 190 74 174','#fff')+
  path('M124 213Q99 224 98 246L122 239 130 222 134 253 155 246Q149 225 133 212','~red~')+dot(128,214,11,'~gold~')+star(129,213,.43,'#fffef0'),
 hoodie:path(bib,'~lilac~')+path('M47 161Q75 183 117 181Q162 186 208 161Q235 187 198 201Q128 221 58 201Q21 184 47 161','~lilac~')+
  seam('M61 189Q129 213 196 189','#f1e7ff',4)+pair(seam('M97 201L95 226','#fff',4)+dot(95,227,4,'#fff'))+
  path('M90 251L105 228H151L166 251Q128 269 90 251','~lilac~')+star(128,229,.76),
 overalls:path(bib,'~cream~')+pair(path('M52 167L72 171 102 216 72 218Z','~blue~'))+
  path('M48 204Q129 213 208 204Q193 263 128 263Q63 263 48 204','~blue~')+pair(dot(79,211,8,'~gold~')+dot(77,208,2,'white'))+
  path('M103 220H153Q157 251 128 250Q100 250 103 220','~blue~')+seam('M104 222Q102 245 128 246Q154 245 152 222','#a4deff',2)+star(128,231,.59),
 berry:path(bib,'~pink~')+pair(path('M48 168Q87 180 128 180Q130 219 84 204T48 168','~white~'))+
  path('M57 208Q128 221 199 208L224 247Q221 264 201 254Q180 270 157 259Q129 275 104 259Q75 271 55 254Q32 264 32 247Z','~pink~')+
  seam('M53 210Q128 227 203 210','#e14478',7)+[64,95,128,161,192].map((x,i)=>dot(x,i===2?246:i===0||i===4?232:241,5,'#fff5ed')).join('')+'<g transform="translate(128 203) scale(.8)">'+heart+'</g>',
 mandarin:path(bib,'~red~')+path('M46 162Q130 185 210 162L212 181Q128 213 44 181Z','~gold~')+
 seam('M129 186V257','#ffda7c',4)+[199,222,244].map(y=>seam('M110 '+y+'h36','#ffdc78',5)+dot(128,y,6,'~gold~')).join('')+
 pair(seam('M51 211q4-18 17-11t-3 13q10 6 17-4','#ffcb5c',3))
}
const hats={
 crown:path('M87 7L110 22 128-7 148 22 171 7 161 51Q129 62 94 51Z','~gold~')+seam('M96 45Q129 56 160 45','#fff6a2',5)+dot(87,7,6,'~gold~')+dot(171,7,6,'~gold~')+dot(128,-6,6,'~gold~')+path('M128 17L138 30 128 43 118 30Z','~red~'),
 sprout:seam('M128 40Q125 13 141-1','#29974e',9)+path('M127 20Q85 22 84-16Q124-16 127 20M131 10Q132-27 178-24Q177 7 131 10','~green~')+seam('M92-8L120 12M164-17L140 1','#d1ff8a',3),
 bow:'<g transform="translate(70 48) rotate(-23)">'+path('M-5-4Q-64-73-57 14Q-53 48-6 12M5-4Q64-73 57 14Q53 48 6 12','~red~')+seam('M-46-10Q-43-24-26-12M28-13Q45-23 45-6','#ffd5d9',6)+dot(0,1,16,'~red~')+dot(-4,-5,4,'#ffdedf')+'</g>',
 cap:'<g transform="rotate(10 130 39)">'+path('M47 70Q50-3 130 0Q199 1 207 70Z','~gold~')+seam('M128 3Q152 14 150 56','#fff3b5',3)+path('M49 66Q145 33 231 61Q254 83 222 87Q126 56 49 75Z','~brown~')+dot(129,0,8,'~brown~')+star(114,31,1,'#fff')+'</g>',
 beret:'<g transform="rotate(-15 115 38)">'+seam('M117 12L103-9','#834431',9)+path('M39 52C-18-22 237-26 211 48Q194 85 39 52','~red~')+path('M37 45Q105 67 204 45L193 66Q102 85 48 63','~red~')+star(77,53,.81)+'</g>',
 flower:Array.from({length:7},(_,i)=>'<ellipse cx="193" cy="21" rx="12" ry="23" transform="rotate('+i*360/7+' 193 48)" fill="~white~"/>').join('')+dot(193,48,18,'~gold~')+dot(188,41,4,'#fff'),
 star:'<g transform="rotate(-18 66 64)">'+seam('M35 69h65','#9468ed',13)+star(51,58,1.81,'~gold~')+star(93,56,1.1,'~gold~')+'</g>'
}
const bags={
 camera:'<rect x="-32" y="-19" width="64" height="43" rx="10" fill="~navy~"/><path d="M-30-13H30V-4H-30" fill="#d4e4ff"/>'+dot(1,1,19,'~white~')+dot(1,1,14,'~blue~')+dot(1,1,10,'#173862')+dot(-3,-3,4,'white')+dot(22,-12,4,'#ff7688'),
 satchel:'<rect x="-33" y="-23" width="66" height="50" rx="12" fill="~brown~"/>'+path('M-34-21Q0-29 34-21V-5Q0 24-34-5Z','~gold~')+dot(0,4,7,'~cream~'),
 shell:path('M-13 23Q-50 1-27-12Q-28-25-10-21Q0-36 12-20Q30-25 28-11Q48 1 13 23Z','~pink~')+seam('M-25-9L-8 17M-9-20L-2 16M11-19L5 17M26-7L10 17','#fff5ee',3)+dot(0,19,8,'~white~'),
 heart:'<g transform="scale(1.7)">'+heart+'</g>',
 lemon:dot(0,0,29,'~gold~')+dot(0,0,21,'#fff9d8')+dot(0,0,18,'#ffcb3e')+seam('M-17 0H17M0-17V17M-12-12L12 12M12-12L-12 12','#fff8dc',2)+path('M0-23Q4-47 27-34Q18-14 0-23','~green~')
}
function costume(data){
 const p=safe(data),[,light,dark]=colors[p.color]
 const coat=coats[p.coat]||'',bag=bags[p.bag],hat=hats[p.hat]
 const strap=bag?seam('M61 167Q101 213 172 217','#724539',7)+seam('M61 166Q101 212 172 216','#ffd796',3):''
 const front=(details[p.shape]||'')+coat+strap
 return '<span class="pwPet pw-'+p.move+' pw-'+p.shape+'" aria-hidden="true" style="--pwLight:'+light+';--pwDark:'+dark+'">'+
  '<span class="pwPose">'+layer(shapes[p.shape],'pwBehind')+
  '<span class="pwSkin"><img src="'+photo+'" alt="" draggable="false">'+(p.color==='sea'?'':'<i></i>')+'</span>'+
  '<i class="pwLid pLeft"></i><i class="pwLid pRight"></i><i class="pvFace" aria-hidden="true"><i></i></i>'+
  layer(front,'pwClothes')+layer(hat,'pwHat')+layer(bag?'<g transform="translate(176 224) rotate(-10)">'+bag+'</g>':'','pwBag')+
  '</span>'+(p.move==='kiss'?'<i class="pwLove">♥</i>':p.move==='sleep'?'<i class="pwZ">Z</i>':'')+'</span>'
}
const html=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const button=(k,label,cls,body,more='')=>'<button type="button" class="'+cls+'" data-w="'+k+'" aria-label="'+label+'" '+more+'>'+body+'</button>'
const eq=(a,b)=>a.voice===b.voice&&a.name===b.name&&a.persona===b.persona&&a.style===b.style&&same(a,b)
const traits={
 // 第二项是「试听」读的那句（D-031，和 city/xiaoq-voice.cjs 的缓存句一致），按 D-029 的新本事说，不砍价
 yuan:['元气','卖完了？我马上换一样！','#ffedd1','蹦起来谈'],
 wen:['稳重','我们约十二点半，在南门见。','#ddecff','点头商量'],
 meng:['软萌','顺路的话，一起送好不好呀？','#ffe2ed','歪头撒娇'],
 qiao:['机灵','两单顺路，一起送省一分！','#e5dcff','眨眼出招']
}
const toneOf=p=>{
 if(p?.persona!=='self')return Object.hasOwn(traits,p?.persona)?p.persona:'yuan'
 const t=p.style||''
 return /精明|机灵|算账|算盘|聪明|砍价|狡黠|俏皮/.test(t)?'qiao':/[！!]|活泼|热情|元气|兴奋|话多|开朗|冲/.test(t)?'yuan':/可爱|软|萌|撒娇|～|~|嘿嘿|温柔|害羞/.test(t)?'meng':'wen'
}
const toneLabel=key=>traits[key]?.[0]||'元气'
function badge(key){
 const tone=Object.hasOwn(traits,key)?key:'yuan'
 return '<span class="ptBadge pt-'+tone+'">'+icon(tone)+toneLabel(tone)+'</span>'
}
function toneTiles(p){
 return '<div class="pwGrid grid-persona" role="group" aria-label="性格">'+['yuan','wen','meng','self'].map(k=>{
  const self=k==='self',key=self?'qiao':k,chosen=p.persona===k
  const label=self?'自己写':traits[k][0],desc=self?(p.style||'写一句性格'):traits[k][3]
  return button('tone:'+k,label,'pwCell ptCell pt-'+key,'<span class="ptEmblem">'+icon(self?'pen':k)+'</span><b>'+label+'</b><small>'+html(desc)+'</small>'+(chosen?'<i>'+icon('check')+'</i>':''),'style="--pwTile:'+traits[key][2]+'" aria-pressed="'+chosen+'"')
 }).join('')+'</div>'
}
let ui=null
function banner(p){
 return '<button type="button" class="pwBanner" data-p="go:palDress"><span class="pwMini">'+costume(p?.outfit||standard)+'</span><span><b>'+html(p?.name||'我的豚豚')+'</b><small>'+toneLabel(toneOf(p))+' · 取名和装扮</small></span><strong>去装扮 '+icon('right')+'</strong></button>'
}
function tiny(outfit,size=36){
 return '<span class="palFace pwTiny" style="--pwSize:'+size+'px">'+costume(outfit)+'</span>'
}
function decor(){
 return '<span class="pwCloud pwC1"></span><span class="pwCloud pwC2"></span><span class="pwWave"></span>'+
 '<span class="pwPod"><i></i></span>'+[[12,52,15],[24,32,8],[77,27,17],[83,60,8],[67,14,7],[20,68,8],[75,75,11],[32,12,10]].map(([x,y,d],j)=>'<i class="pwDeco '+(j%3?'pwGlint':'pwFloat')+'" style="left:'+x+'%;top:'+y+'%;width:'+d+'px;animation-delay:-'+j*.57+'s"></i>').join('')
}
function sample(tab,key,p){
 if(tab==='color')return '<i class="pwOrb" style="--a:'+colors[key][1]+';--b:'+colors[key][2]+'"></i>'
 if((tab==='coat'&&key==='plain')||key==='none')return icon('none')
 if(tab==='hat'||tab==='bag'||tab==='coat'){
  const img=tab==='hat'?hats[key]:tab==='bag'?bags[key]:coats[key]
  const [x,y,s]=tab==='hat'?({bow:[70,48,1.52],sprout:[128,10,1.84],flower:[193,48,1.8],cap:[140,40,1.03],beret:[125,33,1.1],star:[64,57,1.9],crown:[128,26,1.92]}[key]):tab==='bag'?[0,0,2.52]:[128,210,1.12]
  return '<span class="pwDetail">'+layer('<g transform="translate(128 144) scale('+s+') translate('+-x+' '+-y+')">'+img+'</g>','pwItem')+'</span>'
 }
 return costume(p)
}
function selector(){
 const {draft:p,tab}=ui,set=tab==='set'
 const nav=Object.entries(tabs).map(([k,label])=>button('tab:'+k,label,'pwTab',label,'aria-pressed="'+(k===tab)+'"')).join('')
 const bar='<div class="pwTabs" role="group" aria-label="装扮分类">'+nav+'</div>'
 if(tab==='persona')return bar+toneTiles(p)
 const items=set?sets.map(([label,look],i)=>[String(i),label,look]):Object.entries(choices[tab]).map(([key,label])=>[key,label,{...p,[tab]:key}])
 const cells=items.map(([key,label,look],i)=>{
  const chosen=set?same(look,p):p[tab]===key
  const shade=colors[look.color][3]
  const bg=tab==='set'||tab==='color'?shade:['#e4f2ff','#ffefdc','#ffe6f0','#e3f7ef','#ebe5ff','#fff3d3'][i%6]
  return button('pick:'+key,label,'pwCell','<span class="pwModel">'+sample(tab,key,look)+'</span><span>'+label+'</span>'+(chosen?'<i>'+icon('check')+'</i>':''),'style="--pwTile:'+bg+'" aria-pressed="'+chosen+'"')
 }).join('')
 return bar+'<div class="pwGrid grid-'+tab+'" role="group" aria-label="'+tabs[tab]+'">'+cells+'</div>'
}
function styleFor(p){
 const [,a,b,c]=colors[p.color]
 return '--pwAccent:'+a+';--pwDeep:'+b+';--pwSoft:'+c
}
function stage(){
 const {draft:p,tab}=ui,tone=toneOf(p),preview=tab==='persona'
 const wardrobe=sets.find(([,q])=>same(p,q))?.[0]||'自由搭配'
 return '<div class="pwStudio pt-'+tone+(preview?' ptTry':'')+'" style="'+styleFor(p)+'">'+decor()+
 (preview?'<div class="ptSpeech" aria-live="polite"><span class="pvBars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>'+html(traits[tone][1])+'</div>':
 '<div class="pwCaption">'+icon('shine')+wardrobe+'</div>'+button('reset','还原装扮','pwReset',icon('reset')+'还原'))+
 button('act',preview?'再演一次':'播放动作','pwStar',costume(p))+
 '<div class="ptIdentity">'+button('name','给豚豚取名','pwName','<b>'+html(p.name||'豚豚')+'</b>'+icon('pen'))+
 button('showTone',toneLabel(tone)+'性格','ptLabel',badge(tone))+'</div></div>'
}
function sheet(){
 const {past,future,draft,stored,busy}=ui
 const saved=stored&&eq(stored,draft)
 return '<header class="pwTop">'+button('back','返回','pwCircle',icon('back'))+
 '<h1>豚豚衣橱</h1><div>'+button('undo','撤销','pwCircle',icon('undo'),past.length?'':'disabled')+button('redo','重做','pwCircle',icon('redo'),future.length?'':'disabled')+'</div></header>'+
 '<div class="pwMain">'+stage()+'<section class="pwShelf">'+selector()+
 '<footer class="pwActions">'+button('random','换一套','pwRandom',icon('dice')+'换一套')+
 button('listen','试听','pwRandom ptPractice',icon('play')+'试听')+
 button('save','保存装扮','pwSave',icon('check')+(busy?'保存中':saved?'已保存':ui.callbacks.local?'本机保存':'保存装扮'),busy||saved?'disabled':'')+'</footer></section></div>'+
 '<dialog class="pwDialog"><div class="pwModal"></div></dialog><div class="pwInfo" role="status"></div>'
}
const find=()=>document.getElementById('pwRoom')
function page(profile,owner,callbacks){
 if(!ui||ui.owner!==owner||!find()){
  const draft={...safe(profile?.outfit),voice:profile?.voice||'auto',persona:profile?.persona||'yuan',style:profile?.style||'',name:profile?.name||'豚豚'}
  if(callbacks.initial)Object.assign(draft,callbacks.initial)
  ui={draft,base:draft,stored:profile?.outfit?draft:null,owner,callbacks,past:[],future:[],tab:callbacks.firstTab||'set',busy:false}
 }
 return '<section id="pwRoom" class="pwRoom">'+sheet()+'</section>'
}
function draw(){
 const area=find()
 if(!area)return
 const active=document.activeElement,focus=active?.matches('[data-w]')&&active.matches(':focus-visible')?active.dataset.w:null
 const before=area.querySelector('.pwStudio')
 const stamp=JSON.stringify([ui.draft,ui.tab==='persona'?ui.tab:''])
 const keep=before?.dataset.pose===stamp
 area.innerHTML=sheet()
 const next=area.querySelector('.pwStudio')
 if(keep)next.replaceWith(before)
 else next.dataset.pose=stamp
 if(focus)area.querySelector('[data-w="'+focus+'"]')?.focus({preventScroll:true})
}
function notify(text){
 const el=find()?.querySelector('.pwInfo')
 if(!el)return
 el.textContent=text
 setTimeout(()=>{if(el.isConnected&&el.textContent===text)el.textContent=''},2600)
}
function set(next){
 if(eq(next,ui.draft))return
 ui.past.push(ui.draft);if(ui.past.length>64)ui.past.shift()
 ui.future=[];ui.draft=next;draw()
}
function modal(rename){
 const pop=find().querySelector('dialog')
 pop.querySelector('.pwModal').innerHTML='<h2>'+(rename?'给豚豚取名':'放弃这次修改？')+'</h2>'+
 (rename?'<label>豚豚名字 <small>同桌可见</small><input type="text" autocomplete="off" maxlength="8" value="'+html(ui.draft.name)+'" placeholder="最多 8 个字" /></label><small role="alert"></small>':'')+
 '<div>'+button('cancel','取消','pwRandom','取消')+button(rename?'apply':'leave',rename?'确定':'放弃','pwSave',rename?'确定':'放弃')+'</div>'
 pop.showModal()
 if(rename)pop.querySelector('input').select()
}
function styleModal(){
 const pop=find().querySelector('dialog')
 pop.querySelector('.pwModal').innerHTML='<h2>自己写性格</h2><label>说话风格 <small>最多 40 字</small>'+
  '<textarea id="palStyle" rows="3" maxlength="40" placeholder="例：像老朋友，爱开玩笑，砍价很精明">'+html(ui.draft.style)+'</textarea></label><small role="alert"></small><div>'+
  button('cancel','取消','pwRandom','取消')+button('applyStyle','试试看','pwSave','试试看')+'</div>'
 pop.showModal();pop.querySelector('textarea').focus()
}
function confirmName(){
 const pop=find().querySelector('dialog'),name=pop.querySelector('input').value.trim()
 if(!/^[\p{L}\p{N}· ]{1,8}$/u.test(name)||/\d{5}/.test(name)){
  pop.querySelector('[role=alert]').textContent='用一到八个字，不填联系方式';return
 }
 pop.close();set({...ui.draft,name})
}
function mix(){
 const draft={...ui.draft}
 for(const k of fields){
  const pool=Object.keys(choices[k]).filter(x=>x!==draft[k])
  draft[k]=pool[Math.floor(Math.random()*pool.length)]
 }
 set(draft)
}
async function handle(cmd){
 if(!ui||ui.busy)return
 const [action,v]=cmd.split(':'),{tab,draft,past,future,callbacks}=ui
 switch(action){
 // 试听：用小Q童声读当前性格的那句（D-031）。读不了只显示文字。
 case 'listen':
  if(tab!=='persona'){ui.tab='persona';draw()}
  PalCast.sample(traits[toneOf(draft)][1]).then(ok=>{if(!ok&&ui&&find())notify('现在听不了，先看文字')})
  break
 case 'back':if(eq(draft,ui.base))callbacks.back();else modal(false);break
 case 'leave':find().querySelector('dialog').close();callbacks.back();break
 case 'cancel':find().querySelector('dialog').close();break
 case 'tab':if(Object.hasOwn(tabs,v)){PalCast.stop();ui.tab=v;draw()}break
 case 'name':modal(true);break
 case 'showTone':ui.tab='persona';draw();break
 case 'tone':
  if(v==='self')styleModal()
  else if(draft.persona===v)handle('act')
  else set({...draft,persona:v})
  break
 case 'applyStyle':{
  const pop=find().querySelector('dialog'),style=pop.querySelector('textarea').value.trim()
  if(!style||/\d{5}|@/.test(style)){pop.querySelector('[role=alert]').textContent='写一句性格，不填联系方式';return}
  pop.close();set({...draft,persona:'self',style});break
 }
 case 'apply':confirmName();break
 case 'reset':set({...draft,...standard});break
 case 'random':mix();break
 case 'pick':{
  const next=tab==='set'?{...draft,...sets[+v][1]}:{...draft,[tab]:v}
  if(eq(next,draft))handle('act');else set(next)
  break
 }
 case 'undo':if(past.length){future.push(draft);ui.draft=past.pop();draw()}break
 case 'redo':if(future.length){past.push(draft);ui.draft=future.pop();draw()}break
 case 'act':{
  const actor=find().querySelector('.pwStar')
  actor.innerHTML=costume(draft)
  const pose=actor.querySelector('.pwPose')
  pose.classList.add('pwEncore')
  break
 }
 case 'save':{
  if(draft.persona==='self'&&!draft.style.trim()){styleModal();return}
  const session=ui
  ui.busy=true;draw()
  try{
   await callbacks.save(draft.name,safe(draft),draft.persona,draft.style,draft.voice)
   if(session!==ui||!find())return
   ui.stored=draft;ui.base=draft;ui.busy=false;draw()
   notify(callbacks.local?'已保存在本机':'装扮已保存')
  }catch(e){
   if(session!==ui||!find())return
   ui.busy=false;draw();notify(e.message||'保存失败，请重试')
  }
 }
 }
}
document.addEventListener('click',e=>{
 const target=e.target.closest('#pwRoom button[data-w]')
 if(target&&!target.disabled)handle(target.dataset.w)
})
document.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&!e.isComposing&&e.target.matches('#pwRoom dialog input')){e.preventDefault();confirmName()}
})
return {page,costume,banner,tiny,badge,toneOf,toneLabel,reset:()=>{ui=null}}
})()
