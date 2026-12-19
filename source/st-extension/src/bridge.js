import {decorate,icon} from './art.js'
import {watchVariables} from './variable-view.js'
import {assets,upload,remove,remember} from './assets.js'
import {record,rows,pathOf} from './st-chat.js'
import {moneyShown} from '../../web/shared/sim/effects.js'

let panel,settingsButton
const element=(tag,text)=>{
  const node=document.createElement(tag)
  if(text) node.textContent=text
  return node
}
function button(id,text,fn,disabled=false) {
  const b=element('button',text)
  b.type='button'
  b.id='cica-'+id
  if(['send','open','retry','undo','battle','check'].includes(id)) b.prepend(icon(id))
  b.onclick=fn
  b.disabled=disabled
  return b
}
function tool(id,text,glyph,fn) {
  const b=button(id,'',fn)
  b.className='cg-tool'
  b.title=text
  b.setAttribute('aria-label',text)
  b.append(icon(glyph))
  return b
}
function named(tag,cls,text) {
  const el=element(tag,text)
  el.className=cls
  return el
}
const scenery=[['moon-window','月窗灯下'],['ferry-lights','江上夜泊']]
function backdrop(e) {
  const pick=e.ctx.extensionSettings.cica?.backdrops?.[e.cardId]
  return scenery.some(([id])=>id===pick)?pick:e.gameBook||e.book?'moon-window':'ferry-lights'
}
function settings(e,actions) {
  if(document.querySelector('#cica-settings')) return
  const d=decorate(element('dialog'))
  d.id='cica-settings'
  d.setAttribute('aria-label','游戏设置')
  const top=element('header')
  const title=element('div')
  title.append(element('strong','游戏设置'),element('small',e.book?.words?.venue||e.data.name))
  top.append(title,tool('close','关闭设置','close',()=>d.close()))
  const body=element('section')
  d.append(top,body)
  const prefs=e.ctx.extensionSettings.cica??={}
  function option(container,label,value,fn) {
    const row=element('label',label)
    const input=element('input')
    input.type='checkbox'
    input.checked=value
    input.onchange=()=>{fn(input.checked);e.ctx.saveSettingsDebounced()}
    row.append(input)
    container.append(row)
  }
  option(body,'在这张卡启用',!prefs.disabled?.[e.cardId],on=>{
    prefs.disabled??={}
    prefs.disabled[e.cardId]=!on
    d.close()
    actions.refresh()
  })
  if(e.book) option(body,'新账单自动打开',prefs.auto!==false,on=>{prefs.auto=on})
  const stage=element('h3','舞台背景')
  stage.append(element('small','卡包场景优先'))
  const choices=named('div','cg-backdrops')
  choices.setAttribute('role','group')
  choices.setAttribute('aria-label','舞台背景')
  for(const [id,name] of scenery) {
    const b=button(id,name,()=>{
      prefs.backdrops??={}
      prefs.backdrops[e.cardId]=id
      e.ctx.saveSettingsDebounced()
      if(panel?.e===e) panel.appearance()
      for(const item of choices.children) item.setAttribute('aria-pressed',String(item===b))
      d.dataset.backdrop=id
    })
    b.dataset.backdrop=id
    b.setAttribute('aria-pressed',String(backdrop(e)===id))
    choices.append(b)
  }
  d.dataset.backdrop=backdrop(e)
  body.append(stage,choices)
  const file=element('input')
  file.type='file'
  file.id='cica-pack'
  file.accept='.zip'
  const pick=named('label','cg-file')
  const filename=element('span','选择本地卡包')
  const size=element('small','ZIP')
  file.onchange=()=>{
    const chosen=file.files[0]
    filename.textContent=chosen?.name||'选择本地卡包'
    size.textContent=chosen?(chosen.size/1048576).toFixed(1)+' MB':'ZIP'
    start.disabled=!chosen || !parts.size
    progress.textContent=''
    meter.hidden=true
  }
  pick.append(icon('folder'),filename,size,file)
  const count=element('small')
  const groupTitle=element('h3','图片与立绘')
  groupTitle.append(count)
  const categories=named('div','cg-categories')
  body.append(groupTitle,pick,categories)
  const parts=new Set(['images','foes','skills',...(!e.book?['sprites','cgs']:[])])
  for(const [label,group] of [['界面图与头像',['images','foes','skills']],['CG',['cgs']],['立绘',['sprites']]]) {
    option(categories,label,parts.has(group[0]),yes=>{for(const k of group) yes?parts.add(k):parts.delete(k);start.disabled=!file.files.length||!parts.size})
  }
  const mode=named('select','cg-mode')
  mode.setAttribute('aria-label','立绘与场景导入方式')
  mode.append(new Option('静态立绘','still'),new Option('动态立绘与场景','live'))
  mode.value=e.book?'still':'live'
  body.append(mode)
  const progress=element('p')
  progress.id='cica-progress'
  progress.setAttribute('role','status')
  const meter=element('progress')
  meter.hidden=true
  let control
  const start=button('import','导入 / 续传',()=>run(false),true)
  const cancel=button('cancel','暂停',()=>control?.abort())
  const drop=button('delete','删除这张卡的图',()=>run(true))
  const done=button('done','完成',()=>d.close())
  const status=()=>{
    const n=Object.keys(prefs.assets?.[e.cardId]?.files??{}).length
    count.textContent=n?'已导入 '+n+' 项':'尚未导入'
    drop.hidden=!n
    drop.disabled=!!control
    cancel.hidden=!control
    start.hidden=!!control
    start.disabled=!file.files.length||!parts.size
    mode.disabled=file.disabled=!!control
    for (const input of categories.querySelectorAll('input')) input.disabled=!!control
    done.disabled=!!control
  }
  async function run(deleting) {
    if(control) return
    if(!deleting && !file.files.length) {progress.textContent='请先选择卡包';return}
    control=new AbortController()
    status()
    progress.textContent=deleting?'正在删除…':'读取中…'
    meter.hidden=false
    meter.removeAttribute('value')
    const tick=(n,total,skipped)=>{
      meter.max=total
      meter.value=n
      progress.textContent=n+'/'+total+' · 跳过 '+skipped
    }
    try {
      if(deleting) await remove(e,tick,control.signal)
      else await upload(e,file.files[0],[...parts,...(parts.has('sprites')&&mode.value==='live'?['live','scenes']:[])],control.signal,tick)
      progress.textContent+=(control.signal.aborted?' · 已暂停':deleting?' · 已删除':' · 已完成')
    } catch(err) { progress.textContent='未完成：'+err.message }
    finally { control=null; status(); panel?.update() }
  }
  status()
  body.append(start,cancel,meter,progress)
  const foot=element('footer')
  foot.append(drop,done)
  d.append(foot)
  document.body.append(d)
  d.onclose=()=>{control?.abort();d.remove()}
  d.showModal()
  d.focus({preventScroll:true})
}
function makePanel(e,actions) {
  const dialog=decorate(element('dialog'))
  dialog.setAttribute('aria-label','经营盘面')
  const restoreText=watchVariables(e.chat)
  dialog.id='cica-window'
  dialog.classList.toggle('cg-reading',!e.book)
  const header=element('header')
  const frame=element('iframe')
  frame.title='经营盘面'
  frame.src=new URL('board.html',import.meta.url).href
  const bar=decorate(element('div'))
  bar.setAttribute('role','region')
  bar.setAttribute('aria-label','经营')
  const rail=named('div','cg-rail')
  const note=named('div','cg-note')
  note.setAttribute('role','status')
  bar.append(rail,note)
  bar.id='cica-games'
  const summary=named('div','cg-summary')
  const p={e,bar,rail,note,dialog,summary,frame,report:null,notice:null}
  p.appearance=()=>{
    const id=backdrop(e)
    bar.dataset.backdrop=dialog.dataset.backdrop=id
    if(p.board) frame.contentDocument.documentElement.dataset.backdrop=id
  }
  p.appearance()
  function close() {
    if (!dialog.open) return
    dialog.close()
    p.board?.pause()
    if (history.state?.cicaFrame===token) history.back()
  }
  const token=e.uuid()
  const controller=new AbortController()
  const pop=()=>{
    if (!dialog.open) return
    if(p.board?.back()) history.pushState({cicaFrame:token},'')
    else close()
  }
  window.addEventListener('popstate',pop,{signal:controller.signal})
  p.dispose=()=>{
    controller.abort()
    restoreText()
    document.querySelector('#cica-settings')?.close()
    close()
    dialog.remove()
    bar.remove()
  }
  function back(event) {
    event.preventDefault()
    event.stopImmediatePropagation()
    if (!p.board?.back()) close()
  }
  dialog.oncancel=back
  window.addEventListener('keydown',event=>{if(dialog.open && event.key==='Escape' && !document.querySelector('#cica-settings[open]')) back(event)},{capture:true,signal:controller.signal})
  const wide=tool('wide','铺满屏幕','wide',()=>{
    const full=dialog.classList.toggle('full')
    wide.title=full?'还原窗口':'铺满屏幕'
    wide.setAttribute('aria-label',wide.title)
    wide.replaceChildren(icon(full?'shrink':'wide'))
  })
  const brand=named('span','cg-brand',e.book?.words?.venue||e.data.name)
  const subtitle=named('span','cg-sub',e.book?'经营盘面':'游戏厅')
  frame.title=subtitle.textContent
  dialog.setAttribute('aria-label',frame.title)
  bar.setAttribute('aria-label','CicaTavern 游戏')
  header.append(brand,subtitle,wide,tool('options','游戏设置','settings',()=>settings(e,actions)),tool('hide','收起盘面','hide',close))
  if(e.book) {
    const hub=button('hub','游戏菜单',()=>{p.board?.toggleHub()})
    header.insertBefore(hub,wide)
  }
  dialog.append(header,frame)
  function update() {
    if(!dialog.open || !p.board) return
    const list=rows(e.chat)
    if (waitingGate(list)) list.splice(list.findLastIndex(x=>!x.m.is_user)+1)
    const chat={id:e.meta.seed,cardId:e.cardId,path:pathOf(list).map(({id,role,text,state,sim,sheet,gate,battle,story,check})=>({id,role,text,state,sim,game:sheet,gate,battle,story,check}))}
    p.notice=p.board.update(structuredClone({chat,book:e.book,plots:e.plots,moves:e.meta.queue.moves??[],gameBook:e.gameBook,data:e.data,assets:assets(e),
      ops:e.meta.queue.ops.filter(op=>op.op!=='open_day'),generating:e.busy||!!list.at(-1)?.m.is_user}))
    if(p.notice?.waiting) summary.title=p.notice.title
  }
  p.update=update
  p.open=(fight=false)=>{
    if(!dialog.open) {
      dialog.showModal()
      dialog.focus({preventScroll:true})
      history.pushState({cicaFrame:token},'')
    }
    update()
    if(fight===true) {
      if(p.board) p.board.encounter()
      else p.requestFight=true
    }
  }
  frame.onload=()=>{
    if (panel!==p) return
    const child=frame.contentWindow
    child.cicaHost={...actions,close,settings:()=>settings(e,actions),
      endings:()=>structuredClone(e.ctx.extensionSettings.cica?.endings?.[e.cardId]??{}),
      toast:message=>globalThis.toastr?.info(message,undefined,{escapeHtml:true})}
    child.cicaHost.view=hub=>{
      dialog.classList.toggle('cg-reading',hub)
      subtitle.textContent=hub?'游戏厅':'经营盘面'
      const b=header.querySelector('#cica-hub')
      if(b) b.textContent=hub?'返回盘面':'游戏菜单'
    }
    child.cicaHost.fill=text=>{
      const box=document.querySelector('#send_textarea')
      close()
      box.setRangeText(text,box.selectionStart,box.selectionEnd,'end')
      box.dispatchEvent(new Event('input',{bubbles:true}))
      box.focus()
    }
    p.board=child.cicaBoard
    p.appearance()
    p.board.start()
    update()
    if(p.requestFight) p.board.encounter()
  }
  document.body.append(dialog)
  document.querySelector('#send_form')?.before(bar)
  return p
}
function waitingGate(list) {
  return list.at(-1)?.m.is_user && !record(list.at(-1).m) && record(list.findLast(x=>!x.m.is_user)?.m)?.gate
}
export function render(e,actions,received=false) {
  if(panel && panel.e!==e) {panel.dispose();panel=null}
  settingsButton?.remove()
  const ctx=SillyTavern.getContext()
  const card=ctx.characters[ctx.characterId]
  if(!e) {
    if(card && ctx.extensionSettings.cica?.disabled?.[card.avatar]) {
      settingsButton=button('enable','重新启用游戏',()=>{
        delete ctx.extensionSettings.cica.disabled[card.avatar]
        ctx.saveSettingsDebounced()
        ctx.eventSource.emit(ctx.eventTypes.CHAT_CHANGED,ctx.chatId)
      })
      document.querySelector('#extensions_settings')?.append(settingsButton)
    }
    return
  }
  const p=panel??=makePanel(e,actions)
  const list=rows(e.chat)
  const pending=list.at(-1)?.m.is_user
  const tip=record(list.findLast(x=>!x.m.is_user)?.m)
  const sim=tip?.sim
  remember(e,sim)
  const report=sim?.lastReport?.day
  if(p.tipId!==tip?.id) p.notice=null
  p.tipId=tip?.id
  const fresh=received && report && p.report!==report && !tip.gate
  p.report=report
  if(fresh && e.ctx.extensionSettings.cica?.auto!==false && !p.dialog.open) p.open()
  else p.update()
  const venue=e.book?.words?.venue||e.data.name
  const tag=p.notice?.waiting?p.notice.title.replace('打开经营盘面 · ',''):sim?.pending&&!sim.pending.chosen?'有件事等你拿主意':''
  const queued=e.meta.queue.ops.filter(op=>op.op!=='open_day').length+(e.meta.queue.moves?.length??0)
  const status=e.error?'本轮没发出去：'+e.error:e.busy?'故事正在续写…':pending?'等待故事续写':
    tip?.mid&&!tip.resumed?'从这里开始游戏':tag|| (fresh?'新账单已送达':queued?'已安排 '+queued+' 项，等你提交':'')
  p.note.textContent=status
  p.note.classList.toggle('cg-error',!!e.error)
  const facts=named('span','cg-facts')
  if(sim) {
    const day=named('span','cg-date','第 '+sim.day+' 天')
    day.prepend(icon('calendar'))
    const money=named('span','cg-money',moneyShown(e.book,sim.funds)+' '+(e.book.words?.money||'金'))
    money.prepend(icon('coin'))
    facts.append(day,money)
  } else {
    if(tip?.sheet) facts.append(named('span','cg-date','生命 '+tip.sheet.life),named('span','cg-money',(e.gameBook.energyName||'气力')+' '+tip.sheet.energy))
    else if(tip?.story) {
      const story=tip.story
      const plot=e.plots.find(p=>p.id===story.id)
      const scene=plot?.scenes.find(s=>s.id===story.progress.at)
      facts.append(named('span','cg-date',story.paused?'剧本已暂停':story.progress.ended?'终幕':scene?.title||plot?.name))
    } else facts.textContent='等待开场'
  }
  const label=named('strong','cg-name',venue)
  p.summary.replaceChildren(label,facts)
  p.summary.title=[venue,...Array.from(facts.children,x=>x.textContent)].join(' · ')
  const controls=named('div','cg-actions')
  const pendingTurn=pending&&!waitingGate(list)
  if(pendingTurn) {
    controls.append(button('retry',e.error?'再试一次':'重新生成',actions.retry,e.busy),
      button('undo','撤回',actions.undo,e.busy))
  } else if(tip?.gate?.kind==='battle') controls.append(button('battle','开始战斗',()=>p.open(true),e.busy))
  else if(tip?.gate?.kind==='check') controls.append(button('check','掷骰检定',()=>actions.fight(tip.id,{settle:true},null),e.busy))
  else if(e.book && (!sim?.ending || sim.endless)) controls.append(button('send','打烊',actions.send,e.busy||!sim))
  if(waitingGate(list)) controls.append(button('undo','撤回',actions.undo,e.busy))
  const open=button('open',e.book?'打开盘面':'游戏菜单',p.open)
  open.setAttribute('aria-haspopup','dialog')
  controls.append(open,tool('preferences','游戏设置','settings',()=>settings(e,actions)))
  const active=document.activeElement
  const focus=p.rail.contains(active)?active.id:null
  p.rail.classList.toggle('cg-pending',!!pending)
  p.rail.replaceChildren(p.summary,controls)
  if(focus) document.getElementById(focus)?.focus({preventScroll:true})
}
