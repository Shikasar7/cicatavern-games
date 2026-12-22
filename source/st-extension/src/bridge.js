import {readArchive,saveArchive,mergeEndings} from './archive.js'
import {decorate,icon} from './art.js'
import {watchVariables} from './variable-view.js'
import {syncRemote} from './remote.js'
import {updateRow} from './update.js'
import {tourKey} from '../../web/sim-tour.js'
import {assets,bundle,importCard,upload,remove,remember} from './assets.js'
import {record,rows,pathOf} from './st-chat.js'
import {moneyShown} from '../../web/shared/sim/effects.js'
import {canResonate} from '../../web/shared/game/resonance.js'
import {cleanCover} from '../../web/shared/cover.js'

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
function picker(file) {
  file.type='file'
  file.id='cica-pack'
  file.accept='.zip'
  const pick=named('label','cg-file')
  const filename=element('span','选择本地卡包')
  const size=element('small','ZIP')
  file.addEventListener('change',()=>{
    const chosen=file.files[0]
    filename.textContent=chosen?.name||'选择本地卡包'
    size.textContent=chosen?(chosen.size/1048576).toFixed(1)+' MB':'ZIP'
  })
  pick.append(icon('folder'),filename,size,file)
  return pick
}
export function installImporter(context) {
  const label='导入 CicaTavern 整合包'
  const menu=named('div','list-group-item flex-container flexGap5')
  menu.id='cica-bundle'
  menu.append(named('div','fa-solid fa-box-open extensionsMenuExtensionButton'),element('span',label))
  menu.onclick=()=>openBundle(context)
  document.querySelector('#extensionsMenu')?.append(menu)
  const item=button('bundle-settings',label,menu.onclick)
  item.className='menu_button menu_button_icon interactable'
  document.querySelector('#extensions_settings')?.append(item,updateRow(context))
}
function openBundle(context) {
  if(document.querySelector('#cica-settings')) return
  const d=decorate(element('dialog'))
  d.id='cica-settings'
  d.className='cg-bundle'
  d.setAttribute('aria-label','导入 CicaTavern 整合包')
  const header=element('header'),title=element('div')
  title.append(element('strong','导入整合包'),element('small','CicaTavern 游戏'))
  header.append(title,tool('close','关闭','close',()=>d.close()))
  const body=element('section'),foot=element('footer')
  const file=element('input'),target=named('select','cg-mode')
  target.id='cica-target'
  target.setAttribute('aria-label','导入到')
  const info=element('h3','原版卡包 · 无需解压')
  const summary=element('p','从 ZIP 一次导入角色卡、头像、立绘与场景。')
  const status=element('p'),meter=element('progress')
  status.id='cica-progress'
  status.setAttribute('role','status')
  const send=button('import','导入角色卡与配图',run,true)
  const pause=button('cancel','暂停',()=>control?.abort())
  const done=button('done','完成',()=>d.close())
  const open=button('play','打开角色卡',async()=>{
    const ctx=context()
    const index=ctx.characters.findIndex(c=>c.avatar===target.value)
    if(index<0) {status.textContent='请刷新酒馆后从角色列表打开 '+target.value;return}
    d.close()
    if(ctx.groupId!=null || String(index)!==String(ctx.characterId)) await ctx.selectCharacterById(index)
  })
  let parsed,control
  function buttons() {
    file.disabled=target.disabled=!!control
    foot.hidden=open.hidden
    pause.hidden=!control
    send.hidden=!!control || !open.hidden
    send.disabled=!parsed
    send.textContent=target.value?'只导入配图 · 保留原卡':'导入角色卡与配图'
  }
  function addCard(avatar) {
    target.add(new Option('补图至 · '+avatar,avatar))
  }
  target.onchange=()=>{open.hidden=true;status.textContent='';meter.hidden=true;buttons()}
  file.onchange=async()=>{
    const zip=file.files[0]
    parsed=null
    target.replaceChildren()
    target.hidden=meter.hidden=open.hidden=true
    buttons()
    info.textContent='原版卡包 · 无需解压'
    status.textContent=''
    summary.textContent=zip?'正在读取清单…':'请选择 CicaTavern 卡包 ZIP'
    if(!zip) return
    try {
      const result=await bundle(zip)
      if(file.files[0]!==zip) return
      const {manifest,files}=result
      const name=String(manifest.name||'').trim()
      const matches=context().characters.filter(c=>name && c.name===name)
      for(const c of matches) addCard(c.avatar)
      target.add(new Option('新建角色卡 · 不覆盖已有角色',''))
      if(matches.length!==1) target.value=''
      target.hidden=!matches.length
      info.textContent=name||result.card.name
      const faces=Object.keys(manifest.images??{}).filter(k=>/^(头像|face)·/.test(k)&&!k.endsWith('·动')).length
      summary.textContent=[files.size+' 项素材',faces&&faces+' 张头像',manifest.roster?.length&&manifest.roster.length+' 位角色',manifest.scenes?.length&&manifest.scenes.length+' 个场景'].filter(Boolean).join('  ·  ')
      parsed=result
      buttons()
    } catch(err) {
      if(file.files[0]===zip) summary.textContent='无法读取整合包：'+err.message
    }
  }
  async function run() {
    if(!parsed||control) return
    const ctx=context(),zip=file.files[0]
    const creating=!target.value
    if(creating && document.querySelector('#stop_but')?.offsetWidth) {status.textContent='请在生成结束后导入新卡';return}
    control=new AbortController()
    buttons()
    meter.hidden=false
    meter.removeAttribute('value')
    status.textContent=creating?'正在导入角色卡…':'正在准备配图…'
    try {
      if(creating) {
        const avatar=await importCard(ctx,zip,parsed)
        addCard(avatar)
        target.value=avatar
        target.hidden=false
        await ctx.getCharacters()
      }
      const cardId=target.value
      if(!context().characters.some(c=>c.avatar===cardId)) throw Error('请刷新角色列表后为 '+cardId+' 补图')
      ctx.extensionSettings.cica??={}
      const result=await upload({ctx,cardId},zip,parsed.parts,control.signal,(n,total,skipped)=>{
        meter.max=total
        meter.value=n
        status.textContent='正在导入配图  '+n+' / '+total+' · 已有 '+skipped
      },parsed)
      if(control.signal.aborted) {status.textContent='已暂停 · 选择此卡继续补图即可';return}
      meter.hidden=true
      status.textContent='已完成 · '+cardId+' · 新增 '+result.sent+' 项，已有 '+result.skipped+' 项'
      open.hidden=false
      if(panel?.e.cardId===cardId) panel.update()
    } catch(err) {status.textContent='未完成：'+err.message}
    finally {control=null;buttons()}
  }
  target.hidden=meter.hidden=open.hidden=true
  buttons()
  body.append(info,picker(file),summary,target,send,pause,meter,status)
  foot.append(open,done)
  d.append(header,body,foot)
  d.onclose=()=>{control?.abort();d.remove()}
  document.body.append(d)
  d.showModal()
  d.focus({preventScroll:true})
}
function archivePicker(e,d) {
  const section=element('div')
  const file=element('input'),pick=named('label','cg-file')
  file.type='file'
  file.id='cica-archive'
  file.accept='.tavernchat,.json'
  const caption=element('span','选择对话包或剧情存档')
  pick.append(icon('folder'),caption,element('small','CHAT / JSON'),file)
  const status=element('p')
  status.id='cica-archive-info'
  status.setAttribute('role','status')
  const branch=named('select','cg-mode')
  branch.setAttribute('aria-label','选择存档分支')
  branch.id='cica-branch'
  let parsed,saved
  const current=()=>{
    const ctx=SillyTavern.getContext()
    return ctx.characters[ctx.characterId]?.avatar===e.cardId && ctx.groupId==null && !document.querySelector('#stop_but')?.offsetWidth
  }
  const go=button('migrate','导入为新聊天',async()=>{
    if(!current()) {status.textContent='请在当前角色生成结束后操作';return}
    if(saved) {
      d.close()
      if(panel?.dialog.open) panel.close()
      await e.ctx.openCharacterChat(saved.fileName)
      return
    }
    if(!parsed) return
    if(parsed.endings) {
      status.textContent='已合并 · 新增 '+mergeEndings(e,parsed)+' 项，已有记录保留'
      go.hidden=true
      panel?.update()
      return
    }
    file.disabled=branch.disabled=go.disabled=true
    status.textContent='正在创建新聊天…'
    try {
      saved=await saveArchive(parsed,branch.selectedIndex,e,n=>{status.textContent='正在保存第 '+n+' 张聊天插图…'})
      status.textContent='已另存 '+saved.count+' 条消息'+(saved.missing?' · 原包缺少 '+saved.missing+' 张配图':'')
      go.textContent='打开导入的聊天'
    } catch(err) {status.textContent='未完成：'+err.message}
    finally {file.disabled=go.disabled=false;branch.disabled=!!saved}
  })
  go.hidden=branch.hidden=true
  file.onchange=async()=>{
    const source=file.files[0]
    parsed=saved=null
    go.hidden=branch.hidden=true
    go.textContent='导入为新聊天'
    branch.disabled=false
    branch.replaceChildren()
    caption.textContent=source?.name||'选择对话包或剧情存档'
    status.textContent=''
    if(!source) return
    try {
      const data=await readArchive(source)
      if(file.files[0]!==source) return
      if(data.name&&data.name!==e.data.name) throw Error('这是「'+data.name+'」的存档，请先打开对应的角色卡')
      if(data.endings) {
        parsed=data
        status.textContent=(data.kind==='plot'?'剧本':'经营')+'图鉴 · '+data.endings.length+' 项 → '+e.data.name
        go.textContent='合并到当前角色图鉴'
        go.hidden=false
        return
      }
      for(const [i,end] of data.ends.entries()) branch.add(new Option((i?'分支 '+i:'当前路线')+' · '+String(end.text).slice(0,32),String(i)))
      parsed=data
      status.textContent=(data.story?'前情摘要与近期对话':'对话包')+' · '+(data.title||e.data.name)+' · 不覆盖当前聊天'
      branch.hidden=data.ends.length<2
      go.hidden=false
      go.scrollIntoView({block:'nearest'})
    } catch(err) {if(file.files[0]===source) status.textContent='无法读取：'+err.message}
  }
  section.append(element('h3','迁移存档'),pick,branch,status,go)
  return section
}
function settings(e,actions,auto=null) {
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
    return input
  }
  option(body,'在这张卡启用',!prefs.disabled?.[e.cardId],on=>{
    prefs.disabled??={}
    prefs.disabled[e.cardId]=!on
    d.close()
    actions.refresh()
  })
  if(e.gameBook && canResonate(e.gameBook)) {
    const locked=()=>e.busy || rows(e.chat).at(-1)?.m.is_user ||
      e.meta.queue.moves?.some(m=>m.op==='partner'||m.op==='resonance') || panel?.board?.battlePending()
    const toggle=option(body,'契约共鸣（仅这张卡）',e.gameBook.resonanceEnabled,on=>{
      if(locked() || panel?.e!==e) {toggle.checked=e.gameBook.resonanceEnabled;return}
      prefs.resonance??={}
      prefs.resonance[e.cardId]=on
      e.gameBook.resonanceEnabled=on
      panel.update()
    })
    toggle.dataset.cica='resonance'
    toggle.disabled=!!locked()
    body.append(element('small',toggle.disabled?'请先完成本轮战斗或操作再切换。':'每场战斗全队限用一次。关闭后保留练习进度和画册。'))
  }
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
  const pick=picker(file)
  file.onchange=()=>{
    start.disabled=!file.files.length||!parts.size
    progress.textContent=''
    meter.hidden=true
  }
  const count=element('small')
  const groupTitle=element('h3','图片与立绘')
  groupTitle.append(count)
  const categories=named('div','cg-categories')
  body.append(groupTitle)
  const ct=e.data?.extensions?.cicatavern
  const remote=button('remote','下载或更新配图',()=>run(false,true))
  const movies=element('input')
  movies.type='checkbox'
  if(ct?.asset_manifest_url && ct.asset_bindings?.version===1) {
    const label=element('label')
    label.append(movies,' 同时下载动态 CG（不勾选时使用静图）')
    body.append(remote,label,element('p','下载后保存在当前酒馆。暂停后可继续。下方也可手动导入 ZIP。'))
  }
  body.append(pick,categories)
  const parts=new Set(['images','foes','skills',...(!e.book?['sprites','cgs']:[])])
  for(const [label,group] of [['界面图与头像',['images','foes','skills']],['CG',['cgs']],['立绘',['sprites']]]) {
    option(categories,label,parts.has(group[0]),yes=>{for(const k of group) yes?parts.add(k):parts.delete(k);start.disabled=!file.files.length||!parts.size})
  }
  const mode=named('select','cg-mode')
  mode.setAttribute('aria-label','立绘与场景导入方式')
  mode.append(new Option('仅静态立绘','still'),new Option('静态立绘 + 动态效果 + 场景','live'))
  mode.value=e.book?'still':'live'
  const help=element('p')
  help.id='cica-mode-help'
  help.setAttribute('aria-live','polite')
  mode.setAttribute('aria-describedby',help.id)
  function explainMode() {
    help.textContent=!parts.has('sprites')?'勾选「立绘」后，可选择立绘和场景的导入范围。':
      mode.value==='live'?'已包含静态立绘，只需导入一次。':'想要动态效果和场景？直接选第二项，无需先导入静态立绘。'
  }
  categories.addEventListener('change',explainMode)
  mode.onchange=explainMode
  explainMode()
  body.append(mode,help)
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
    const n=Object.keys(prefs.assets?.[e.cardId]?.files??{}).filter(k=>!k.startsWith('pending/')&&!k.startsWith('retired/')).length
    count.textContent=n?'已导入 '+n+' 项':'尚未导入'
    drop.hidden=!Object.keys(prefs.assets?.[e.cardId]?.files??{}).length
    remote.disabled=movies.disabled=!!control
    drop.disabled=!!control
    cancel.hidden=!control
    start.hidden=!!control
    start.disabled=!file.files.length||!parts.size
    mode.disabled=file.disabled=!!control
    for (const input of categories.querySelectorAll('input')) input.disabled=!!control
    done.disabled=!!control
  }
  async function run(deleting,online=false,agreed=false) {
    if(control) return
    if(!deleting && !online && !file.files.length) {progress.textContent='请先选择卡包';return}
    control=new AbortController()
    status()
    progress.textContent=deleting?'正在删除…':'读取中…'
    if(online) progress.scrollIntoView({block:'nearest'})
    meter.hidden=false
    meter.removeAttribute('value')
    const tick=(n,total,skipped,phase,received,size)=>{
      meter.max=total
      meter.value=n
      progress.textContent=phase==='local'?'正在核对本地卡包 '+n+' / '+total:n+'/'+total+' · 跳过 '+skipped+
        (size?' · '+(received/1048576).toFixed(1)+' / '+(size/1048576).toFixed(1)+' MiB':'')
    }
    try {
      if(deleting) await remove(e,tick,control.signal)
      else if(online) {
        const ask=async (message,action)=>{
          // 刚在打开这张卡时同意过连接素材站，不再问第二遍；下载量照常确认。
          if(agreed) {agreed=false;return true}
          if(!e.ctx.callGenericPopup) return confirm(message)
          const box=element('div')
          box.className='cica-media-confirm'
          box.append(element('h3',e.data.name+' · '+action),element('p',message))
          const result=await e.ctx.callGenericPopup(box,e.ctx.POPUP_TYPE.CONFIRM,'',{okButton:action,cancelButton:'暂不下载'})
          return result===e.ctx.POPUP_RESULT.AFFIRMATIVE
        }
        const ok=await syncRemote(e,movies.checked,control.signal,tick,ask)
        if(!ok) {progress.textContent='已取消';meter.hidden=true;return}
      }
      else await upload(e,file.files[0],[...parts,...(parts.has('sprites')&&mode.value==='live'?['live','scenes']:[])],control.signal,tick)
      progress.textContent+=(control.signal.aborted?' · 已暂停':deleting?' · 已删除':' · 已完成')
    } catch(err) {
      progress.textContent=control.signal.aborted?'已暂停，可继续下载':'未完成：'+err.message+(online?'。请检查素材站连接和跨域设置。':'')
    }
    finally { control=null; status(); panel?.update() }
  }
  status()
  body.append(start,cancel,meter,progress,archivePicker(e,d))
  const foot=element('footer')
  foot.append(drop,done)
  d.append(foot)
  document.body.append(d)
  d.onclose=()=>{control?.abort();d.remove()}
  d.showModal()
  d.focus({preventScroll:true})
  if(auto) {
    movies.checked=auto.video
    void run(false,true,true)
  }
}
// 只有单张 PNG 时，配图在作者的素材站。ST 没有「导入完成」的事件，所以第一次打开这张卡时问一次，之后不再问。
let asking=false
export async function offerArt(e) {
  const ct=e.data?.extensions?.cicatavern
  const {ctx}=e
  const source=ct?.asset_manifest_url
  const prefs=ctx.extensionSettings.cica??={}
  const wanted=()=>panel?.e===e && !Object.keys(prefs.assets?.[e.cardId]?.files??{}).length && prefs.artAsked?.[e.cardId]!==source
  if(asking || !source || ct.asset_bindings?.version!==1 || !globalThis.crypto?.subtle || !ctx.callGenericPopup || !wanted()) return
  let host
  try {host=new URL(source).host} catch {return}
  asking=true
  try {
    // 让 ST 自己的询问（内嵌世界书、正则、标签）先走完
    do await new Promise(ok=>setTimeout(ok,700))
    while(panel?.e===e && document.querySelector('dialog[open]'))
    if(!wanted()) return
    const video=(ct.asset_bindings.cgs??[]).some(cg=>cg.pictures?.some(name=>/[.]mp4$/i.test(name)))
    const box=element('div')
    box.className='cica-media-confirm'
    box.append(element('h3',e.data.name+' · 现在下载配图吗？'),
      element('p','立绘、场景这些图不在卡里，放在 '+host+'。选了下载会连接这个网站，先告诉你有多大，再开始下。以后也能在「游戏设置 → 图片与立绘」里下载。'))
    const answer=await ctx.callGenericPopup(box,ctx.POPUP_TYPE.CONFIRM,'',{okButton:video?'下载静图':'下载',cancelButton:'以后再说',
      customButtons:video?[{text:'含动态 CG',result:2}]:null})
    prefs.artAsked??={}
    prefs.artAsked[e.cardId]=source
    ctx.saveSettingsDebounced()
    if((answer===ctx.POPUP_RESULT.AFFIRMATIVE || answer===2) && panel?.e===e) panel.settings({video:answer===2})
  } finally {asking=false}
}
/** 故事还没开始：只有开场白，而这张卡有开场页。 */
export function atOpening(e) {
  const list=rows(e.chat)
  return list.length===1 && !list[0].m.is_user && !record(list[0].m)?.imported && !!cleanCover(e.data?.extensions?.cicatavern?.cover)
}
// 新聊天第一次打开时把开场页摆出来，等配图的询问和别的窗口都关了再说。玩家自己先开了盘面就不打断。→ 摆了没有
export async function offerOpening(e) {
  const due=()=>panel?.e===e && !e.busy && !e.meta.opened && atOpening(e)
  if(e.offering || !due()) return false
  e.offering=true
  try {
    do await new Promise(ok=>setTimeout(ok,700))
    while(due() && (asking || document.querySelector('dialog[open]')))
    if(!due()) return false
    panel.begin()
    return true
  } finally {e.offering=false}
}
export function forgetArt(ctx,avatar) {
  // 删掉再导入同名卡，算新的一张：引导也重新来一遍
  if(avatar) try {localStorage.removeItem(tourKey(avatar))} catch { /* 禁用本地存储 */ }
  const asked=ctx.extensionSettings.cica?.artAsked
  if(!asked?.[avatar]) return
  delete asked[avatar]
  ctx.saveSettingsDebounced()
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
  const p={e,bar,rail,note,dialog,summary,frame,report:null,notice:null,opening:false}
  p.appearance=()=>{
    const id=backdrop(e)
    bar.dataset.backdrop=dialog.dataset.backdrop=id
    if(p.board) frame.contentDocument.documentElement.dataset.backdrop=id
  }
  p.appearance()
  function close() {
    if (!dialog.open) return
    dialog.close()
    p.opening=false
    p.board?.pause()
    if (history.state?.cicaFrame===token) history.back()
  }
  p.close=close
  p.settings=auto=>settings(e,actions,auto)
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
    document.querySelector('#cica-settings:not(.cg-bundle)')?.close()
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
  // 开场页上只留窗口本身的按钮
  function title(text) {
    if(text) subtitle.textContent=text
    else if(subtitle.textContent==='开场') subtitle.textContent=e.book?'经营盘面':'游戏厅'
    const hub=header.querySelector('#cica-hub')
    if(hub) hub.hidden=!!text
  }
  dialog.append(header,frame)
  function update() {
    if(!dialog.open || !p.board) return
    if(p.opening && !atOpening(e)) p.opening=false
    const first=rows(e.chat)[0]?.m
    title(p.opening?'开场':'')
    const list=rows(e.chat)
    if (waitingGate(list)) list.splice(list.findLastIndex(x=>!x.m.is_user)+1)
    const chat={id:e.meta.seed,cardId:e.cardId,path:pathOf(list).map(({id,role,text,state,sim,sheet,gate,battle,story,check,wear,artStyle})=>({id,role,text,state,sim,game:sheet,gate,battle,story,check,wear,artStyle}))}
    p.notice=p.board.update(structuredClone({chat,opening:p.opening?{picked:first.swipe_id??0,texts:first.swipes?.length?first.swipes:[first.mes],avatar:'/characters/'+encodeURIComponent(e.cardId)}:null,book:e.book,plots:e.plots,moves:e.meta.queue.moves??[],gameBook:e.gameBook,data:e.data,assets:assets(e),plotEndings:e.ctx.extensionSettings.cica?.plotEndings?.[e.cardId],
      ops:e.meta.queue.ops.filter(op=>op.op!=='open_day'),generating:e.busy||!!list.at(-1)?.m.is_user}))
    if(p.notice?.waiting) summary.title=p.notice.title
  }
  p.update=update
  p.begin=()=>{
    e.meta.opened=true
    p.opening=true
    show()
  }
  p.open=(fight=false)=>{
    e.meta.opened=true
    p.opening=false
    show()
    if(fight===true) {
      if(p.board) p.board.encounter()
      else p.requestFight=true
    }
  }
  function show() {
    if(!dialog.open) {
      dialog.showModal()
      dialog.focus({preventScroll:true})
      history.pushState({cicaFrame:token},'')
    }
    update()
  }
  frame.onload=()=>{
    if (panel!==p) return
    const child=frame.contentWindow
    child.cicaHost={...actions,close,begin:close,board:()=>p.open(),settings:()=>settings(e,actions),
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
  if(atOpening(e)) controls.append(button('opening','选开场',p.begin,e.busy))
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
