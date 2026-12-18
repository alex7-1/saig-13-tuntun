// 虚构校园步行网，点位在道路交叉口，每单位 2 米。
export const shops=[
 {id:'garden',name:'桂园食堂',type:'食堂',x:145,y:90,items:['番茄牛肉饭','土豆鸡块饭','香菇青菜饭']},
 {id:'lake',name:'湖畔食堂',type:'食堂',x:305,y:90,items:['鸡腿饭','红烧肉饭','豆腐盖饭']},
 {id:'noodle',name:'小麦面馆',type:'餐厅',x:65,y:90,items:['牛肉面','热干面','番茄鸡蛋面']},
 {id:'rice',name:'稻香小馆',type:'餐厅',x:225,y:154,items:['咖喱饭','黄焖鸡米饭','鱼香肉丝饭']},
 {id:'green',name:'青豆轻食',type:'餐厅',x:145,y:154,items:['鸡胸沙拉','蔬菜三明治','玉米沙拉']}
]
export const dorms=Array.from({length:12},(_,i)=>({name:(i+1)+'号楼',x:[25,90,145,225,280,350][i%6],y:i<6?32:218}))
export const place=x=>dorms[parseInt(x)-1]||dorms[2]
export const pickup=id=>shops.find(x=>x.id===id)
export const distance=(a,b)=>2*(Math.abs(a.x-b.x)+Math.abs(a.y-b.y))
export function route(id,dest){
 const shop=pickup(id),to=place(dest),from=dorms[4]
 const path=(a,b,y)=>[[a.x,a.y],[a.x,y],[b.x,y],[b.x,b.y]].map(x=>x.join(',')).join(' ')
 const first=distance(from,shop),second=distance(shop,to)
 return {from,shop,to,first,second,minutes:Math.ceil((first+second)/75),
   start:path(from,shop,shop.y),end:path(shop,to,to.y)}
}
