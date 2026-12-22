import {firstStory,direction,advance} from './modules.js'
import {initialGame,compute,finishGame,hasSheet,settledLine} from './rules.js'
import { settledSim } from '../../server/sim.mjs'
import { simStateOf,resolveSimBook } from '../../web/shared/sim/engine.js'
import { initial,external } from './vars.js'
import { cleanCover } from '../../web/shared/cover.js'
import { splitPath,writablePath } from '../../web/shared/vars.js'
import { engine,valid,booked,record,key,write,rows,pathOf,openingId,prune } from './st-chat.js'

// 开场页上选的（开局选择），写进这份聊天的变量。换开场会重新读初始变量，所以每次都再写一遍。
function chosen(env,state) {
  for(const {path,options} of cleanCover(env.data.extensions?.cicatavern?.cover)?.choices??[]) {
    const option=env.meta.choices?.[path],keys=splitPath(path)
    if(!options.includes(option) || !writablePath(keys)) continue
    let at=state
    for(const key of keys.slice(0,-1)) at=at[key]=at[key] && typeof at[key]==='object' && !Array.isArray(at[key])?at[key]:{}
    at[keys.at(-1)]=option
  }
  return state
}
function start(env,m,mid) {
  const {data,meta,book}=env
  const state=chosen(env,initial(data,mid?'':m.swipes?.[m.swipe_id ?? 0] ?? m.mes ?? ''))
  const sim=book?simStateOf(resolveSimBook(book,data,state,{gameBook:env.gameBook}),null,state,{seedBase:meta.seed}):null
  return {v:1,id:openingId(meta.seed,m),engine,from:'',state,sim,mid,story:firstStory(env),...initialGame(env,state,mid?'':m.mes)}
}

// 只检查当前末端；精简过的历史从最近快照补起，保持当时的父节点编号。
function complete(sim) {
  return Number.isInteger(sim?.day) && sim.day>0 && Number.isFinite(sim.funds) &&
    Number.isFinite(sim.fame) && Array.isArray(sim.slots) && Array.isArray(sim.stock)
}
export function restore(env,list=rows(env.chat),force=false,historical=false) {
  const end=list.findLastIndex(x=>!x.m.is_user)
  if (end<0) return null
  const {m}=list[end], old=record(m)
  const user=list.slice(0,end).findLast(x=>x.m.is_user)
  const u=record(user?.m)
  const intact=(!env.book || complete(old?.sim)) && (!env.gameBook || hasSheet(old?.sheet))
  let result
  if (!force && valid(old) && old.imported && intact) result=old
  else if (!user || !u) {
    // 停用期间的聊天没有操作，不用它们覆盖原盘面或改变随机起点。
    const prior=user?list.slice(0,end).findLastIndex(x=>!x.m.is_user && valid(record(x.m))):-1
    if (valid(old) && intact && (old.mid || (!user && old.id===openingId(env.meta.seed,m)))) result=old
    else if (prior>=0) result={...restore(env,list.slice(0,prior+1),false,true),mid:true,resumed:true,from:''}
    else result=start(env,m,!!user)
  } else {
    if (!booked(u)) throw Error('找不到完整的玩家操作，无法重放')
    const same=valid(old) && old.from===u.id && (historical || old.key===key(m.mes))
    if (!force && same && intact) result=old
    else {
      const before=list.slice(0,list.indexOf(user))
      if (!restore(env,before,false,true)) throw Error('缺少经营起点')
      const path=pathOf(before)
      const replay=!force && same
      const node={...u,simOps:u.ops,text:user.m.mes}
      const game=finishGame(env,path,node,m.mes,replay?old:null)
      const {state}=game
      const marks=replay && old.marks!=null ? old.marks : (settledLine(env,node,m.mes).match(/【(经营|奇物|招牌|约定)[|｜][^】]{1,80}】/g) ?? []).join('\n')
      const sim=env.book?settledSim(env.book,path,node,marks,state,{card:env.data,chatId:env.meta.seed,gameBook:env.gameBook}).sim:null
      const story=replay?old.story:advance(env,path.at(-1),u,settledLine(env,node,m.mes),game)
      result={v:1,id:replay?old.id:env.uuid(),from:u.id,engine,key:replay?old.key:key(m.mes),...game,story,sim,marks}
    }
  }
  if(!result.story && env.plots?.length) result={...result,story:firstStory(env)}
  if (old!==result) write(m,result)
  return result
}
export function current(env,list=rows(env.chat)) {
  const parent=restore(env,list)
  if (parent && env.meta.queue.tip!==parent.id) env.meta.queue={tip:parent.id,ops:[]}
  return parent
}
export function calculate(env,list,ops,text,game=null) {
  const path=pathOf(list)
  const parent=path.at(-1)
  const state=external(env.mvu,list.at(-1).i,parent.state)
  path[path.length-1]={...parent,state}
  const command=game??(env.meta.queue.moves?.length?{ops:env.meta.queue.moves}:null)
  return {...compute(env,path,ops,text,command),base:state}
}
export function ensureTurn(env,type='normal') {
  const list=rows(env.chat)
  if (type==='swipe' && !list.at(-1)?.m.is_user) list.pop()
  const end=list.findLastIndex(x=>!x.m.is_user)
  const users=list.slice(end+1)
  if (!users.length) return null
  const last=users.pop()
  const old=record(last.m)
  const earlier=users.filter(x=>record(x.m))
  if (booked(old) && !earlier.length) return {...last,r:old}
  const before=list.slice(0,end+1)
  const parent=current(env,before)
  if (!parent) throw Error('请先选择开场白')
  const prior=[...earlier,last].flatMap(({m})=>{
    const r=record(m)
    if (r && !Array.isArray(r.ops)) throw Error('经营操作损坏，不能自动补账')
    return r?.ops ?? []
  })
  const ops=[...prior,...env.meta.queue.ops]
  const priorGame=earlier.map(x=>record(x.m).command).find(Boolean)
  const game=env.meta.queue.game??priorGame
  const {turn,state,prompt,base,fields}=calculate(env,before,ops,last.m.mes,game)
  const r={v:1,id:env.uuid(),ops:turn.ops,state,prompt,...fields,...direction(env,parent.story,state)}
  if (base!==parent.state) write(before.at(-1).m,{...parent,state:base})
  write(last.m,r)
  for (const {m} of earlier) write(m,null)
  env.meta.queue={tip:parent.id,ops:[]}
  return {...last,r,changed:true}
}
export function settle(env,force=true) {
  const reply=restore(env,rows(env.chat),force)
  prune(env.chat)
  return reply
}
