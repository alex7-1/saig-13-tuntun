'use strict'
// 只用当前账号可看的任务和消息。圆桌不造报价，操作仍由 Pal 逐项确认。
const PalScene=(()=>{
const mascot='/wuhan/img/avatar-256.png'
const svg=(v,x,cls='')=>`<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="${cls}" viewBox="${v}" fill="none">${x}</svg>`;
const copies=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
function rand(seed){return ()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296)}
function grad(k,cols,horiz=false){return `<linearGradient id="${k}" x2="${+horiz}" y2="${+!horiz}">${cols.map((v,i)=>`<stop offset="${i/(cols.length-1)}" stop-color="${v}"/>`).join('')}</linearGradient>`}
function tower(x,y,scale,night=false){
 const roof=night?'#ffd27c':'#244968',wood=night?'#ec7745':'#b5572b';
 return `<g transform="translate(${x} ${y}) scale(${scale})"><path d="M0-105V-81" stroke="${roof}" stroke-width="2"/><circle cy="-101" r="2" fill="#ffe075"/>
 <path fill="${wood}" d="M-23 0v-16h46V0"/><rect x="-32" y="-3" width="64" height="4" fill="#ffe4ae"/>
 ${copies(5,i=>`<g transform="translate(0 ${-81+16*i}) scale(${.76+.10*i} 1)">
 <path d="M-18 0H18V14H-18Z" fill="${wood}"/><path d="M-16 5H16V13H-16Z" fill="${night?'#ffe9a7':'#613627'}"/>
 ${copies(7,k=>`<rect x="${-17+5.25*k}" y="4" width="2.3" height="10" fill="${night?'#bd5426':'#ffb457'}"/>`)}
 <path d="M-29-3Q-23 4-9-5L0-14 9-5Q23 4 29-3L23 4H-23Z" fill="${roof}"/>
 <path d="M-29-4Q-25 1-17-1L0-12 17-1Q25 1 29-4L25 1Q18 4 0-1Q-18 4-25 1Z" fill="${night?'#ff963c':'#eca443'}"/>
 <path d="M-25 3H25M-22 13H22" stroke="#ffdf91" stroke-width="1.7"/><path d="M-22 14H22" stroke="#a74926" stroke-width="1.8"/></g>`)}
 <path d="M-27 0h54M-21 4h42" stroke="#e6c291" stroke-width="3"/></g>`
}
function bridge(x,y,scale,n){
 const iron=n?'#202f66':'#356685', edge=n?'#ffce87':'#ffefcc';
 return `<g transform="translate(${x} ${y}) scale(${scale})">
 ${copies(5,i=>`<g transform="translate(${20+i*78} 1)"><path fill="${iron}" d="M-10 0H10L8 6H5V34H-6V6H-8Z"/><path fill="${n?'#756188':'#a1c4cf'}" d="M-8 3H3L0 6V30H-6V6Z"/><rect x="-9" y="29" width="17" height="5" rx="1" fill="${iron}"/></g>`)}
 <path d="M0-12H400V0H0Z" fill="${iron}" opacity=".28"/>
 <path d="M0-12H400M0 0H400" stroke="${iron}" stroke-width="3.3"/>
 <path d="${copies(26,i=>`M${i*15}-12l15 12m-15 0 15-12v12`)}" stroke="${iron}" stroke-width="1.5"/>
 <path d="M0-14H400" stroke="${edge}" stroke-width="2"/>
 <g stroke="${iron}" stroke-width="1">${copies(14,i=>`<path d="M${i*28}-14v-7h4"/><circle cx="${i*28+4}" cy="-21" r="1.6" fill="${edge}" stroke="none"/>`)}</g>
 ${n?'<path d="M0-1H400M0-11H400" stroke="#ffb663" stroke-dasharray="2 3" stroke-width="1.5"/>':''}
 </g>`;
}
const cloud=(x,y,s,c)=>`<path transform="translate(${x} ${y}) scale(${s})" fill="${c}" d="M-38 17Q-28 15-17 15Q-10 6-1 9C10-7 28-5 36 7Q48 5 53 12Q60 11 67 15L103 18Q38 21-38 17Z"/>`;
function skyline(y,n,seed=72){
 const r=rand(seed);
 return copies(45,i=>{
  let w=5+~~(r()*12),h=10+~~(r()*33),x=i*9-6;
  if(i===20||i===41)h+=25;
  return `<g transform="translate(${x} ${y-h})"><path fill="${n?['#303d85','#354a98','#4e57a6'][i%3]:['#7cbbd6','#b0d6df','#8ebbd5'][i%3]}" d="M0 0H${w}V${h}H0Z"/><rect width="${w*.36}" height="${h}" fill="${n?'#0c2473':'#f9ffff'}" opacity=".21"/>${n?copies(Math.floor(h/5),j=>`<path d="M2 ${j*5+2}h${w-4}" stroke="${r()>.5?'#ffcb8e':'#8ad6fa'}" opacity="${r().toFixed(2)}" stroke-width="1.4" stroke-dasharray="1.5 1.7"/>`):''}</g>`;
 });
}
const actors=[
 {color:'#1764e6',light:'#e5efff',hat:'crown',x:200,y:274},
 {color:'#b64a0e',light:'#fff0df',hat:'cap',x:65,y:166},
 {color:'#037861',light:'#d9f9ee',hat:'leaf',x:200,y:69},
 {color:'#c83e70',light:'#ffebf5',hat:'bow',x:335,y:166}
]
const gear={
 crown:'<path d="M4 13L19 24 31 5 44 24 60 12 54 43Q33 49 9 43Z" fill="#db7716"/><path d="M4 12L19 21 31 5 44 21 60 12 54 37Q33 43 9 37Z" fill="#ffcc25"/><path d="M7 16L26 26 31 8 38 26 57 16 53 33Q31 38 10 33Z" fill="#ffe573"/><path d="M11 39Q32 43 53 39" stroke="#fff1a7" stroke-width="4" stroke-linecap="round"/><g fill="#ffcc2d" stroke="#fff2a5" stroke-width="1.6"><circle cx="5" cy="12" r="4"/><circle cx="31" cy="5" r="4"/><circle cx="59" cy="12" r="4"/></g><path fill="#ff7352" d="M31 19L37 26 31 33 25 26Z"/>',
 cap:'<path d="M6 38Q7 7 32 6Q55 5 56 34Z" fill="#ed5d18"/><path d="M15 30Q17 5 35 6Q55 9 54 30Z" fill="#ff9529"/><path d="M12 19Q20 4 33 5C43 5 51 18 51 24Q34 17 12 23Z" fill="#ffb238"/><path d="M36 8Q28 9 26 25" stroke="#ffce6b" stroke-width="1.6"/><circle cx="31" cy="5" r="4" fill="#f35b1b"/><path d="M5 33Q34 19 63 34Q64 41 54 41Q31 34 8 38Z" fill="#bc4c12"/><path d="M5 31Q35 18 63 33Q63 38 55 38Q29 31 5 36Z" fill="#ff8923"/><path d="M42 13L44 17L49 18L45 21L46 25L42 23L38 25L39 21L36 18L40 17Z" fill="#fffadb"/>',
 leaf:'<path d="M33 46Q27 29 44 15" stroke="#1b9b57" stroke-width="6" stroke-linecap="round"/><path d="M33 34Q30 8 1 11Q4 38 33 34" fill="#4ab841"/><path d="M33 34Q19 22 2 11Q27 8 33 34" fill="#aced5b"/><path d="M33 28Q33 1 62 1Q60 28 33 28" fill="#45b62a"/><path d="M33 28Q33-1 62 1Q45 11 33 28" fill="#c1f75d"/>',
 bow:'<path d="M30 19C14 2 5 3 3 15L2 34Q4 49 30 32M34 19Q59-7 61 19L62 36Q59 49 34 32" fill="#dc3261"/><path d="M31 17Q7-6 4 15L3 31Q8 40 31 29M33 18C54 0 59 5 60 17L61 33Q57 40 33 30Z" fill="#ff6696"/><path d="M9 18Q9 8 19 15M45 15Q55 7 55 18" stroke="#ffb4c6" stroke-width="4" stroke-linecap="round"/><path stroke="#df3164" stroke-width="4" d="M14 23l12 2m12 0 12-2"/><rect x="23" y="15" width="18" height="21" rx="8" fill="#f12c67"/><circle cx="32" cy="23" r="8" fill="#ff97ba"/><circle cx="30" cy="21" r="3" fill="#ffd7dc"/>'
};
function doll(i){
 const a=actors[i];
 return `<span class="doll d${i}"><img draggable="false" alt="" src="${mascot}"><i class="coloring"></i><i class="eyelid l"></i><i class="eyelid r"></i><i class="pvFace" aria-hidden="true"><i></i></i>${svg('0 0 64 48',gear[a.hat],'hat')}</span>`;
}
const cssFor=i=>`--tone:${actors[i].color};--tint:${actors[i].light}`;
const star=(x,y,n)=>`<g transform="translate(${x} ${y}) scale(${n})"><path d="M0-8Q.5-.5 6 0Q.5.5 0 8Q-.5.5-6 0Q-.5-.5 0-8" fill="#fff" class="glint"/></g>`;
function scene(n){
 const r=rand(45),light=n?'#e7e5ff':'#fffef2';
 const sky=grad('rtair',n?['#172f6c','#4359a9','#a995de','#ffb79b']:['#8cd4ff','#bbecff','#e0f6ff','#ffe8b3']);
 const river=grad('rtriver',n?['#3d549c','#294687','#1d3262','#14254a']:['#5dc0e7','#84d7f3','#b6e9ff','#ddf3ff']);
 const details=`<defs>${sky}${river}<radialGradient id="rtsunlight"><stop stop-color="#fff5c3"/><stop offset="1" stop-color="#fff6c1" stop-opacity="0"/></radialGradient></defs>
 <rect width="400" height="350" fill="url(#rtriver)"/>
 <rect width="400" height="132" fill="url(#rtair)"/>
 ${n?copies(58,i=>`<circle cx="${~~(r()*400)}" cy="${~~(r()*87)}" r="${i%4?'.58':'1.1'}" fill="#fffde1" class="glint" style="animation-delay:-${(r()*3).toFixed(2)}s"/>`):''}
 <circle cx="305" cy="64" r="49" fill="url(#rtsunlight)" opacity="${n?.4:.9}"/><circle cx="305" cy="64" r="${n?13:21}" fill="${n?'#fffee9':'#fff7c0'}"/>
 <g class="clouds" opacity="${n?.3:.78}">${cloud(11,25,.75,light)+cloud(115,45,.4,light)+cloud(273,24,.49,light)+cloud(310,63,.54,light)+cloud(66,66,.57,light)}</g>
 <path d="M0 91Q45 70 97 91T199 86Q236 56 286 94Q355 80 400 74V133H0Z" fill="${n?'#6a70b2':'#9ed0e2'}"/>
 <g opacity=".8">${skyline(129,n,87)}</g>
 <path d="M0 119Q70 98 99 118Q148 100 176 129H0ZM231 129Q271 70 318 99T400 88V133Z" fill="${n?'#3a417d':'#62aebf'}"/>
 <path d="M0 129H400V132H0Z" fill="${n?'#5572aa':'#9adef0'}"/>
 ${copies(86,i=>`<path stroke="${n?'#accdff':'#fff'}" stroke-linecap="round" opacity="${(.14+r()*.48).toFixed(2)}" stroke-width="${r()+.4}" d="M${~~(r()*395)} ${133+~~(r()*205)}h${~~(r()*27)+2}"/>`)}
 <g stroke="${n?'#fadcce':'#5088b2'}" stroke-linecap="round" stroke-width="1.55"><path d="M80 53q6-1 9 3 2-5 8-5M101 42q4-1 6 3 2-4 6-4M116 58q3-1 5 2 2-4 5-4"/></g>
 ${tower(361,111,.65,n)}
 <path fill="${n?'#30487a':'#409f94'}" d="M289 128q13-20 23-12 8-16 20-8 12-8 22 3 18-11 27-1 9-19 19-16v36Z"/>
 <path fill="${n?'#263567':'#318190'}" d="M266 131Q320 112 363 119Q380 111 400 107V132Z"/>
 ${bridge(-9,113,.69,n)}
 <path d="M0 132h124M279 132h121" stroke="${n?'#92bcff':'#f6fcff'}" stroke-width="1.3"/>
 ${[[35,254,.78],[95,276,.9],[312,65,.4],[350,282,.9],[302,254,.55],[14,55,.7],[143,44,.68],[271,43,.5],[120,299,.4],[380,244,.5],[246,312,.55]].map(a=>star(...a)).join('')}`;
 const skyScene=svg('0 0 400 344',details,'scenery');
 const water=svg('0 0 400 344',`<g class="water"><ellipse cx="200" cy="219" rx="169" ry="78" fill="none" stroke="#fff" stroke-width="1.7" opacity=".52"/><ellipse cx="200" cy="216" rx="185" ry="94" fill="none" stroke="#fff" opacity=".42"/></g>`);
 return '<div id="rtLand">'+skyScene+'</div><div id="rtPond">'+water+'</div>'
}
function connect(s,t,price){
 const turns={
  1:[110,175,143,181,165,233],
  2:t==='all'?[162,95,126,112,159,144]:[161,95,111,163,165,233],
  3:[290,175,257,181,235,233]
 };
 const tags=t==='all'?[1,2,3]:[s||t];
 let html='';
 for(const j of tags){
  let [x,y,c,d,a,b]=turns[j],flipped=!s;
  const path=flipped?`M${a} ${b}Q${c} ${d} ${x} ${y}`:`M${x} ${y}Q${c} ${d} ${a} ${b}`;
  const color=actors[s].color;
  const destX=flipped?x:a,destY=flipped?y:b;
  const deg=Math.atan2(destY-d,destX-c)*180/Math.PI;
  html+=`<path d="${path}" stroke="#fff" opacity=".82" stroke-width="5.8" stroke-linecap="round"/><path d="${path}" stroke="${color}" stroke-width="2.45" stroke-linecap="round" class="flow" stroke-dasharray="4.3 5.2"/><path transform="translate(${destX} ${destY}) rotate(${deg})" d="M1 0-5 5" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  html+=`<line class="on" x1="-5" y1="-5" x2="1" y2="0" transform="translate(${destX} ${destY}) rotate(${deg})" stroke="${color}" />`;
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
   html+=`<g class="packet"><animateMotion path="${path}" dur="1.55s" repeatCount="indefinite" keyPoints="0;1;1" keyTimes="0;.77;1" calcMode="linear"/>
   <circle r="10.6" fill="${price?'#f7a530':'#fff'}" stroke="#fff" stroke-width="1.5"/><circle r="8.5" fill="${price?'#ffda67':color}"/>
   <text y=".6" text-anchor="middle" dominant-baseline="central" fill="${price?'#733008':'#fff'}" font-size="${String(price).length>3?6.6:10.4}" font-family="Arial" font-weight="800">${price||'···'}</text></g>`;
  }
 }
 return svg('0 0 400 344',html);
}
// 以这笔任务的消息序号为准。回放只移动本地游标，不重发请求。
const backdrop=new Map()
const peer=m=>m.from.me?m.to.agent:m.from.agent
// 一句话对几位说的（D-041）：对每一位都算数
const withPeer=(m,a)=>peer(m)===a||!!(m.from.me&&m.to.group&&m.body?.to?.includes(a))
const exchange=m=>m.from.kind==='pal'&&m.to.kind==='pal'&&m.from.me!==m.to.me
const cash=v=>Shell.num(v)
const bt=(act,text,style='')=>'<button type="button" class="rtBtn '+style+'" data-p="rt:'+esc(act)+'">'+text+'</button>'
const who=(x)=>x.me?'我家':x.name+'家'
const verbs=m=>{
 if(m.body?.beat)return {surprise:'有点贵',reply:'再商量',ponder:'想一想',encourage:'再劝劝'}[m.body.beat]
 const b=m.body||{}
 switch(m.type){
 case 'task.offer':return '邀请'
 case 'task.counter':return b.time?'晚一点':'加分'
 case 'task.counter-ack':return '先问你'
 case 'task.meet':return b.kind==='place'?'约地点':'约时间'
 case 'task.swap':return '换一样'
 case 'task.haggle':return b.deal?'答应':'商量'
 case 'task.screen':return '考虑中'
 case 'task.chat':return b.ok?'能接':'商量中'
 case 'task.bundle':case 'task.bundle-ack':return '合单'
 case 'task.decline':return '婉拒'
 case 'task.accept':return '愿意接'
 case 'task.confirm':return '已派单'
 case 'task.cancel':return '已结束'
 default:return b.rebid?'再问问':'商量中'
 }
}
// 气泡归纳这一句的结构化条件，下面同时放完整原话。合单总价和每笔报价分开。
function compact(m,tone){
 const aside={surprise:['最低也要','10 分呀？'],reply:['8 分有点少','再加点？'],ponder:['9 分呀…','让我想想'],encourage:['就差','1 分啦！']}[m.body?.beat]
 if(aside)return aside
 const b=m.body||{},n=b.points==null?'':cash(b.points)+' 分'
 const say=(yuan,wen,meng,qiao)=>({yuan,wen,meng,qiao})[tone]||wen
 if(m.type==='task.decline')return [say('抱歉！','抱歉','抱歉呀～','这趟不巧'),'这次没空']
 if(b.rebid&&!n)return [say('收到！','稍等','等等我～','我再算算'),'再问主人']
 if(m.type==='task.screen')return [say('我来查！','核对一下','我看看呀','让我算算'),'顺不顺路']
 if(b.time)return [b.time.new+' 前',m.from.me?'问问主人':say('能等吗！','方便吗？','好不好～','行得通吗')]
 if(m.type==='task.meet')return b.kind==='place'?[b.at+' 见',String(b.place||'').slice(0,6)]:[b.pick+' 取',b.at+' 到']
 if(m.type==='task.swap')return b.kind==='done'?['换成',String(b.next||'').slice(0,6)]:b.kind==='need'?[String(b.item||'').slice(0,5),'没有了']:[say('我想想！','我来想办法','等等我～','换个法子'),'问问主人']
 if(m.type==='task.counter-ack')return [say('我问问！','我先问主人','问问主人～','先问主人'),'点头才算']
 if(m.type==='task.counter'&&b.why)return [String(b.why).slice(0,6),n+say('！',' 可以吗',' 呀～',' 呢？')]
 if(m.type==='task.bundle')return ['两单一起',b.off?'省 '+cash(b.off)+' 分':n]
 if(m.type==='task.bundle-ack')return ['一起带？','问问主人']
 if(m.type==='task.confirm')return ['就这么定',say('谢谢啦！','谢谢','谢谢呀～','合作愉快')]
 if(m.type==='task.chat'&&b.ok)return [say('能接！','可以接','可以呀～','能接'),'问问主人']
 if(m.type==='task.choose')return [say('就选你！','选定你了','选你啦～','就你了'),n]
 if(m.type==='task.cancel')return ['这单结束','谢谢啦！']
 if(m.type==='task.accept')return [n,say('我来接！','可以接','我来啦～','这单我接')]
 if(m.type==='task.offer')return [n,say('走一趟！','顺路吗？','帮帮忙嘛','顺路带吗')]
 if(b.rebid)return [say('合着送！','合单省一分','一起带嘛','合单算算'),n+' 呢？']
 if(b.deal)return [n,say('说定啦！','说定了','好哒～','一言为定')]
 if(n){
  const cue=m.from.me?say('就这个数！','这个积分','拜托啦～','按这个数'):say('看我的！','我的报价','商量下嘛','算上路程')
  return [cue,n+say('！',' 可以吗',' 呀～',' 呢？')]
 }
 const words=Array.from(m.text.trim())
 return [words.slice(0,5).join(''),words.slice(5,10).join('')+(words.length>10?'…':'')]
}
function bubble(i,m,prev,left,tone){
 const lines=m?compact(m,tone):[i?'正在想…':'豚豚在想…']
 const text=lines.map(t=>esc(t).replace(/(\d{1,2}:\d\d|\d+(?:\.\d+)? 分)/g,'<b>$1</b>')).join('<br>')
 return '<div class="rtBubble palPuff b'+i+(prev?' earlier':'')+(!i&&left?' fromLeft':'')+'" style="'+cssFor(i)+'">'+text+'</div>'
}
function quote(m,k,active,speaker){
 const b=m?.body||{},time=b.time?.new||(active&&m.type==='task.meet'?b.at:undefined)
 const label=active?verbs(m):k.thinking?'正在想':k.state==='asking'?'邀请':({booked:'已派单',closed:'已撤回',none:'未匹配',hall:'已发大厅'})[k.state]
 if(active&&m.type==='task.decline')return '<div class="rtQuote pop"><span>婉拒</span><strong>没空</strong></div>'
 const n=active&&(b.points??b.anchor)!=null?(b.points??b.anchor):k.n
 const amount=time||cash(n),before=active&&b.price?.old!==n?b.price?.old:null
 const old=before!=null&&amount.length+cash(before).length<=5?'<s>'+cash(before)+'</s>':''
 return '<div class="rtQuote pop'+(amount.length>3?' wide':'')+'" style="'+cssFor(speaker)+'"><span>'+esc(label)+'</span><div>'+old+'<strong>'+esc(amount)+'</strong>'+(time?'':' 分')+'</div></div>'
}
function seat(c,i,k,msgs,m,listener,speaker,thinking,complete,look,display){
 const a=actors[i],mine=i===0,name=display(look?.name,mine,c?.name)
 const hist=mine?[]:msgs.filter(x=>withPeer(x,c.agent)),last=hist.at(-1)
 const offer=hist.filter(x=>x.body?.points!=null&&x.type!=='task.bundle').at(-1)?.body
 const gone=!mine&&(complete?['no','void','expired'].includes(c.answer):['task.decline','task.cancel'].includes(last?.type))
 const accepted=!mine&&complete&&c.answer==='yes'&&['asking','booked'].includes(k.state)
 const negotiating=hist.some(x=>x.type==='task.bundle')?'合单':hist.some(x=>x.body?.deal)?'答应':hist.some(x=>x.type==='task.counter'&&x.body?.ask?.includes('fee'))?'要加分':hist.some(x=>x.type==='task.meet')?'约好时间':'考虑中'
 const state=mine?'':complete?({yes:k.state==='booked'?'已接单':'愿意接',no:'婉拒',void:'结束',expired:'已过期',think:'考虑中',wait:c.rebid?'等确认':negotiating})[c.answer]:last?verbs(last):'考虑中'
 const price=complete&&c?.terms?c.terms.n:offer?.points
 const info=gone||price==null?state:cash(price)+' 分 · '+state
 const style=cssFor(i)+';--x:'+a.x/4+'%;--y:'+a.y/3.44+'%'
 const listening=listener===i
 const ownTurn=i===speaker
 const key=ownTurn?m?.from.tone:msgs.findLast(x=>mine?x.from.me:x.from.agent===c.agent)?.from.tone
 const tone=key||(mine?PalWear.toneOf(look):look?.tone)||'yuan'
 const agreed=(ownTurn||listening)&&(m?.body?.deal||m?.type==='task.accept')
 const phase=PalCast.mood(m)
 const face=ownTurn?phase:listening?({hello:'ponder',bid:'surprise',surprise:'reply',reply:'ponder',plead:'ponder',ponder:'plead',encourage:'reply',happy:'happy',sorry:'sorry'})[phase]:'idle'
 const cue=({surprise:'?!',ponder:'…',plead:'♡',happy:'♥',encourage:'✦',sorry:'…'})[face]||({yuan:'!',wen:'…',meng:'♥',qiao:'✦'})[tone]
 const cls=['palSeat seat p'+i,'pt-'+tone,agreed?'ptAgreed':'',mine?'me':'',i===speaker?'speaker':'',listening?'listener receiving':'',gone?'gone':'',accepted?'accepted':'',i===3||mine&&listener===1?'turn':''].join(' ')
 const react=ownTurn||listening?'<span>'+cue+'</span>':''
 return '<button type="button" class="'+cls+'" data-p="rt:detail@'+k.id+'@'+(mine?'me':esc(c.agent))+'" data-face="'+face+'" data-tone="'+tone+'" data-seat="'+(mine?'me':esc(c.agent))+'" style="'+style+'" aria-label="'+esc(name+' '+PalWear.toneLabel(tone)+' '+info)+'">'+
 '<span class="halo"></span><span class="mover palFace"><span class="body">'+(look?.outfit?PalWear.costume(look.outfit):doll(i))+'</span></span>'+
 '<span class="rtName"><b><span>'+esc(name)+'</span><tt-companion hidden compact data-seat="'+(mine?'self':esc(c.agent))+'"></tt-companion>'+PalWear.badge(tone)+'</b><small class="palBadge">'+esc(thinking?'正在想':info)+'</small></span><i class="voice"><i></i><i></i><i></i></i><i class="reaction" aria-hidden="true">'+react+'</i></button>'
}
function briefSeat(c,k,i,look){
 const n=c.terms?.n
 const action=({yes:'愿意接',no:'婉拒',expired:'已过期',void:'结束',wait:'等回复',think:'考虑中'})[c.answer]
 return '<button type="button" class="palSeat rtPeer" data-p="rt:detail@'+k.id+'@'+esc(c.agent)+'"><span class="palFace">'+(look?.outfit?PalWear.costume(look.outfit):doll(i))+'</span><b>'+esc(c.name)+'<tt-companion hidden compact data-seat="'+esc(c.agent)+'"></tt-companion></b><small class="palBadge">'+(n?cash(n)+' 分 ':'')+esc(action)+'</small></button>'
}
function render(list,S,shownOf){
 const k=list.find(k=>k.id===S.focusTask)||list.find(x=>x.state==='asking')||list[0]
 if(!k)return ''
 const visible=shownOf(k).filter(exchange)
 const replay=S.replay?.id===k.id?S.replay:null
 // 声音按句排队。聊天已出现的最新报价和同伴状态照常更新，回放只显示当时的进度。
 const following=!replay&&S.listen?.id===k.id&&PalCast.active()
 const msgs=replay?visible.slice(0,replay.index+1):following?shownOf(k).slice(0,S.listen.at).filter(exchange):visible
 const behind=msgs.length<visible.length&&!replay
 const status=behind?visible:msgs
 const complete=!replay&&shownOf(k).length>=k.talk.length
 const m=msgs.at(-1),other=m&&peer(m)
 const partner=k.cands.find(c=>c.agent===other)
 const expired=!replay&&partner?.answer==='expired'
 const round=partner?.round||k.round
 const row=k.cands.filter(c=>c.round===round)
 const company=[0,1,3,2]
 const seatId=c=>company[row.indexOf(c)+1]
 const peerId=seatId(row.find(c=>c.agent===other))
 const active=!!m&&!!peerId&&!expired&&(!!replay||!complete||k.state==='asking'&&!k.thinking)
 const s=active?(m.from.me?0:peerId):-1,t=active?(m.from.me?peerId:0):-1
 const prev=active?msgs.slice(0,-1).reverse().find(x=>withPeer(x,other)&&x.from.me!==m.from.me):null
 const pending=k.thinking&&(complete||!m)
 const names=[S.data?.prefs?.name,...row.map(c=>S.data?.looks?.[c.agent]?.name)].filter(Boolean)
 const display=(name,mine,owner)=>{
  if(!name)return mine?'我家豚豚':owner+'家'
  if(names.indexOf(name)===names.lastIndexOf(name))return name
  return (mine?'我':owner)+'·'+name
 }
 const positions=row.map(c=>seat(c,seatId(c),k,status,m,t,s,pending,complete,S.data?.looks?.[c.agent],display)).join('')+seat(null,0,k,status,m,t,s,pending,complete,S.data?.prefs,display)
 const toneFor=x=>x?.from.tone||(x?.from.me?PalWear.toneOf(S.data?.prefs):S.data?.looks?.[x?.from.agent]?.tone)||'yuan'
 const balloons=active?bubble(s,m,false,peerId===1,toneFor(m))+bubble(t,prev||null,true,peerId===1,toneFor(prev)):pending?bubble(0,null,false,false):''
 const flights=active?connect(s,t,m.body?.points==null?'':cash(m.body.points)):''
 const night=!!S.night
 if(!backdrop.has(night))backdrop.set(night,scene(night))
 const tabs=list.length>1?'<div class="rtTabs">'+list.map((x,j)=>bt('task@'+x.id,'第 '+(j+1)+' 单',k.id===x.id?'rtOn':'')).join('')+'</div>':''
 const title='<div class="rtHead"><div><b>'+esc(k.item)+'</b><small>'+esc(k.from)+' → '+esc(k.to)+' · '+esc(k.time)+' 前</small></div>'+PalCast.control()+bt('night',night?'日景':'夜景')+'</div>'
 // 最后一句可能是第三位婉拒。保留最近谈过的报价，并明确标出属于谁。
 const priced=status.filter(x=>x.body?.points!=null&&x.type!=='task.bundle')
 const lastPrice=priced.slice().reverse().find(x=>x.body.price&&x.body.price.old!==x.body.price.new)
 const owner=complete&&lastPrice?peer(lastPrice):other
 const person=k.cands.find(c=>c.agent===owner)
 const history=priced.filter(x=>withPeer(x,owner))
 const moves=history.filter((x,j)=>!j||x.body.points!==history[j-1].body.points).slice(-5)
 const trace=moves.length>1?((behind||owner!==other)&&person?'<small class="rtTraceName">'+esc(person.name)+' · 积分变化</small>':'')+'<div class="rtTrace" aria-label="本轮报价">'+moves.map((x,j)=>'<span class="palChip" style="'+cssFor(x.from.me?0:seatId(person)||1)+'"><small>'+esc(x.from.me?(x.type==='task.offer'?'我出':'我改'):verbs(x))+'</small>'+(j===moves.length-1?'<b>':'<s>')+cash(x.body.points)+' 分'+(j===moves.length-1?'</b>':'</s>')+'</span>').join('<i>›</i>')+'</div>':''
 // 其余轮次和并行的订单保留各自的同学卡，点开只看本单。
 const occupied=new Set(row.map(c=>c.agent))
 const rest=[]
 for(const task of list)for(const c of task.cands){
  if(occupied.has(c.agent))continue
  occupied.add(c.agent);rest.push({task,c})
 }
 const others=rest.length?'<div class="rtOthers">'+rest.map(({task,c},j)=>briefSeat(c,task,1+j%3,S.data?.looks?.[c.agent])).join('')+'</div>':''
 const ticker=msgs.slice(-6).map(x=>'<span>'+esc(who(x.from))+' · '+esc(x.text)+'</span>').join('')
 const petName=x=>x.group?x.name:display((x.me?S.data?.prefs:S.data?.looks?.[x.agent])?.name,x.me,x.name)
 const gesture=active&&['task.meet','task.counter','task.offer','task.bundle','task.swap'].includes(m.type)&&!m.body?.deal?({yuan:'蹦起',wen:'点头',meng:'歪头',qiao:'眨眼'})[toneFor(m)]:''
 const line=active?(replay?'回放 · ':'')+esc(petName(m.from))+' → '+esc(petName(m.to))+' · '+gesture+verbs(m):pending?'豚豚在想…':k.state==='asking'?(expired?esc(partner.name)+'的同意已过期':'正在问附近同学'):({booked:'已派给 '+esc(k.winner),closed:'已撤回',none:'这次没找到人',hall:'已发到大厅'})[k.state]
 const caption=active?PalCast.parts(m.text).map(s=>'<span class="pvPart">'+esc(s)+'</span>').join(''):pending?'正在商量，稍等一下':esc(k.item)+' · '+cash(k.n)+' 分'
 const control=visible.length?bt('replay@'+k.id,replay?'看最新':'回放'):''
 const tools='<div class="rtTools">'+(behind?bt('latest@'+k.id,'看最新'):'')+control+(replay?bt('pause',replay.hold?'继续':'暂停')+bt('next','下句'):'')+'</div>'
 const note='<div class="rtNote"><div><strong style="'+cssFor(Math.max(s,0))+'">'+line+'</strong>'+tools+'</div><p style="'+cssFor(Math.max(s,0))+'">'+caption+'</p></div>'
 const sceneHTML='<div class="palRing'+(night?' rtNight':'')+'"><div id="rtStage" data-task="'+esc(k.id)+'" data-seq="'+(active?m.seq:'')+'">'+backdrop.get(night)+'<div class="desk"></div>'+quote(m,k,active,Math.max(0,s))+'<div id="rtFlights">'+flights+'</div><div id="rtPlayers">'+positions+'</div><div id="rtDialogue">'+balloons+'</div></div>'+trace+others+'</div>'
 if(S.preview)return sceneHTML+note
 return tabs+title+(ticker?'<div class="palTicker"><div>'+ticker+ticker+'</div></div>':'')+sceneHTML+note
}
function click(S,v,shownOf,talkList){
 const [act,id,who]=v.split('@'),k=S.data?.batch?.find(x=>x.id===id)
 if(act==='night')S.night=!S.night
 if(act==='task'&&k){S.focusTask=id;S.replay=null}
 if(act==='latest'&&k)S.listen={id,at:shownOf(k).length}
 if(act==='detail'&&k){
  const c=k.cands.find(x=>x.agent===who)
  const msgs=shownOf(k).filter(m=>who==='me'||m.from.agent===who||m.to.agent===who||m.body?.to?.includes(who))
   const pet=c?S.data?.looks?.[c.agent]:S.data?.prefs
   const title=(c?c.name+'家':'我家')+(pet?.name?' · '+pet.name:'豚豚')
   show(esc(title),PalWear.badge(c?pet?.tone:PalWear.toneOf(pet))+'<p>'+esc(k.item)+' · '+esc(k.from)+' → '+esc(k.to)+'</p>'+(msgs.length?talkList(msgs):'<p>正在商量…</p>'))
  return
 }
 if(act==='replay'&&k)S.replay=S.replay?null:{id,index:0,hold:false,at:Date.now()}
 if(act==='pause'&&S.replay){S.replay.hold=!S.replay.hold;S.replay.at=Date.now()}
 if(act==='next'&&S.replay)step(S,shownOf,true)
}
function step(S,shownOf,force=false){
 const r=S.replay
 if(!r||!force&&(r.hold||PalCast.busy(r.id)||document.hidden||Date.now()-r.at<2100))return
 const task=S.data?.batch?.find(k=>k.id===r.id)
 if(!task||r.index+1>=shownOf(task).filter(exchange).length){S.replay=null;return}
 r.index++;r.at=Date.now()
}
return {render,click,step}
})()
