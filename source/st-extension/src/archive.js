import {engine,object,write,key} from './st-chat.js'
import {cleanPlot,cleanPace,fitProgress,progressOn} from '../../web/shared/plot.js'
import {savePicture,discardPicture,remember} from './assets.js'
import {sheetOf} from '../../web/shared/game/sheet.js'
import {resolveSimBook,simStateOf} from '../../web/shared/sim/engine.js'
import {hasSheet} from './rules.js'

const MAGIC='AGENT-TAVERN-CHAT 1\n'
const MB=1024*1024
const text=value=>typeof value==='string'?value:''
const date=value=>Number.isFinite(Date.parse(value))?new Date(value).toISOString():new Date().toISOString()

// 与原版 activePath 保持一致；其他分支只在玩家选中时单独展开。
function tree(chat) {
  const nodes=new Map(),kids=new Map()
  for(const [id,n] of Object.entries(chat?.nodes??{})) {
    if(!object(n)||(n.id??id)!==id||!['user','assistant'].includes(n.role)) throw Error('损坏的对话节点')
    nodes.set(id,{...n,id})
    if(!kids.has(n.parent)) kids.set(n.parent,[])
    kids.get(n.parent).push(id)
  }
  const root=nodes.get('root')
  if(!root||root.parent||root.role!=='assistant') throw Error('没有有效的开场白')
  const complete=new Set(['root'])
  for(const id of nodes.keys()) {
    const chain=new Set()
    let at=id
    while(!complete.has(at)) {
      if(!nodes.has(at)||chain.has(at)) throw Error('对话树不完整或存在循环')
      chain.add(at)
      at=nodes.get(at).parent
    }
    for(const step of chain) complete.add(step)
  }
  let active=root
  while(!active.cut) {
    const list=(kids.get(active.id)??[]).map(id=>nodes.get(id))
    const next=list.find(n=>n.id===active.sel)??list.filter(n=>!n.ahead).sort((a,b)=>text(a.createdAt).localeCompare(text(b.createdAt))).at(-1)
    if(!next) break
    active=next
  }
  const ends=[active,...Array.from(nodes.values()).filter(n=>n!==active&&!n.ahead&&!kids.has(n.id))]
  return {ends,path(index){
    const rows=[]
    for(let n=ends[index];n;n=nodes.get(n.parent)) rows.push(n)
    return rows.reverse().filter((n,i,list)=>!n.deleted&&!n.hidden&&!(n.role==='user'&&list[i+1]?.hidden))
  }}
}

function endingBook(raw,kind) {
  if(!object(raw)) throw Error('图鉴格式无效')
  const rows=[]
  const add=(entries,plot)=>{
    if(!object(entries)) throw Error('图鉴条目无效')
    for(const [id,entry] of Object.entries(entries)) {
      if(!id||!object(entry)||!Number.isFinite(Date.parse(entry.at))) throw Error('结局记录不完整')
      rows.push({plot,id,entry:{at:date(entry.at),name:text(entry.name),title:text(entry.title),kind:text(entry.kind)}})
    }
  }
  if(kind==='plot') for(const [plot,entries] of Object.entries(raw)) add(entries,plot)
  else add(raw,null)
  return {endings:rows,kind}
}
export function mergeEndings(e,data) {
  const prefs=e.ctx.extensionSettings.cica??={}
  const target=data.kind==='plot'?'plotEndings':'endings'
  const table=prefs[target]??={}
  const book=table[e.cardId]??={}
  let added=0
  for(const {plot,id,entry} of data.endings) {
    if(plot && !Object.hasOwn(book,plot)) Object.defineProperty(book,plot,{value:{},enumerable:true,configurable:true,writable:true})
    const seen=plot?book[plot]:book
    if(!Object.hasOwn(seen,id)) {
      Object.defineProperty(seen,id,{value:entry,enumerable:true,configurable:true,writable:true})
      added++
    }
  }
  e.ctx.saveSettingsDebounced()
  return added
}
export async function readArchive(file) {
  const head=await file.slice(0,96).text()
  let offset=0,end=file.size
  if(head.startsWith(MAGIC)) {
    const line=head.indexOf('\n',MAGIC.length)
    const size=head.slice(MAGIC.length,line)
    if(line<0||!/^\d+$/.test(size)) throw Error('对话包头损坏')
    offset=line+1
    end=offset+Number(size)
  }
  if(end>file.size||end-offset>128*MB) throw Error('对话数据不完整或头部超过 128 MB')
  const raw=JSON.parse(await file.slice(offset,end).text())
  if(file.name==='sim-endings.json') return endingBook(raw,'sim')
  if(file.name==='plot-endings.json') return endingBook(raw,'plot')
  if(raw.version!==1) throw Error('只支持 v1 格式的对话包或剧情存档')
  if(raw.format==='agent-tavern-story') {
    if(!text(raw.summary).trim()||!Array.isArray(raw.recent)||raw.recent.at(-1)?.role!=='assistant') throw Error('存档缺少摘要或末轮叙述')
    const rows=[{role:'assistant',text:'【前情提要】\n'+raw.summary},...raw.recent.map(n=>({role:n.role,text:n.text}))]
    if(rows.some(n=>typeof n.text!=='string'||!['user','assistant'].includes(n.role))) throw Error('存档消息无效')
    Object.assign(rows.at(-1),{state:raw.state,game:raw.game,sim:raw.sim,plot:raw.plot?.progress})
    return {name:raw.card,user:raw.user,plot:raw.plot,title:raw.title,memory:raw.memory,story:true,
      ends:[rows.at(-1)],path:()=>rows.map((n,i)=>({...n,id:'recent-'+i}))}
  }
  if(raw.format!=='agent-tavern-chat') throw Error('请选 .tavernchat 对话包或剧情存档 JSON')
  const source=raw.chat
  const branches=tree(source)
  const images=new Map()
  for(const item of raw.media??[]) {
    const {file:name,offset:start,length}=item
    if(!/^[\w-]{1,64}\.(png|webp|jpe?g)$/.test(name)||!Number.isSafeInteger(start)||start<0||
      !Number.isSafeInteger(length)||length<=0||length>64*MB||end+start+length>file.size) throw Error('对话包配图损坏或单张超过 64 MB')
    images.set(name,file.slice(end+start,end+start+length))
  }
  return {...branches,images,name:raw.cardName||source.names?.char,user:source.names?.user,plot:source.plot,title:source.title,seed:source.id}
}

