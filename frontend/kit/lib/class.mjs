import {pickup,shops} from './web/campus.mjs'
// 全部是虚构的校园人物。楼距按虚拟校园的楼号差计算。
const names = '小禾 小栗 阿澈 团子 纸鸢 小桃 云朵 阿檬 石榴 沐风 北北 小松 蓝莓 阿圆 糯米 阿柚 小冬 茶茶 青豆 南瓜 布丁 可可 松果 小满'.split(' ')
const styles = ['细致，喜欢提前约','爽快，爱走近路','随和，顺路就带','安静，偏爱人少时','活泼，喜欢结伴','守时，总会早到']
const slots = [['11:00','14:00'],['11:20','13:20'],['11:45','14:00'],['07:00','09:00'],['17:00','19:30'],['10:30','12:30']]
export const roster = names.map((name,i)=>({
  name,style:styles[i%6],building:[3,2,5,8,11,6,1,4,7,9,10,12][i%12],
  start:slots[i%6][0],end:slots[i%6][1],min:[4,8,5,10,6,3][i%6],
  range:3,willing:i%7!==6
}))
export function check(ok,code='INVALID'){if(!ok) throw Error(code)}
export function clock(x){return typeof x==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x)}
export function profile(i,settings={}){
  check(Number.isInteger(i)&&roster[i]&&settings&&typeof settings==='object')
  const p={...roster[i]}
  for (const k of ['start','end','min','range','willing']) if(Object.hasOwn(settings,k)) p[k]=settings[k]
  check(clock(p.start)&&clock(p.end)&&p.start<=p.end&&Number.isInteger(p.min)&&p.min>=0&&p.min<=50&&
    Number.isInteger(p.range)&&p.range>=0&&p.range<=12&&typeof p.willing==='boolean','RULE')
  return {...p,index:i}
}
const ns='零一二三四五六七八九'
function num(s){
  if(!s)return 0
  if(/^\d+$/.test(s))return Number(s)
  s=s.replace(/两/g,'二').replace(/〇/g,'零')
  if(s.includes('百'))return 100
  if(s.includes('十')){
    const [a,b]=s.split('十')
    return (a?ns.indexOf(a):1)*10+(b?ns.indexOf(b):0)
  }
  return Number([...s].map(c=>ns.indexOf(c)).join(''))
}
export function parse(sentence){
  check(typeof sentence==='string'&&sentence.trim()&&sentence.length<=120,'TEXT')
  let s=sentence.normalize('NFKC').replace(/\s/g,'').replace(/號/g,'号')
  check(!/[@￥¥元]|[0-9一二三四五六七八九十百两]块|块钱|[0-9]{6,}|电话|微信|现金|转账|支付宝|人民币/.test(s),'VIRTUAL')
  const shop=shops.find(x=>s.includes(x.name))||shops.find(x=>x.items.some(i=>s.includes(i)))||shops[0]
  s=s.replace(shop.name,'').replace('从带','带')
  const dest=s.match(/(\d+|[一二两三四五六七八九十]+)(?:号楼|栋|舍|号宿舍楼|号公寓)(?:的)?(东门|西门|南门|北门|楼下|下|大门|门口|大厅|一楼|入口)?/)
  const t=s.match(/(早上|上午|中午|下午|晚上|傍晚)?(\d{1,2}|[零一二两三四五六七八九十]+)(?::(\d{1,2})|[点时](半|一刻|三刻|\d{1,2}|[零一二两三四五六七八九十]+)?分?)/)
  let time=''
  if(t){
    let h=num(t[2]),m=({'半':30,'一刻':15,'三刻':45})[t[4]]??num(t[3]||t[4])
    if(h<12&&(/下午|晚上|傍晚/.test(t[1])||t[1]==='中午'&&h<=3))h+=12
    time=[h,m].map(v=>String(v).padStart(2,'0')).join(':')
  }
  const rest=s.replace(t?.[0]||'','').replace(dest?.[0]||'','')
  const f=rest.match(/([+\-负]?(?:\d+(?:\.\d+)?|[一二两三四五六七八九十百零]+))(?:个)?(?:虚拟)?(?:积分|分(?!钟)|点数)/)||
    rest.match(/(?:跑腿费|虚拟积分|积分|酬谢|愿意付|愿付|给你|报酬|小费|给|预算)(?:为|是|[:])?([+\-负]?(?:\d+(?:\.\d+)?|[一二两三四五六七八九十百零]+))/)
  let fee=f?(/^[-+负]|\./.test(f[1])?f[1]:String(num(f[1]))):''
  const dishes=rest.replace(f?.[0]||'','').split(/[,。!?、;，]|送到|带到|送至|送来|送往|送去|送回|送|跑腿|愿付|酬谢|预算|给|截止|最晚|之前|以前|前|到|今天|中午|午餐时间|麻烦|谢谢|下午|晚上|早上|可以吗/)
  let item=''
  for(let part of dishes){
    part=part.replace(/^.*(?:带|买|捎|要|想吃|来|取)/,'').replace(/^(?:回|上|个|[一1]?份|一碗|一盒|一个|一杯|下|点|一套|一袋|一包|一趟|餐食)+/,'').replace(/(?:行吗|好吗|可以|吗|吧|呀|呢|啦|啊|回来|就好)$/,'')
    part=part.replace(/^([2-9])(?=份)/,n=>ns[n])
    if(/^[\u4e00-\u9fff]{1,18}$/.test(part)&&/(饭|面|粉|饼|包|粥|菜|鸡|茶|餐|肉|鱼|饺|汤|堡|奶|饨|果|沙拉|米线|麻辣烫|馄饨|咖啡|豆浆|三明治|卷|寿司|披萨|水|串|糖|馒头)/.test(part)){item=part;break}
  }
  return {shop:shop.id,item,place:dest?num(dest[1])+'号楼'+(dest[2]||'下').replace('楼下','下'):'',time,fee}
}
export function terms(x){
  check(x&&typeof x==='object')
  const {item,place,time,fee}=x
  check(typeof item==='string'&&/^[\u4e00-\u9fff·]{1,18}$/.test(item)&&!/微信|电话|现金|转账|支付|人民币|找人/.test(item),'ITEM')
  check(typeof place==='string'&&/^([1-9]|1[0-2])号楼(东门|西门|南门|北门|下|大门|门口|大厅|一楼|入口)$/.test(place),'PLACE')
  check(clock(time),'TIME')
  check(typeof fee==='number'&&Number.isInteger(fee)&&fee>=0&&fee<=50,'FEE')
  const shop=x.shop===undefined?'garden':x.shop
  check(pickup(shop),'SHOP')
  return {item,place,time,fee,shop}
}
export function screen(p,t){
  let d=Math.abs(p.building-parseInt(t.place))
  if(!p.willing)return '主人暂停接单'
  if(d>p.range)return '相距'+d+'栋，超过'+p.range+'栋'
  if(t.time<p.start||t.time>p.end)return '只在'+p.start+'–'+p.end+'有空'
  if(t.fee<p.min)return '至少要'+p.min+'积分'
  return ''
}
