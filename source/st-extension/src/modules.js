import {cleanSimBook,simOn} from '../../web/shared/sim/archetypes.js'
import {cleanPlots,fitProgress,startProgress,sceneOf,plotBlock,takePlotMark,applyMark,cleanPace,applySet} from '../../web/shared/plot.js'
import {rulesOf} from './rules.js'
import {canResonate} from '../../web/shared/game/resonance.js'

// 旧助手脚本拥有自己的拦截器和 variables[].ctg，绝不能让两边同时记账。
export function legacyOwner(ctx,card,legacy=globalThis.__ctg) {
  if (legacy?.state?.active && legacy.state.card?.avatar===card.avatar) return true
  const helper=ctx.extensionSettings.tavern_helper?.script
  const bundled=list=>Array.isArray(list)&&list.some(s=>s?.enabled && (s.name==='CicaTavern 游戏'||bundled(s.scripts)))
  if (helper?.enabled?.global && bundled(helper.scripts)) return true
  if (helper?.enabled?.characters?.includes(card.avatar) && bundled(card.data.extensions?.tavern_helper?.scripts)) return true
  return ctx.chat.some(m=>m.variables?.[m.swipe_id??0]?.ctg?.game)
}

// 手写卡常只给要点文本。共享清洗器为缺号字段临时生成随机 ID，
// 但这里不是编辑器，不会把清洗结果存回卡，所以先为无编号条目补稳定 ID。
function numbered(list,prefix,map) {
  if(!Array.isArray(list)) return []
  const taken=new Set(list.map(row=>row?.id))
  return list.map((row,index)=>{
    if(!row) return row
    const obj=map(row)
    if(typeof row.id==='string' && /^[\w-]{1,40}$/.test(row.id)) return obj
    let id=prefix+index
    while(taken.has(id)) id+='_'
    taken.add(id)
    return {...obj,id}
  })
}
function cardPlots(list) {
  return cleanPlots(numbered(list,'plot',p=>({...p,
    scenes:numbered(p.scenes,'scene',s=>({...s,
      points:numbered(s.points,'point',pt=>typeof pt==='string'?{text:pt}:pt)
    }))
  })))
}

export function modules(data,prefs,cardId) {
  const ct=data?.extensions?.cicatavern
  if(!ct) return null
  const book=ct.sim && simOn(cleanSimBook(ct.sim))?ct.sim:null
  const gameBook=rulesOf(data)
  // Never mutate the imported card. A local choice belongs to this card in this ST profile.
  if(gameBook && canResonate(gameBook) && cardId && typeof prefs?.resonance?.[cardId]==='boolean')
    gameBook.resonanceEnabled=prefs.resonance[cardId]
  const plots=cardPlots(ct.plots)
  if(!book && !gameBook && !plots.length) return null
  return {book,gameBook,plots}
}
export function firstStory(env) {
  const plots=env.plots
  if(!plots?.length) return null
  const id=env.data.extensions.cicatavern.default_plot
  const plot=plots.find(p=>p.id===id)??plots[0]
  return {id:plot.id,progress:startProgress(plot),paused:plot.id!==id,pace:0}
}
export function changeStory(env,story,action) {
  const plot=env.plots.find(p=>p.id===(action.id??story.id))
  if(!plot) throw Error('当前剧本已不存在')
  const next=story.id===plot.id?{...story}:{id:plot.id,progress:startProgress(plot),paused:false,pace:0}
  if(typeof action.paused==='boolean') next.paused=action.paused
  if(Number.isFinite(action.pace)) next.pace=cleanPace(action.pace)
  if(action.at && sceneOf(plot,action.at) && !sceneOf(plot,action.at).side)
    next.progress=applySet(plot,next.progress,{at:action.at})
  return next
}
export function direction(env,story,state) {
  const plot=env.plots?.find(p=>p.id===story?.id)
  if(!plot || story.paused || story.progress.ended) return {}
  const base=fitProgress(plot,story.progress)
  const {text,sent}=plotBlock(plot,base,{state,pace:story.pace})
  return {direction:text,plotSent:sent,plotBase:{...story,progress:base}}
}
export function advance(env,parent,u,text,reply) {
  const story=u.plotBase??parent.story
  const plot=env.plots?.find(p=>p.id===story?.id)
  if(!plot || !u.plotBase) return story
  const facts={state:reply.state,check:u.check?(u.check.tier==='fail'?'fail':'pass'):null,
    battle:u.battle?.over==='won'?'won':['lost','fled'].includes(u.battle?.over)?'lost':null}
  const progress=applyMark(plot,story.progress,takePlotMark(text).mark,u.plotSent,{whole:!reply.gate,facts})
  return {...story,progress}
}
