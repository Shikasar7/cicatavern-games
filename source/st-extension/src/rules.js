import {gameTurn,movedByVenue,turnStops} from '../../server/game-turn.mjs'
import {gamePrompt,settledSheet,heroMarkWrites} from '../../server/game.mjs'
import {simTurn,simPrompt,simInn,simPartyBar,simBout,settledPartyBar} from '../../server/sim.mjs'
import {cleanRulebook,rulesOn,sheetOf,sheetOnPath,pausesOn,formWrites,marksWrites} from '../../web/shared/game/sheet.js'
import {cutAtGate} from '../../web/shared/game/marks.js'
import {applyWrites,applyStateUpdates} from './vars.js'

export function rulesOf(data) {
  const raw=data.extensions?.cicatavern?.game
  if(!raw) return null
  const book=cleanRulebook(raw)
  return rulesOn(book)?book:null
}

function gate(book,u,text) {
  if(!book || u.battle || !pausesOn(book,true)) return null
  return cutAtGate(text,turnStops(book,u)).gate
}
export function initialGame(env,state,text) {
  const book=env.gameBook
  return book?{sheet:sheetOf(book,null,state),gate:gate(book,{},text)}:{}
}

// 与 engine.runTurn 的顺序一致：先还原遭遇、重放战斗，再交给经营，最后把店内转移写回角色。
function resolveGame(env,path,ops,input,game) {
  const chat={id:env.meta.seed}
  const parent=path.at(-1)
  const book=env.gameBook
  if(book && parent.gate && !game?.settle) throw Error('请先处理故事中的检定或战斗')
  const venue={simBook:env.book,card:env.data,gameBook:book,path}
  const bout=env.book && game?.settle?simBout(chat,parent,{ops},venue):null
  if(bout===false || (ops.some(x=>x.op==='bout') && !bout)) throw Error('盘面已变化，请重新选择战斗')
  if(game?.battle && !book) throw Error('战斗规则未开启')
  const rules=book?gameTurn({book,path,builtin:true,chat,parent,input,game,bout,
    innFor:env.book?sheet=>simInn(chat,parent,{...venue,sheet}):null,partyBar:env.book?simPartyBar(chat,parent,venue):null}):null
  return {chat,parent,venue,rules}
}
export function compute(env,path,ops,input,game) {
  const {chat,parent,venue,rules}=resolveGame(env,path,ops,input,game)
  const turn=env.book?simTurn(chat,parent,rules?.input??input,{ops},{...venue,sheet:rules?.sheet,battle:rules?.battle}):{input:rules?.input??input,ops:[],writes:[],gameOps:[]}
  if(!turn) throw Error('经营规则未开启')
  const played=rules && turn.gameOps.length?movedByVenue(rules,env.gameBook,parent,turn.gameOps):rules
  const instructions=played && gamePrompt(played,path)
  const state=applyWrites(parent.state,[...(played?.writes??[]),...turn.writes])
  const prompt=[instructions?.text,env.book && simPrompt(turn,path),instructions?.reminder].filter(Boolean).join('\n\n')
  const fields=played?{gameOps:played.ops,gameWrites:played.writes,battle:played.battle,
    check:played.check,simSeen:turn.seen,command:structuredClone(game??null)}:{}
  return {turn,state,prompt,fields}
}

export function finishGame(env,path,u,text,previous) {
  const book=env.gameBook
  if(!book) return {state:previous?.state??applyStateUpdates(u.state,text).state}
  const parent=path.at(-1)
  if(u.battle || u.command?.battle) {
    const {fields,state}=compute(env,path,u.ops,u.text,u.command)
    if(!fields.battle || JSON.stringify(fields.battle)!==JSON.stringify(u.battle))
      throw Error('战斗记录与回放不符')
    // 不是仅核对胜负：结算用的是这次重放得到的消耗、成长、变量和同行人员。
    Object.assign(u,fields,{state})
  }
  if(hasSheet(previous?.sheet)) return {state:previous.state,sheet:previous.sheet,gate:previous.gate}
  const next=gate(book,u,text)
  const line=next?cutAtGate(text,turnStops(book,u)).text:text
  let state=applyStateUpdates(u.state,line).state
  state=applyWrites(state,(u.gameWrites??[]).filter(w=>typeof w.value==='number'))
  state=applyWrites(state,heroMarkWrites(book,path,u,line,state))
  const bar=env.book && settledPartyBar(env.book,path,u,line,state,{card:env.data,chatId:env.meta.seed,gameBook:book})
  const sheet=settledSheet(book,path,u,line,state,{bar})
  const before=sheetOf(book,sheetOnPath(path),parent.state)
  state=applyWrites(state,[...formWrites(book,state,before,sheet),...marksWrites(book,state,sheet)])
  return {sheet,state,gate:next}
}
export function hasSheet(sheet) {
  return Number.isFinite(sheet?.life) && Number.isFinite(sheet?.attributes?.body)
}
export function settledLine(env,u,text) {
  return gate(env.gameBook,u,text)?cutAtGate(text,turnStops(env.gameBook,u)).text:text
}
