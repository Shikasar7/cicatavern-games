import {modules,legacyOwner,changeStory} from './modules.js'
import {cleanOps,foldOps} from '../../web/shared/game/sheet.js'
import { metadata,record,rows,annotate,write } from './st-chat.js'
import { current,ensureTurn,settle,calculate } from './turn.js'
import { mirror } from './vars.js'
import { render, installImporter, offerArt, offerOpening, atOpening, forgetArt } from './bridge.js'
import { daily } from './update.js'

const context = ()=>SillyTavern.getContext()
const {eventSource,eventTypes}=context()
const on = (name,fn)=>eventSource.on(eventTypes[name],fn)
let active,macro
on('APP_READY',()=>{
  installImporter(context)
  void daily(context())
})
const input = ()=>document.querySelector('#send_textarea')
const live = e=>active===e && context().chatMetadata===e.ctx.chatMetadata && context().chatId===e.ctx.chatId
function game() {
  const ctx=context()
  const card=ctx.characters[ctx.characterId]
  if (ctx.groupId!=null || !ctx.chatId || !card || card.shallow || ctx.extensionSettings.cica?.disabled?.[card.avatar]) return
  if(!card.data?.extensions?.cicatavern || legacyOwner(ctx,card)) return
  if (active && live(active) && active.data===card.data) return active
  const features=modules(card.data,ctx.extensionSettings.cica,card.avatar)
  if(!features) return
  const copy=ctx.chatMetadata.cica?.importedPlot
  if(copy?.id) features.plots=[copy,...features.plots.filter(p=>p.id!==copy.id)]
  active={ctx,chat:ctx.chat,data:card.data,cardId:card.avatar,...features,meta:metadata(ctx.chatMetadata,ctx.uuidv4),
    uuid:ctx.uuidv4,busy:false,error:'',get mvu(){return globalThis.Mvu}}
  return active
}
function fallback(e) {
  const {macros,registerMacro,unregisterMacro,powerUserSettings}=context()
  const key='format_message_variable'
  if (macro && (!e || globalThis.TavernHelper || globalThis.Mvu)) {
    if (macros.registry.getMacro(key)===macro.definition) unregisterMacro(macro.name)
    macro=null
  }
  if (!e || globalThis.TavernHelper || globalThis.Mvu || macro || !macros?.registry || macros.registry.hasMacro(key)) return
  const value=()=>JSON.stringify(record(rows(context().chat).at(-1)?.m)?.state ?? {})
  const name=powerUserSettings.experimental_macro_engine?key:key+'::stat_data'
  if (macros.registry.hasMacro(name)) return
  if (name===key) macros.register(key,{unnamedArgs:[{name:'name',type:'string'}],handler:({unnamedArgs})=>unnamedArgs[0]==='stat_data'?value():''})
  else registerMacro(name,value)
  macro={name,definition:macros.registry.getMacro(name)}
}
function issue(e,error) {
  const message=error?.message || String(error)
  if (e) e.error=message
  globalThis.toastr?.error(message,'本轮没发出去',{escapeHtml:true})
}
async function persist(e) {
  // 两版 ST 的 saveMetadata() 都调用 saveChatConditional()，一次保存包含消息和元数据。
  if (!live(e)) throw Error('聊天已切换')
  e.dirty=true
  await e.ctx.saveChat()
  e.dirty=false
}
async function configure(e,tip,action) {
  const m=rows(e.chat).at(-1)?.m
  if(!live(e)||e.busy||!m||m.is_user||record(m)?.id!==tip) return
  const r=record(m)
  if(action.moves && e.gameBook) {
    const moves=foldOps(structuredClone(action.moves))
    if(cleanOps(moves).length!==moves.length) throw Error('操作过多或无效，请先提交这一轮')
    e.meta.queue.moves=moves
  }
  if(action.story) write(m,{...r,story:changeStory(e,r.story,action.story)})
  draw(e)
  await persist(e)
}
async function queue(e,ops) {
  if (!live(e) || e.busy || rows(e.chat).at(-1)?.m.is_user) return
  const tip=current(e)?.id
  if (!tip) return
  e.meta.queue={tip,ops:structuredClone(ops),moves:e.meta.queue.moves}
  draw(e)
  await persist(e)
}
// 开场页上换开场（交给 ST 自己换，聊天里的开场白跟着变）或改开局选择。故事开始后不能再动。
async function changeOpening(e,{index,choice}) {
  if(!live(e) || e.busy || !atOpening(e)) return
  const {m,i}=rows(e.chat)[0]
  const kept=e.meta.queue.ops.filter(op=>op.op==='look')
  if(Number.isInteger(index) && index!==(m.swipe_id??0) && m.swipes?.[index]!=null) {
    await e.ctx.swipe.to(null,index>(m.swipe_id??0)?'right':'left',{forceMesId:i,forceSwipeId:index,forceDuration:0})
    if(!live(e)) return
  }
  if(choice) {
    e.meta.choices={...e.meta.choices,[choice.path]:choice.option}
    // 每个开场都存过一份起点，变量变了就都重算
    for(const info of m.swipe_info??[]) if(info?.extra) delete info.extra.cica
    write(m,null)
  }
  const tip=current(e)
  // 掌柜形象跟着这份聊天走，不因为换开场丢掉
  if(kept.length && !e.meta.queue.ops.length) e.meta.queue.ops=kept
  if(e.mvu) await mirror(e.mvu,i,tip.state)
  await persist(e)
  if(live(e)) draw(e)
}
async function resolveFight(e,tip,game,op) {
  const list=rows(e.chat)
  const pending=list.at(-1)?.m.is_user
  const before=list.slice(0,list.findLastIndex(x=>!x.m.is_user)+1)
  if (!live(e) || e.busy || (pending && record(list.at(-1).m)) || current(e)?.id!==tip) throw Error('当前回合已变化')
  const ops=e.meta.queue.ops.filter(x=>x.op!=='open_day' && x.op!=='bout')
  if(op) ops.push(op)
  const box=input()
  if(pending && box.value.trim()) throw Error('请先移走输入框草稿')
  game={...game,ops:e.meta.queue.moves??[]}
  const result=calculate(e,before,ops,box.value,game)
  e.meta.queue={tip,ops,game}
  await persist(e)
  if(!live(e) || e.busy) return
  if(!pending && !box.value.trim()) {
    box.value=result.turn.input || (game.battle?'战斗结束':'进行检定')
    box.dispatchEvent(new Event('input',{bubbles:true}))
  }
  e.error=''
  await e.ctx.generate('normal')
}
async function generate(e,retry=false,heartId='') {
  if (!live(e) || e.busy) return
  const box=input()
  if (retry && box.value.trim()) return issue(e,'请先移走输入框草稿，再试一次')
  if (!retry) {
    if (current(e)?.gate) throw Error('请先处理故事中的检定或战斗')
    if (rows(e.chat).at(-1)?.m.is_user) return
    // 最后一天选的情缘人选跟着打烊一起交给引擎，丢了就只剩普通结局
    const ops=[...e.meta.queue.ops.filter(op=>op.op!=='open_day'),{op:'open_day',...(typeof heartId==='string'&&heartId?{heartId}:{})}]
    const {turn}=calculate(e,rows(e.chat),ops,box.value)
    if (!turn.openedDay) throw Error('当前还不能打烊')
    await queue(e,ops)
    if (!live(e) || e.busy) return
    if (!box.value.trim()) {
      box.value=turn.input
      box.dispatchEvent(new Event('input',{bubbles:true}))
    }
  }
  await e.ctx.generate('normal')
}
async function undo(e) {
  if (!live(e) || e.busy) return
  const list=rows(e.chat)
  const users=list.slice(list.findLastIndex(x=>!x.m.is_user)+1)
  if (!users.length || !confirm('撤回并删除以下消息？\n'+users.map(({m,i})=>'#'+i+' '+m.mes).join('\n'))) return
  e.meta.queue.moves=users.flatMap(x=>record(x.m)?.command?.ops??[]).concat(e.meta.queue.moves??[])
  const ops=users.flatMap(x=>record(x.m)?.ops ?? [])
  e.removing=true
  try {
    for (const {i,m} of users.reverse()) {
      if (!live(e) || e.chat[i]!==m) throw Error('聊天已变更')
      await e.ctx.deleteMessage(i,undefined,false)
    }
    await queue(e,[...ops,...e.meta.queue.ops].filter(op=>op.op!=='open_day' && op.op!=='bout'))
    e.error=''
  } finally { e.removing=false; draw(e) }
}
function draw(e,received=false) {
  if (!e) return render(null)
  if (!live(e)) return
  const safe=fn=>(...args)=>Promise.resolve().then(()=>fn(...args)).catch(err=>{issue(e,err);draw(e)})
  render(e,{opening:safe(what=>changeOpening(e,what)),configure:safe((...args)=>configure(e,...args)),queue:safe(ops=>queue(e,ops)),send:safe(heartId=>generate(e,false,heartId)),fight:safe((...args)=>resolveFight(e,...structuredClone(args))),retry:safe(()=>generate(e,true)),
    undo:safe(()=>undo(e)),stop:()=>e.ctx.stopGeneration(),refresh:()=>activate()},received)
}
async function activate() {
  const e=game()
  if (!e) active=null
  fallback(e)
  if (!e) return draw(null)
  if (e.removing) return
  const list=rows(e.chat)
  const m=list.findLast(x=>!x.m.is_user)?.m
  const old=record(m),q=e.meta.queue
  try {
    current(e,list)
    if (old!==record(m) || q!==e.meta.queue) await persist(e)
  } catch(err) { issue(e,err) }
  draw(e)
  if(live(e)) void offerArt(e).then(()=>offerOpening(e)).then(shown=>shown && live(e) && persist(e)).catch(err=>console.warn('开场页',err))
}
async function post(e,type) {
  const item=ensureTurn(e,type)
  if (item?.changed || e.dirty) await persist(e)
  return item
}
on('MESSAGE_SENT',async ()=>{
  let e
  try { e=game(); if (e) await post(e,'normal'); else if(active) await activate() }
  catch(err) { if(e) e.error=err.message }
})
globalThis.cicaGamesIntercept=async (copy,size,abort,type)=>{
  if (type==='quiet') return
  let e
  try {
    e=game()
    if (!e) return
    const item=await post(e,type)
    if (item && e.mvu) {
      await mirror(e.mvu,item.i,item.r.state)
      await persist(e)
    }
    if (!live(e)) throw Error('聊天已切换')
    annotate(copy,e.chat)
    e.error=''
  } catch(err) {
    abort(true)
    if (e) e.busy=false
    issue(e,err)
    draw(e)
  }
}
on('MESSAGE_RECEIVED',async (id,type)=>{
  const e=game()
  if (!e || id!==rows(e.chat).at(-1)?.i || e.chat[id].is_user) return
  if (!e.chat[id].mes?.trim() || e.chat[id].mes==='...') return
  try {
    settle(e,type!=='first_message')
    current(e)
    await persist(e)
    draw(e,true)
  } catch(err) { issue(e,err);draw(e) }
})
on('GENERATION_STARTED',(type,options,dry)=>{
  if (dry || type==='quiet') return
  const e=game()
  if (e) {e.busy=true;draw(e)}
})
on('GENERATION_ENDED',()=>{
  const e=game()
  if (e) {e.busy=false;draw(e)}
})
on('MESSAGE_SWIPED',()=>{
  const m=context().chat.at(-1)
  if (m && m.swipe_id>=m.swipes?.length) return
  return activate()
})
on('CHARACTER_DELETED',data=>forgetArt(context(),data?.character?.avatar))
for (const event of ['CHAT_CHANGED','MESSAGE_EDITED','MESSAGE_DELETED','APP_READY']) on(event,activate)
