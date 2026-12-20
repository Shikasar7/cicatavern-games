import {packedCard} from './packed-card.js'
import {zipData,zipEntries} from '../../web/shared/zip.js'
import {fullBonds} from '../../web/shared/sim/factions.js'
import {key} from './st-chat.js'

const MB=1024*1024
const bytes=async (file,start,end)=>new Uint8Array(await file.slice(start,end).arrayBuffer())
export function safe(name,layer=false) {
  return typeof name==='string' && !name.includes('..') && !/[\\:\0]/.test(name) &&
    /^(images|cgs|sprites|foes|skills|scenes|roster|look|stickers)\/[^/]+\.(webp|png|jpe?g|gif|mp4|webm)$/i.test(name) &&
    (layer || !/[-_.](?:depth|mask|blink|half)(?:[-_.]|$)/i.test(name))
}
// 只把中央目录和当前一项放进内存。把目录偏移改为切片内的 0，条目偏移仍指原文件。
export async function directory(file) {
  const start=Math.max(0,file.size-65557)
  const tail=await bytes(file,start,file.size)
  const view=new DataView(tail.buffer)
  let i=tail.length-22
  while(i>=0 && view.getUint32(i,true)!==0x06054b50) i--
  if(i<0) throw Error('不是可读的卡包')
  const offset=view.getUint32(i+16,true)
  const end=start+i+22
  if(offset>end-22 || end-offset>8*MB) throw Error('目录异常')
  const central=await bytes(file,offset,end)
  new DataView(central.buffer).setUint32(central.length-6,0,true)
  return new Map(zipEntries(central,{strict:true}).map(entry=>[entry.name,entry]))
}
export async function read(file,entry,cap) {
  if(!entry || entry.size>cap || entry.compressed>cap) throw Error('缺少文件或单项过大：'+(entry?.name??'清单'))
  const chunk=await bytes(file,entry.offset,entry.offset+entry.compressed+131100)
  const out=await zipData(chunk,{...entry,offset:0},async data=>{
    const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    const inflated=new Uint8Array(entry.size)
    let offset=0
    for await (const part of stream) {
      inflated.set(part,offset)
      offset+=part.length
    }
    return inflated.subarray(0,offset)
  })
  if(out.length!==entry.size) throw Error('文件不完整：'+entry.name)
  return out
}
export async function plan(file,parts,full=false) {
  const entries=await directory(file)
  const manifest=JSON.parse(new TextDecoder().decode(await read(file,entries.get('cicatavern-pack.json'),8*MB)))
  if(manifest.format!=='cicatavern-card-pack'||manifest.version!==1) throw Error('不支持的卡包格式')
  return {manifest,files:mediaFiles(manifest,entries,parts,full),card:entries.get(manifest.card)}
}
export function mediaFiles(manifest,entries,parts,full=true) {
  const files=new Map()
  const add=(group,item,layer=false)=>{
    if(typeof item!=='string') return
    const name=group+'/'+item
    if(parts.includes(group) && safe(name,layer||full) && entries.has(name)) files.set(name,entries.get(name))
  }
  for (const group of ['images','foes','skills']) for(const item of Object.values(manifest[group]??{})) add(group,item)
  for(const cg of manifest.cgs??[]) {
    for(const item of cg.pictures??[]) add('cgs',item)
    for(const list of Object.values(cg.styles??{})) for(const item of list) add('cgs',item)
  }
  if(parts.includes('cover') && manifest.cover && entries.has('cover.jpg')) files.set('cover.jpg',entries.get('cover.jpg'))
  for(const id of manifest.refs??[]) add('roster',id+'.png',true)
  for(const pack of Object.values(manifest.stickers??{})) for(const item of pack.items??[]) add('stickers',item.file,true)
  for(const item of Object.values(manifest.look??{})) add('look',item.file,true)
  for(const scene of manifest.scenes??[]) add('scenes',scene.file)
  const faces=[manifest.expressions,manifest.outfits].flatMap(group=>Object.values(group??{}).flatMap(all=>Object.values(all)))
  for(const base of [...Object.values(manifest.sprites??{}),...faces]) for(const sprite of [base,...Object.values(base.styles??{})]) {
    add('sprites',sprite.file)
    if(parts.includes('live')) for(const key of layers) add('sprites',sprite.live?.[key],true)
  }
  return files
}
// 官方整合包：卡交给 ST 原生导入器，媒体仍逐项读取。不解压到磁盘，也不执行包内脚本。
export const mediaParts=['images','foes','skills','sprites','cgs','live','scenes','roster','stickers','cover','look']
export async function bundle(file) {
  const parts=mediaParts
  const parsed=await plan(file,parts,true)
  const {card,manifest}=parsed
  if(!card || !/^card\.(png|json)$/i.test(card.name)) throw Error('未找到整合包里的 card.png 或 card.json')
  const groups=parts.filter(k=>k==='live'||manifest[k]!=null||k==='sprites'&&(manifest.expressions||manifest.outfits))
  return {...parsed,parts:groups}
}
export async function importCard(ctx,file,{card,manifest}) {
  const format=card.name.split('.').at(-1).toLowerCase()
  const bytes=await read(file,card,64*MB)
  const form=new FormData()
  form.append('avatar',packedCard(bytes,format,manifest),card.name)
  form.append('file_type',format)
  form.append('user_name',ctx.name1)
  const response=await fetch('/api/characters/import',{method:'POST',headers:ctx.getRequestHeaders({omitContentType:true}),body:form})
  if(!response.ok) throw Error('角色卡导入失败：'+response.status)
  const result=await response.json()
  if(result.error||!result.file_name) throw Error('酒馆无法读取包内角色卡')
  return result.file_name+'.png'
}
const layers=['depth','mask','blink','half']
export function formatOf(b) {
  const prefix=String.fromCharCode(...b.subarray(0,16))
  if(prefix.startsWith('\x89PNG\r\n\x1a\n')) return 'png'
  if(prefix.startsWith('\xff\xd8\xff')) return 'jpg'
  if(prefix.startsWith('RIFF') && prefix.slice(8,12)==='WEBP') return 'webp'
  if(/^GIF8[79]a/.test(prefix)) return 'gif'
  if(prefix.slice(4,8)==='ftyp') return 'mp4'
  if(prefix.startsWith('\x1aE\xdf\xa3')) return 'webm'
  throw Error('不能识别的图片或视频')
}
export function album(e,create=false) {
  const prefs=e.ctx.extensionSettings.cica
  if(!create) return prefs?.assets?.[e.cardId]
  prefs.assets??={}
  return prefs.assets[e.cardId]??={files:{},images:{},sprites:{},cgs:[],foes:{},skills:{}}
}
export function assets(e) {
  const a=album(e)
  return a?{art:a.art,variants:a.variants,extras:a.extras,roster:a.roster,scenes:a.scenes,lives:a.lives,expressions:a.expressions,images:a.images,sprites:a.sprites,cgs:a.cgs,foes:a.foes,skills:a.skills}:{}
}
const folder=e=>'cica-'+key(e.cardId).replace(':','-')
export function owned(e,path) {
  return typeof path==='string' && path.startsWith('/user/images/'+folder(e)+'/') &&
    /^ct-[0-9a-f-]{36}\.(png|webp|jpg|gif|mp4|webm)$/.test(path.split('/').at(-1)) && path.split('/').length===5
}
async function post(e,action,body) {
  const r=await fetch('/api/images/'+action,{method:'POST',headers:e.ctx.getRequestHeaders(),body:JSON.stringify(body)})
  if(action==='delete' && r.status===404) return
  if(!r.ok) throw Error('图片接口 '+r.status)
  if(action==='upload') return (await r.json()).path
}
export function link(a,manifest,parts) {
  const url=name=>a.files[name]?.path
  for(const group of ['images','foes','skills']) if(parts.includes(group))
    a[group]=Object.fromEntries(Object.entries(manifest[group]??{}).flatMap(([name,file])=>{
      const src=url(group+'/'+file)
      return src?[[name,src]]:[]
    }))
  if(parts.includes('scenes')) a.scenes=(manifest.scenes??[]).flatMap(({id,name,aliases,file})=>{
    const src=url('scenes/'+file)
    return src?[{id,name,aliases,src}]:[]
  })
  if(parts.includes('sprites')||parts.includes('roster')) a.roster=manifest.roster??[]
  if(parts.includes('sprites')||parts.includes('cgs')) a.art={styles:manifest.styles,styleVar:manifest.styleVar}
  if(parts.includes('sprites')) {
    a.lives={}
    const sprite=entry=>{
      if(!entry?.file) return ''
      const src=url('sprites/'+entry?.file)
      if(!src) return ''
      const live=Object.fromEntries(layers.flatMap(k=>{
        const aux=parts.includes('live') && entry.live?.[k] && url('sprites/'+entry.live[k])
        return aux?[[k,aux]]:[]
      }))
      if(Object.keys(live).length) a.lives[src]=live
      return src
    }
    const variant=entry=>({src:sprite(entry),styles:Object.fromEntries(Object.entries(entry?.styles??{}).map(([id,row])=>[id,sprite(row)]))})
    const variants=rows=>Object.fromEntries(Object.entries(rows??{}).map(([key,row])=>[key,variant(row)]))
    a.variants=a.roster.map(({id,name})=>({id,name,base:variant(manifest.sprites?.[id]),
      expressions:variants(manifest.expressions?.[id]),outfits:variants(manifest.outfits?.[id])}))
    a.expressions=Object.fromEntries(a.roster.map(({name,id})=>[name,Object.fromEntries(
      Object.entries(manifest.expressions?.[id]??{}).map(([k,entry])=>[k,sprite(entry)]))]))
    a.sprites=Object.fromEntries((manifest.roster??[]).flatMap(person=>{
      const src=sprite(manifest.sprites?.[person.id])
      return src?[[person.name,src]]:[]
    }))
  }
  if(parts.includes('cgs')) {
    const pictures=list=>list.map(f=>url('cgs/'+f)).filter(Boolean)
    a.cgs=(manifest.cgs??[]).map(({name,note,motion,aliases,when,keys,pictures:list,styles})=>({
      name,note,motion,aliases,when,keys,pictures:pictures(list),
      styles:Object.fromEntries(Object.entries(styles??{}).map(([id,items])=>[id,pictures(items)])),
    })).filter(cg=>cg.pictures.length)
  }
  const extras=a.extras??={}
  if(parts.includes('cover')) extras.cover=url('cover.jpg')
  if(parts.includes('roster')) extras.refs=Object.fromEntries((manifest.refs??[]).map(id=>[id,url('roster/'+id+'.png')]))
  if(parts.includes('look')) extras.look=Object.fromEntries(Object.entries(manifest.look??{}).map(([name,item])=>[name,{...item,src:url('look/'+item.file)}]))
  if(parts.includes('stickers')) extras.stickers=Object.fromEntries(Object.entries(manifest.stickers??{}).map(([id,pack])=>[id,{
    ...pack,items:pack.items.map(item=>({...item,src:url('stickers/'+item.file)})),
  }]))
}
function encoded(data) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onerror=()=>reject(reader.error)
    reader.onload=()=>resolve(reader.result.split(',')[1])
    reader.readAsDataURL(new Blob([data]))
  })
}
export async function savePicture(e,content) {
  const format=formatOf(content)
  const filename='ct-'+crypto.randomUUID()+'.'+format
  const path=await post(e,'upload',{image:await encoded(content),format,filename,ch_name:folder(e)})
  if(!owned(e,path)) throw Error('图片返回目录不匹配')
  return path
}
export async function discardPicture(e,path) {
  if(owned(e,path)) await post(e,'delete',{path})
}
export async function digestOf(data) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('')
}
export async function upload(e,file,parts,signal,progress,parsed) {
  const {manifest,files}=parsed??await plan(file,parts)
  const a=album(e,true)
  let sent=0,skipped=0
  try {
    for(const [name,entry] of files) {
      if(signal.aborted) break
      const old=a.files[name]
      const content=await read(file,entry,64*MB)
      const zipHash=crypto.subtle?await digestOf(content):null
      if(zipHash && (old?.zipHash===zipHash || old?.sha256===zipHash) && owned(e,old.path)) skipped++
      else {
        const path=await savePicture(e,content)
        a.files[name]={size:entry.size,path,zipHash}
        // 旧映射在新包完整前继续可用，替换过的文件也列入本卡的删除清单。
        if(owned(e,old?.path)) a.files['retired/'+old.path.split('/').at(-1)]=old
        sent++
      }
      progress(sent+skipped,files.size,skipped)
      if((sent+skipped)%20===0) e.ctx.saveSettingsDebounced()
    }
    if(!signal.aborted && (files.size||parsed)) link(a,manifest,parts)
  } finally {
    e.ctx.saveSettingsDebounced()
  }
  return {sent,skipped}
}
export async function remove(e,progress,signal) {
  const a=album(e)
  if(!a) return
  const files=Object.entries(a.files)
  let i=0
  try {
    for(const [name,item] of files) {
      if(signal?.aborted) return
      if(owned(e,item.path)) await post(e,'delete',{path:item.path})
      delete a.files[name]
      for(const group of ['images','sprites','foes','skills']) {
        for(const [k,src] of Object.entries(a[group]??{})) if(src===item.path) delete a[group][k]
      }
      if(a.variants||a.extras) {
        const drop=table=>{
          for(const [k,value] of Object.entries(table??{})) {
            if(value===item.path) delete table[k]
            else if(value && typeof value==='object') drop(value)
          }
        }
        drop(a.variants)
        drop(a.extras)
      }
      if(a.scenes) a.scenes=a.scenes.filter(scene=>scene.src!==item.path)
      if(a.lives) delete a.lives[item.path]
      for(const table of [...Object.values(a.lives??{}),...Object.values(a.expressions??{})])
        for(const [k,v] of Object.entries(table)) if(v===item.path) delete table[k]
      for(const cg of a.cgs) {
        cg.pictures=cg.pictures.filter(src=>src!==item.path)
        for(const [id,list] of Object.entries(cg.styles??{})) cg.styles[id]=list.filter(src=>src!==item.path)
      }
      progress(++i,files.length,0)
      if(i%20===0) e.ctx.saveSettingsDebounced()
    }
    delete e.ctx.extensionSettings.cica.assets[e.cardId]
  } finally { e.ctx.saveSettingsDebounced() }
}
export function remember(e,sim) {
  if(!sim) return
  const items=[sim.ending?.id,sim.ending?.bond?.id,...fullBonds(sim,e.book).map(n=>'bond:'+n)]
  if(sim.eventResult && !sim.eventResult.builtin) items.push('event:'+sim.eventResult.id)
  for(const id of items.filter(Boolean)) {
    const prefs=e.ctx.extensionSettings.cica??={}
    prefs.endings??={}
    const seen=prefs.endings[e.cardId]??={}
    if(!Object.hasOwn(seen,id)) {
      seen[id]={at:new Date().toISOString()}
      e.ctx.saveSettingsDebounced()
    }
  }
}
