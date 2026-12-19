import {icon} from './art.js'
import {folio} from './folio.js'
import * as play from '../../web/game-play.js'
import {openBag} from '../../web/game-bag.js'
import {createSlab} from '../../web/game-slab.js'
import {raisesOn} from '../../web/game-raise.js'
import {partyBarFor} from '../../web/sim-board.js'
import {createSpriteLive} from '../../web/sprite-live.js'
import {speakerNames,splitLines,latestPlace,matchScene,sceneTime,withoutFolds,usedCgs,normalizePlace,placeKeys,heldGroup} from '../../web/shared/vn.js'
import {stageAt} from '../../web/shared/stage.js'
import {takePlotMark,sceneOf} from '../../web/shared/plot.js'
import {cleanOps,foldOps} from '../../web/shared/game/sheet.js'

export function createLobby(el,host,playCg) {
  const root=el('div',{class:'cg-lobby',hidden:true})
  document.body.append(root)
  let ctx,tip,slab,last,chosen='',cursor=0,scene,actors,revision=0
  const live=createSpriteLive({paused:()=>root.hidden||document.hidden})
  const btn=(text,onclick,extra={})=>el('button',{type:'button',text,onclick,...extra})
  const tag=(name,text,cls)=>el(name,{text,class:cls})
  const action=(symbol,text,fn,props={})=>{
    const b=btn('',fn,props)
    b.append(icon(symbol),tag('span',text))
    return b
  }
  function meter(symbol,label,value,max) {
    const amount=el('span',{class:'cg-amount'},[tag('b',String(value))])
    const row=el('div',{class:'cg-meter cg-'+symbol},[icon(symbol),tag('span',label),amount])
    if(Number.isFinite(max)&&max>0) {
      amount.append(tag('small',' / '+max))
      const bar=el('i',{'aria-hidden':'true'})
      bar.style.setProperty('--fill',Math.max(0,Math.min(100,100*value/max))+'%')
      row.append(bar)
    }
    return row
  }
  const face=name=>ctx.media.sprites?.[name]||ctx.media.foes?.[name]||ctx.media.images?.['头像·'+name]||''
  const sheet=()=>play.sheetFor(ctx.chat,ctx.gameBook,ctx.moves)
  const locked=()=>ctx.generating||!tip||tip.role!=='assistant'
  function configure(action) {
    if(!locked()) host.configure(tip.id,structuredClone(action))
  }
  function move(op) {
    if(locked()) return
    const list=op?foldOps([...ctx.moves,op]):ctx.moves.slice(0,-1)
    if(cleanOps(list).length!==list.length) return host.toast('操作过多或无效，请先提交这一轮')
    ctx.moves=list
    configure({moves:list})
  }
  function companion() {
    return slab??=createSlab({el,toast:host.toast,sound:()=>null,hidden:()=>root.hidden||locked(),
      context:()=>ctx.gameBook?{chat:ctx.chat,book:ctx.gameBook,play,sheet:sheet(),face,ops:ctx.moves}:null,
      addOp:move,undo:()=>move(),openBag:menu})
  }
  function menu(tab='self') {
    if(locked()) return
    openBag({el,present:folio(el,face,ctx.media.images),toast:host.toast,chat:ctx.chat,book:ctx.gameBook,play,tab,
      localScenes:ctx.media.scenes??[],queue:()=>ctx.moves,addOp:move,fill:host.fill,faceFor:face,
      slab:companion,itemPicture:name=>ctx.media.images?.[name]||'',
      partyBar:()=>ctx.rawBook?partyBarFor(ctx.chat,ctx.rawBook,ctx.sources):null,
      venue:ctx.book?.words?.venue,onClose:()=>{}})
  }
  function release() {
    revision++
    for(const canvas of root.querySelectorAll('canvas.vn-live')) live.release(canvas)
  }
  function portrait(src,name) {
    const stamp=revision
    const img=el('img',{src,alt:name})
    const layers=ctx.media.lives?.[src]
    if(layers) img.onload=async()=>{
      if(stamp!==revision) return
      const w=img.naturalWidth,h=img.naturalHeight
      const canvas=await live.picture(src,layers,{width:w,height:h,x:0,y:0,w,h},live.tracks(),{framed:true}).catch(()=>null)
      if(!canvas) return
      if(stamp!==revision || !img.isConnected) return live.release(canvas)
      canvas.setAttribute('aria-label',name)
      canvas.addEventListener('webglcontextlost',()=>canvas.replaceWith(img),{once:true})
      img.replaceWith(canvas)
    }
    return img
  }
  function theatre() {
    const {media,chat}=ctx
    const names=speakerNames({roster:media.roster??[]})
    const full=name=>media.roster?.find(p=>p.id===names.find(n=>n.name===name)?.id)?.name??name
    const reply=chat.path.findLast(n=>n.role==='assistant')
    const text=withoutFolds(takePlotMark(reply?.text).text)
      .replace(/<(initvar|UpdateVariable|script|style|details)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
      .replace(/```[\s\S]*?```|<[^>]*>|【(?:战斗|检定|CG)[|｜][^】]*】/gi,'').trim()
    const steps=splitLines(text,{names}).filter(s=>s.plain?.trim()).map(s=>({...s,type:'line'}))
    if(reply?.id!==last) {last=reply?.id;cursor=Math.max(0,steps.length-1);chosen=''}
    cursor=Math.min(cursor,Math.max(0,steps.length-1))
    const location=latestPlace(chat.path)
    const stage=el('section',{class:'cg-theatre','aria-label':'立绘舞台'})
    if(scene) stage.append(el('img',{class:'cg-land',src:scene.src,alt:''}))
    const immersive=()=>root.classList.contains('cg-focus')
    const focus=action('panels',immersive()?'显示菜单':'沉浸阅读',()=>{
      const on=root.classList.toggle('cg-focus')
      focus.lastChild.textContent=on?'显示菜单':'沉浸阅读'
      focus.setAttribute('aria-pressed',String(on))
    },{class:'cg-immersive','aria-pressed':String(immersive())})
    const tools=el('div',{class:'cg-tools'},[focus])
    if(location?.place) tools.append(el('span',{class:'cg-place'},[icon('pin'),tag('span',location.place)]))
    stage.append(tools)
    actors=el('div',{class:'cg-actors'})
    const lines=el('div',{class:'cg-lines','aria-live':'polite'})
    const draw=()=>{
      release()
      const state=stageAt(steps,cursor,{names,isActor:n=>Boolean(face(full(n)))})
      const who=chosen||full(state.speaker)
      const parts=chosen?[{name:chosen}]:state.members
      actors.replaceChildren(...parts.map(({name,expression})=>{
        const key=full(name),src=media.expressions?.[key]?.[expression]||face(key)
        return el('figure',{class:!who||who===key?'lit':''},[portrait(src,key)])
      }))
      const line=steps[cursor]
      const speech=/^([^\s：:“”]{1,12})[：:]\s*(?=[“「『"])/.exec(line?.plain??'')
      const story=tag('p',speech?line.plain.slice(speech[0].length):line?.plain||'','cg-prose')
      const heading=el('div',{class:'cg-speaker'},[tag('b',line?.speaker||speech?.[1]||'旁白')])
      if(steps.length>1) {
        const go=by=>{
          const dest=cursor+by
          if(dest<0 || dest>=steps.length) return
          cursor=dest
          chosen=''
          picker.value=''
          draw()
          const active=lines.querySelector(by>0?'.cg-next':'.cg-prev')
          const next=active.disabled?lines.querySelector('button:enabled'):active
          next.focus({preventScroll:true})
        }
        const turn=(key,label,by,disabled)=>{
          const button=btn('',()=>go(by),{class:by>0?'cg-next':'cg-prev',disabled,'aria-label':label,title:label})
          button.append(icon(key))
          return button
        }
        heading.append(el('div',{class:'cg-step'},[turn('left','上一句',-1,cursor===0),
          el('span',{},[tag('strong',String(cursor+1)),tag('span',' / '+steps.length)]),
          turn('right','下一句',1,cursor===steps.length-1)]))
      }
      lines.replaceChildren(heading,story)
    }
    stage.onkeydown=event=>{
      if(event.altKey || event.ctrlKey || event.metaKey || event.target.closest('select')) return
      const next=event.key==='ArrowLeft'?'.cg-prev':event.key==='ArrowRight'?'.cg-next':null
      if(!next) return
      event.preventDefault()
      event.stopPropagation()
      lines.querySelector(next)?.click()
    }
    const picker=el('select',{'aria-label':'立绘切换',class:'cg-pick'})
    const people=Object.keys(media.sprites??{})
    picker.append(new Option('跟随对白',''),...people.map(n=>new Option(n,n)))
    picker.value=chosen
    picker.onchange=()=>{chosen=picker.value;draw()}
    stage.append(actors,lines)
    if(people.length) tools.append(picker)
    draw()
    return stage
  }
  function script(story) {
    const plot=ctx.plots.find(p=>p.id===story.id)
    if(!plot) return null
    const scene=sceneOf(plot,story.progress.at)
    const mains=plot.scenes.filter(s=>!s.side)
    const number=mains.indexOf(scene)+1
    const section=el('section',{class:'cg-script'},[
      el('div',{class:'cg-volume'},[icon('chapter'),tag('span',plot.name),number?tag('small','第 '+number+' 幕'):null])
    ])
    const choose=(label,list,value,change)=>{
      const s=el('select',{'aria-label':label,disabled:locked()})
      for(const [id,name] of list) s.append(new Option(name,id))
      s.value=value
      s.onchange=()=>configure({story:change(s.value)})
      return s
    }
    if(ctx.plots.length>1) section.append(choose('切换剧本',ctx.plots.map(p=>[p.id,p.name]),plot.id,id=>({id})))
    const progress=el('div',{class:'cg-progress'},[
      tag('span',story.progress.ended?'已完结':story.paused?'已暂停':'本幕 '+story.progress.turns+' 轮')])
    if(scene?.points.length) {
      const ticks=scene.points.filter(pt=>story.progress.ticks.includes(pt.id))
      progress.append(tag('span','要点 '+ticks.length+' / '+scene.points.length),
        el('span',{class:'cg-points','aria-hidden':'true'},scene.points.map(pt=>el('i',{class:ticks.includes(pt)?'met':''}))))
    }
    section.append(tag('h2',scene?.title||'未命名场景'),progress)
    if(number && mains.length>1) {
      const track=el('div',{class:'cg-route'},[tag('span','主线 '+number+' / '+mains.length)])
      const line=el('i',{'aria-hidden':'true'})
      line.style.setProperty('--mark',100*(number-1)/(mains.length-1)+'%')
      track.append(line)
      section.append(track)
    }
    const pace=choose('推进速度',[-3,-2,-1,0,1,2,3].map(n=>[n,n?'节奏 '+(n>0?'+':'')+n:'标准节奏']),story.pace,v=>({pace:Number(v)}))
    section.append(el('div',{class:'cg-pair'},[action(story.paused?'resume':'pause',story.paused?'继续剧本':'暂停剧本',()=>configure({story:{paused:!story.paused}}),{disabled:locked()}),pace]))
    if(mains.length>1) {
      const chapters=el('nav',{class:'cg-chapters','aria-label':'跳转幕次'},mains.map((s,i)=>{
        const row=btn('',()=>{if(s.id!==scene?.id) configure({story:{at:s.id}})},{disabled:locked()})
        if(s.id===scene?.id) row.setAttribute('aria-current','step')
        row.append(tag('small',String(i+1)),tag('span',s.title),icon('right'))
        return row
      }))
      const index=el('details',{},[
        el('summary',{},[tag('span','跳转幕次'),tag('small','含剧透'),icon('right')]),chapters])
      index.ontoggle=()=>{
        if(!index.open) return
        const active=chapters.querySelector('[aria-current]')
        if(active) chapters.scrollTop=active.offsetTop-chapters.clientHeight/3
      }
      section.append(index)
    }
    return section
  }
  function album(art) {
    const gallery=el('dialog',{class:'dialog cg-gallery'})
    gallery.append(btn('返回',()=>gallery.close()),tag('h2','插画集'))
    const grid=el('div',{class:'cg-grid'})
    for(const cg of art) {
      const tile=btn('',()=>playCg({...cg,urls:cg.pictures}))
      const still=cg.pictures.find(u=>!/[.](webm|mp4)$/i.test(u))
      if(still) tile.append(el('img',{src:still,loading:'lazy',alt:''}))
      tile.append(tag('span',cg.name))
      grid.append(tile)
    }
    gallery.append(grid)
    gallery.onclose=()=>gallery.remove()
    document.body.append(gallery)
    gallery.showModal()
  }
  function update(snapshot,shown) {
    ctx=snapshot
    const {chat,media,gameBook}=ctx
    tip=chat.path.at(-1)
    root.dataset.turn=tip?.id??''
    const where=latestPlace(chat.path)
    scene=where && matchScene(where.place,media.scenes,sceneTime(where))
    root.hidden=!shown
    if(!shown) return pause()
    if(locked()) {slab?.close();document.querySelector('.game-bag[open]')?.close()}
    else slab?.refresh()
    const previous=root.querySelector('.cg-desk')
    const scroll=previous?.scrollTop??0
    const expanded=previous?.querySelector('details')?.open
    const side=el('aside',{class:'cg-desk'})
    if(gameBook) {
      const hero=sheet()
      const vitals=el('div',{class:'cg-vitals'},[
        meter('heart',gameBook.words?.life||'生命',hero.life,hero.maxLife)])
      if(gameBook.level==='full'||gameBook.bindings?.energy)
        vitals.append(meter('leaf',gameBook.energyName||'气力',hero.energy,hero.maxEnergy))
      side.append(vitals)
      const options=el('nav',{class:'cg-shortcuts','aria-label':'游戏功能'})
      for(const [key,name] of [['self','角色'],['bag','背包'],['party',gameBook.words?.party||'队伍'],['quests','任务']])
        options.append(action(key,name,()=>menu(key),{disabled:locked(),'data-sheet':key}))
      side.append(options)
      if(raisesOn(gameBook)) side.append(action('crystal',gameBook.growth?.slabName||'随身册',()=>companion().open(),{class:'cg-raise',disabled:locked()}))
      if(ctx.moves.length) side.append(btn('撤回 · '+play.opLabel(ctx.moves.at(-1))+'（'+ctx.moves.length+'）',()=>move(),{disabled:locked(),class:'cg-revert'}))
    }
    const story=chat.path.findLast(n=>n.role==='assistant')?.story
    if(story) side.append(script(story)??'')
    const art=(media.cgs??[]).filter(cg=>!heldGroup(cg))
    const marked=usedCgs([chat.path.findLast(n=>n.role==='assistant')?.text]).map(normalizePlace)
    for(const cg of art.filter(group=>placeKeys(group).some(key=>marked.includes(key))))
      side.append(btn('本幕插画 · '+cg.name,()=>playCg({...cg,urls:cg.pictures})))
    const foot=el('div',{class:'cg-foot'})
    if(art.length) foot.append(action('picture','插画集 '+art.length,()=>album(art)))
    foot.append(action('settings','图包与设置',host.settings))
    side.append(foot)
    if(expanded) side.querySelector('details')?.setAttribute('open','')
    root.replaceChildren(theatre(),side)
    side.scrollTop=scroll
  }
  function pause() {
    release()
    slab?.close()
    root.classList.remove('cg-focus')
    root.hidden=true
    root.replaceChildren()
  }
  function back() {
    if(root.classList.contains('cg-focus')) {
      root.querySelector('.cg-immersive').click()
      return true
    }
    if(!document.querySelector('.slab:not([hidden])')) return false
    slab.close()
    return true
  }
  return {update,pause,back,backdrop:()=>scene?.src}
}
