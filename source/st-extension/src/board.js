import {createSimBoard,previewSimFor} from '../../web/sim-board.js'
import {TOUR_LATER} from '../../web/sim-tour.js'
import {createLobby} from './lobby.js'
import {createOpening} from './opening.js'
import {createSpriteLive} from '../../web/sprite-live.js'
import {playCg as playOriginal} from '../../web/game-look.js'
import {illustrate} from './collection.js'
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
let ctx,board,host,fights,lobby,opening,media={},hub=false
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
// 经营人物页、画册、舞台共享同一组图层与资源回收机制。
const live=createSpriteLive()
const motionOn=()=>live.mode()!=='off'
function portrait(src,name) {
  if(!src) return null
  const layers=media.lives?.[src]
  const node=el('img',{alt:name})
  let canvas,closed=false
  if(layers && motionOn()) {
    node.classList.add('breathing')
    node.onload=async()=>{
      node.onload=null
      if(closed || live.mode()!=='gl') return
      const w=node.naturalWidth,h=node.naturalHeight
      const picture=await live.picture(src,layers,{width:w,height:h,x:0,y:0,w,h},live.tracks(),{framed:true}).catch(()=>null)
      if(!picture) return
      if(closed || !node.isConnected) return live.release(picture)
      canvas=picture
      canvas.classList.add(...[...node.classList].filter(c=>c!=='breathing'))
      canvas.setAttribute('aria-label',name)
      canvas.addEventListener('webglcontextlost',()=>{if(!closed) picture.replaceWith(node)},{once:true})
      node.replaceWith(canvas)
    }
  }
  node.src=src
  return {node,release(){closed=true;node.onload=null;if(canvas) live.release(canvas)}}
}

// 图层立绘逐张播放，避免整套表情与换装同时占用 WebGL 上下文。
async function playCg(cg,options) {
  if(!cg.urls.some(src=>media.lives?.[src])) return playOriginal(cg,options)
  const dialog=el('dialog',{class:'dialog cg-still'})
  const body=el('section')
  const count=el('span')
  let index=0,figure
  const show=by=>{
    figure?.release()
    index=(index+by+cg.urls.length)%cg.urls.length
    figure=portrait(cg.urls[index],cg.name)
    body.replaceChildren(figure.node)
    count.textContent=(index+1)+' / '+cg.urls.length
  }
  const controls=el('footer')
  if(cg.urls.length>1) controls.append(el('button',{class:'btn',text:'上一张',onclick:()=>show(-1)}),count,el('button',{class:'btn',text:'下一张',onclick:()=>show(1)}))
  controls.append(el('button',{class:'btn primary',text:'关闭',onclick:()=>dialog.close()}))
  dialog.append(el('h3',{text:cg.name}),body,controls)
  document.body.append(dialog)
  dialog.showModal()
  show(0)
  await new Promise(resolve=>dialog.onclose=resolve)
  figure.release()
  dialog.remove()
}
function closeModal(dialog) {
  if(dialog.matches('.cg-player')) dialog.dispatchEvent(new Event('cancel',{cancelable:true}))
  else dialog.close()
}
function update(snapshot) {
  const {chat,book,data,ops,generating,plots,moves}=structuredClone(snapshot)
  media=structuredClone(snapshot.assets)
  illustrate(media,chat.path)
  const gameBook=structuredClone(snapshot.gameBook)
  const sheet=gameBook && sheetFor(chat,gameBook,moves)
  const sources={card:data,gameBook,game:sheet?{sheet,fielded:fieldedOf(sheet).map(m=>m.name)}:null}
  const view=book?previewSimFor(chat,book,ops,sources):{}
  ctx={...view,plotEndings:snapshot.plotEndings,plots,moves,gameBook,sources,media,rawBook:book,cover:data.extensions?.cicatavern?.cover,chat,ops,generating,time:view.preview?.ap<=0?'night':'day'}
  if(!book) hub=true
  opening.update(ctx,snapshot.opening&&{...snapshot.opening,motion:motionOn()})
  if(opening.open) {
    page.hidden=true
    lobby.update(ctx,false)
    return null
  }
  page.hidden=hub
  lobby.update(ctx,hub)
  if(hub) return null
  if (board.isOpen()) board.refresh()
  else board.open()
  return structuredClone(board.notice())
}
function toggleHub() {
  if(!ctx?.rawBook || opening.open || document.querySelector('dialog[open]')) return
  hub=!hub
  page.hidden=hub
  lobby.update(ctx,hub)
  host.view(hub)
  if(!hub) board.refresh()
}
function back() {
  const dialog=[...document.querySelectorAll('dialog[open]')].at(-1)
  if (dialog?.matches('.cg-player')) {closeModal(dialog);return true}
  if(fights?.close()) return true
  if (dialog) {closeModal(dialog);return true}
  if(opening.open) return false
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
    lobby=createLobby(el,host,playCg,portrait)
    opening=createOpening(el,host)
    fights=combat(el,host,()=>lobby.backdrop() || (ctx.rawBook?board.scene():''))
    board=createSimBoard({
      el,page,home:()=>box,toast:message=>host.toast(String(message)),job:()=>ctx?.generating,
      onStop:()=>host.stop(),getContext:()=>ctx,setOps:ops=>host.queue(structuredClone(ops)),
      onOpenDay:closing=>host.send(closing?.heartId),onOpenSettings:()=>host.settings(),faceFor:name=>media.sprites?.[name]??'',pictureFor:name=>media.images?.[name]??'',
      livesOn:motionOn,portraitFor:name=>portrait(media.sprites?.[name],name),
      momentCg,playCg,sound:()=>null,
      endingsSeen:async ()=>structuredClone(host.endings()),boutFor:(op,opt)=>fights.encounter(ctx,op,opt),
      fighterOf:name=>ctx?.gameBook?.level==='full'?fighterShown(ctx.gameBook,name):null,
      rollScene:(result,options)=>showRoll(el,result,null,null,options),
    })
    box.before(board.root)
    new MutationObserver(()=>{if(!hub && !opening.open && !board.isOpen() && !document.hidden) host.close()}).observe(board.root,{attributes:true,attributeFilter:['class']})
  },
  update,back,toggleHub,
  battlePending(){return fights?.pending(ctx?.chat.path.at(-1)?.id)},
  encounter(){
    const gate=ctx.chat.path.at(-1)?.gate
    if(gate?.kind!=='battle') return
    const fight=fights.encounter(ctx,null,{gate})
    if(fight.error) return host.toast(fight.error)
    fight.start()
  },
  pause() {
    fights?.close()
    // 引导没看完就收起盘面，不算看过，下次再开还会出来
    for(const modal of document.querySelectorAll('dialog[open]')) modal.matches('.sim-tour')?modal.close(TOUR_LATER):closeModal(modal)
    lobby.pause()
    if(ctx?.rawBook) {hub=false;host.view(false);board.hide()}
  },
}