export function convert(archive,index,e,uuid) {
  const path=archive.path(index)
  if(!path.length||path[0].role!=='assistant') throw Error('这个分支缺少开场白')
  const seed=text(archive.seed)||uuid()
  const plot=cleanPlot(archive.plot?.copy)
  const meta={v:1,seed,queue:{tip:'',ops:[]},imported:true}
  if(plot) meta.importedPlot=plot
  if(archive.memory) meta.importedMemory=archive.memory
  const header={user_name:e.ctx.name1,character_name:e.data.name,create_date:date(),chat_metadata:{integrity:uuid(),tainted:true,cica:meta}}
  const chat=[header]
  const pictures=new Map()
  let last,player,latestState={},sim,sheet,story
  for(const [i,n] of path.entries()) {
    const user=n.role==='user'
    const m={is_user:user,is_system:false,name:user?text(archive.user)||e.ctx.name1:e.data.name,mes:text(n.text),send_date:date(n.createdAt),extra:{}}
    if(!user) Object.assign(m,{swipe_id:0,swipes:[m.mes],swipe_info:[{send_date:m.send_date}]})
    if(n.compaction) m.extra.cicaSummary=text(n.compaction.summary)
    if(n.media?.images?.length) pictures.set(m,n.media.images.map(item=>item.file))
    chat.push(m)
    // 剧情存档只有末轮快照，不伪造历史数值或把旧的模型提示再送一遍。
    if(archive.story&&i<path.length-1) continue
    const base={v:1,id:n.id,engine,imported:true,artStyle:n.artStyle,wear:n.wear}
    if(user) {
      player={...base,state:latestState,ops:n.simOps??[],gameOps:n.gameOps,gameWrites:n.gameWrites,simSeen:n.simSeen,
        battle:n.battle,check:n.check,prompt:''}
      write(m,player)
      continue
    }
    latestState=object(n.state)?n.state:latestState
    if(n.sim) {
      if(!e.book||!Number.isInteger(n.sim.day)||n.sim.day<1||!Number.isFinite(n.sim.funds)||!Number.isFinite(n.sim.fame)||!Array.isArray(n.sim.stock)||!Array.isArray(n.sim.slots))
        throw Error('经营快照与当前角色不匹配')
      sim=n.sim
    }
    if(n.game) {
      if(!e.gameBook||!hasSheet(n.game)) throw Error('角色表与当前角色不匹配')
      sheet=n.game
    }
    if(e.gameBook&&!sheet) sheet=sheetOf(e.gameBook,null,latestState)
    if(e.book&&!sim) sim=simStateOf(resolveSimBook(e.book,e.data,latestState,{gameBook:e.gameBook}),null,latestState,{seedBase:seed})
    if(plot) {
      const progress=n.plot?.of===plot.id?fitProgress(plot,n.plot):story?.progress??progressOn(plot,[],archive.plot.start)
      story={id:plot.id,progress,paused:!!archive.plot.paused,pace:cleanPace(archive.plot.pace)}
    }
    last={...base,state:latestState,from:player?.id??'',key:key(m.mes),sim,sheet,story,gate:n.gate}
    write(m,last)
    meta.queue.tip=last.id
    player=null
  }
  return {chat,pictures}
}

export async function saveArchive(archive,index,e,tick) {
  const {ctx,cardId}=e
  const {chat,pictures}=convert(archive,index,e,ctx.uuidv4)
  const fileName='CicaTavern - '+new Date().toISOString().slice(0,19).replaceAll(':','-')+' - '+ctx.uuidv4()
  const folder={ctx,cardId:'chat:'+fileName}
  const urls=new Map()
  let missing=0
  try {
    for(const [m,names] of pictures) {
      m.extra.media=[]
      for(const name of names) {
        const image=archive.images?.get(name)
        if(!image) {missing++;continue}
        if(!urls.has(name)) {
          tick(urls.size+1)
          const url=await savePicture(folder,new Uint8Array(await image.arrayBuffer()))
          urls.set(name,url)
        }
        m.extra.media.push({type:'image',source:'upload',url:urls.get(name)})
      }
      if(m.swipe_info) m.swipe_info[0].extra=structuredClone(m.extra)
    }
  } catch(err) {
    await Promise.allSettled([...urls.values()].map(url=>discardPicture(folder,url)))
    throw err
  }
  // 新文件名只在本地生成，不拿存档标题作路径，不写入当前聊天。
  const res=await fetch('/api/chats/save',{method:'POST',headers:ctx.getRequestHeaders(),
    body:JSON.stringify({avatar_url:cardId,ch_name:e.data.name,file_name:fileName,chat})})
  if(!res.ok||!(await res.json()).ok) throw Error('酒馆保存新聊天失败：'+res.status)
  if(e.book) for(const m of chat) if(m.extra?.cica?.sim) remember(e,m.extra.cica.sim)
  return {fileName,missing,count:chat.length-1}
}
