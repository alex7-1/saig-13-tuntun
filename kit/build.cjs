'use strict'
const fs=require('node:fs'),path=require('node:path')
const read=k=>fs.readFileSync(path.join(__dirname,k),'utf8')
const wrap=(id,body,fields)=>'const '+id+'=(()=>{\n'+body+'\nreturn {'+fields+'}\n})();\n'
const parser=read('lib/domain.js')
const campus=read('lib/campus.mjs')+'\n'+read('lib/class.mjs').split('\n').slice(1).join('\n')
const data=wrap('Campus',campus.replaceAll('export ',''),'roster,shops,dorms,distance,parse,screen,clock,num')+
 wrap('Safe',read('lib/policy.js').split('function blankStore')[0],'classify')+
 parser.slice(0,parser.indexOf(' const {people,users'))+parser.slice(parser.indexOf(' const extra='),parser.indexOf(' const offers='))+
 'return {fresh,guardText,understand,sites,site,group,freeDish}\n})();\n'+
 wrap('Speech',read('lib/speech.js'),'tidy,slot,later,relative,unknown,revise,answer,fix,settle,check,choices,asks,places')
const sites=new Function(data+'return Hub.sites.map(({name,x,y})=>({name,x,y}))')()
const themes=wrap('Art',"const topics=['取快递','带餐','借还书','打印','其他'];\n"+read('lib/art.js')+'\n'+read('lib/city.js').split('function placeArt')[0],'ic,glyphs,flower,skyline,avatar,swim,pic,brand')
module.exports={data,themes,sites}

