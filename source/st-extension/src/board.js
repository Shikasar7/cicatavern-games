import {createSimBoard,previewSimFor} from '../../web/sim-board.js'
import {createLobby} from './lobby.js'
import {getPath} from '../../web/shared/vars.js'
import {momentGroup,MOMENT_GROUP} from '../../web/shared/vn.js'
import {combat} from './fight.js'
import {sheetFor,fieldedOf,fighterShown} from '../../web/game-play.js'
import {showRoll} from '../../web/game-play.js'

export function el(tag,attrs={},children=[]) {
  const node=document.createElement(tag)
  for (const [k,v] of Object.entries(attrs)) {
    if (v==null || v===false) continue
    if (k==='text') node.textContent=v
    else if (k==='html') {
      // 盘面组件仅以这个属性传静态图标，卡片内容只走文本节点。
      const doc=new DOMParser().parseFromString(v,'text/html')
      const svg=doc.body.firstElementChild
      if (svg?.localName==='svg' && !svg.querySelector('script,foreignObject'))
        node.append(document.importNode(svg,true))
    } else if (k.startsWith('on')) node.addEventListener(k.slice(2),v)
    else node.setAttribute(k,v===true?'':v)
  }
  for (const child of [].concat(children)) if (child) node.append(child)
  return node
}
const page=document.querySelector('.stage')
const box=document.querySelector('.composer-box')
let ctx,board,host,fights,lobby,media={},hub=false
function sexOf(state,name,depth=0) {
  if(!name || !state || typeof state!=='object' || Array.isArray(state) || depth>3) return ''
  const person=state[name]
  const gender=person?.性别??person?.gender??person?.sex
  if(typeof gender==='string' && gender.trim()) return gender.trim()
  for(const value of Object.values(state)) {
    const found=sexOf(value,name,depth+1)
    if(found) return found
  }
  return ''
}
function momentCg(kind,name) {
  const who=kind==='bond'?name:ctx.book.endings?.find(x=>x.name===name)?.who
  const choice=ctx.cover?.choices?.find(x=>x.who===who)
  const state=ctx.chat.path.at(-1)?.state
  const value=choice && getPath(state,choice.path)
  const sex=(Array.isArray(value)?value[0]:value)||sexOf(state,who)
  const group=momentGroup(media.cgs??[],kind,[sex?name+'·'+sex:'',name])
  if(!group) return null
  const video=group.pictures.find(p=>/\.(mp4|webm)$/i.test(p))
  const still=group.pictures.find(p=>p!==video)
  return {name:group.name.replace(MOMENT_GROUP,''),note:group.note,motion:group.motion,video,still,urls:video?[video]:group.pictures}
}
async function playCg(cg) {
  const dialog=el('dialog',{class:'dialog cg-still'})
  const body=el('section')
  for (const src of cg.urls) {
    const video=/\.(mp4|webm)$/i.test(src)
    body.append(el(video?'video':'img',{src,controls:video,autoplay:video&&!!cg.video,playsinline:true,style:'max-width:100%;max-height:72dvh'}))
  }
  dialog.append(el('h3',{text:cg.name}),body,el('p',{text:cg.note}),el('button',{class:'btn primary',text:'关闭',onclick:()=>dialog.close()}))
  document.body.append(dialog)
  dialog.showModal()
  await new Promise(resolve=>dialog.onclose=resolve)
  dialog.remove()
}
function update(snapshot) {
  const {chat,book,data,ops,generating,plots,moves}=structuredClone(snapshot)
  media=structuredClone(snapshot.assets)
  const gameBook=structuredClone(snapshot.gameBook)
  const sheet=gameBook && sheetFor(chat,gameBook,moves)
  const sources={card:data,gameBook,game:sheet?{sheet,fielded:fieldedOf(sheet).map(m=>m.name)}:null}
  const view=book?previewSimFor(chat,book,ops,sources):{}
  ctx={...view,plots,moves,gameBook,sources,media,rawBook:book,cover:data.extensions?.cicatavern?.cover,chat,ops,generating,time:view.preview?.ap<=0?'night':'day'}
  if(!book) hub=true
  page.hidden=hub
  lobby.update(ctx,hub)
  if(hub) return null
  if (board.isOpen()) board.refresh()
  else board.open()
  return structuredClone(board.notice())
}
function toggleHub() {
  if(!ctx?.rawBook || document.querySelector('dialog[open]')) return
  hub=!hub
  page.hidden=hub
  lobby.update(ctx,hub)
  host.view(hub)
  if(!hub) board.refresh()
}
function back() {
  if(fights?.close()) return true
  const dialog=[...document.querySelectorAll('dialog[open]')].at(-1)
  if (dialog) {dialog.close();return true}
  if(lobby.back()) return true
  if(hub && ctx.rawBook) {toggleHub();return true}
  if(hub) return false
  return board.back() && board.isOpen()
}
window.addEventListener('keydown',event=>{
  if(event.key!=='Escape') return
  event.preventDefault()
  event.stopImmediatePropagation()
  if (!back()) host.close()
},true)
window.cicaBoard={
  start() {
    host=window.cicaHost
    // 首次先露出场地和招牌；之后遵循玩家对「下一步」的展开选择。
    try {
      if (!localStorage.getItem('cica-games.plateReady')) {
        localStorage.setItem('cicatavern.simPlate','folded')
        localStorage.setItem('cica-games.plateReady','1')
      }
    } catch { /* 禁用本地存储时沿用盘面的默认布局。 */ }
    lobby=createLobby(el,host,playCg)
    fights=combat(el,host,()=>lobby.backdrop() || (ctx.rawBook?board.scene():''))
    board=createSimBoard({
      el,page,home:()=>box,toast:message=>host.toast(String(message)),job:()=>ctx?.generating,
      onStop:()=>host.stop(),getContext:()=>ctx,setOps:ops=>host.queue(structuredClone(ops)),
      onOpenDay:()=>host.send(),onOpenSettings:()=>host.settings(),faceFor:name=>media.sprites?.[name]??'',pictureFor:name=>media.images?.[name]??'',
      portraitFor:async name=>media.sprites?.[name]?{node:el('img',{src:media.sprites[name]}),release(){}}:null,
      momentCg,playCg,sound:()=>null,
      endingsSeen:async ()=>structuredClone(host.endings()),boutFor:(op,opt)=>fights.encounter(ctx,op,opt),
      fighterOf:name=>ctx?.gameBook?.level==='full'?fighterShown(ctx.gameBook,name):null,
      rollScene:(result,options)=>showRoll(el,result,null,null,options),
    })
    box.before(board.root)
    new MutationObserver(()=>{if(!hub && !board.isOpen() && !document.hidden) host.close()}).observe(board.root,{attributes:true,attributeFilter:['class']})
  },
  update,back,toggleHub,
  encounter(){
    const gate=ctx.chat.path.at(-1)?.gate
    if(gate?.kind!=='battle') return
    const fight=fights.encounter(ctx,null,{gate})
    if(fight.error) return host.toast(fight.error)
    fight.start()
  },
  pause() {
    fights?.close()
    for(const modal of document.querySelectorAll('dialog[open]')) modal.close()
    lobby.pause()
    if(ctx?.rawBook) {hub=false;host.view(false);board.hide()}
  },
}
