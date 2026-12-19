import {zipData,zipEntries} from '../../web/shared/zip.js'
import {fullBonds} from '../../web/shared/sim/factions.js'
import {key} from './st-chat.js'

const MB=1024*1024
const bytes=async (file,start,end)=>new Uint8Array(await file.slice(start,end).arrayBuffer())
export function safe(name,layer=false) {
  return typeof name==='string' && !name.includes('..') && !/[\\:\0]/.test(name) &&
    /^(images|cgs|sprites|foes|skills|scenes)\/[^/]+\.(webp|png|jpe?g|gif|mp4|webm)$/i.test(name) &&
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
async function read(file,entry,cap) {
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
export async function plan(file,parts) {
  const entries=await directory(file)
  const manifest=JSON.parse(new TextDecoder().decode(await read(file,entries.get('cicatavern-pack.json'),8*MB)))
  if(manifest.format!=='cicatavern-card-pack'||manifest.version!==1) throw Error('不支持的卡包格式')
  const files=new Map()
  const add=(group,item,layer=false)=>{
    if(typeof item!=='string') return
    const name=group+'/'+item
    if(parts.includes(group) && safe(name,layer) && entries.has(name)) files.set(name,entries.get(name))
  }
  for (const group of ['images','foes','skills']) for(const item of Object.values(manifest[group]??{})) add(group,item)
  for(const cg of manifest.cgs??[]) for(const item of cg.pictures??[]) add('cgs',item)
  for(const scene of manifest.scenes??[]) add('scenes',scene.file)
  const faces=Object.values(manifest.expressions??{}).flatMap(all=>Object.values(all))
  for(const sprite of [...Object.values(manifest.sprites??{}),...faces]) {
    add('sprites',sprite.file)
    if(parts.includes('live')) for(const key of layers) add('sprites',sprite.live?.[key],true)
  }
  return {manifest,files}
}
const layers=['depth','mask','blink','half']
function formatOf(b) {
  const prefix=String.fromCharCode(...b.subarray(0,16))
  if(prefix.startsWith('\x89PNG\r\n\x1a\n')) return 'png'
  if(prefix.startsWith('\xff\xd8\xff')) return 'jpg'
  if(prefix.startsWith('RIFF') && prefix.slice(8,12)==='WEBP') return 'webp'
  if(/^GIF8[79]a/.test(prefix)) return 'gif'
  if(prefix.slice(4,8)==='ftyp') return 'mp4'
  if(prefix.startsWith('\x1aE\xdf\xa3')) return 'webm'
  throw Error('不能识别的图片或视频')
}
function album(e,create=false) {
  const prefs=e.ctx.extensionSettings.cica
  if(!create) return prefs?.assets?.[e.cardId]
  prefs.assets??={}
  return prefs.assets[e.cardId]??={files:{},images:{},sprites:{},cgs:[],foes:{},skills:{}}
}
export function assets(e) {
  const a=album(e)
  return a?{roster:a.roster,scenes:a.scenes,lives:a.lives,expressions:a.expressions,images:a.images,sprites:a.sprites,cgs:a.cgs,foes:a.foes,skills:a.skills}:{}
}
const folder=e=>'cica-'+key(e.cardId).replace(':','-')
function owned(e,path) {
  return typeof path==='string' && path.startsWith('/user/images/'+folder(e)+'/') &&
    /^ct-[0-9a-f-]{36}\.(png|webp|jpg|gif|mp4|webm)$/.test(path.split('/').at(-1)) && path.split('/').length===5
}
async function post(e,action,body) {
  const r=await fetch('/api/images/'+action,{method:'POST',headers:e.ctx.getRequestHeaders(),body:JSON.stringify(body)})
  if(action==='delete' && r.status===404) return
  if(!r.ok) throw Error('图片接口 '+r.status)
  if(action==='upload') return (await r.json()).path
}
function link(a,manifest,parts) {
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
  if(parts.includes('sprites')) {
    a.roster=(manifest.roster??[]).map(({id,name,aliases,kind,player})=>({id,name,aliases,kind,player}))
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
    a.expressions=Object.fromEntries(a.roster.map(({name,id})=>[name,Object.fromEntries(
      Object.entries(manifest.expressions?.[id]??{}).map(([k,entry])=>[k,sprite(entry)]))]))
    a.sprites=Object.fromEntries((manifest.roster??[]).flatMap(person=>{
      const src=sprite(manifest.sprites?.[person.id])
      return src?[[person.name,src]]:[]
    }))
  }
  if(parts.includes('cgs')) a.cgs=(manifest.cgs??[]).map(({name,note,motion,aliases,pictures})=>({
    name,note,motion,aliases,pictures:pictures.map(f=>url('cgs/'+f)).filter(Boolean),
  })).filter(cg=>cg.pictures.length)
}
function encoded(data) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onerror=()=>reject(reader.error)
    reader.onload=()=>resolve(reader.result.split(',')[1])
    reader.readAsDataURL(new Blob([data]))
  })
}
export async function upload(e,file,parts,signal,progress) {
  const {manifest,files}=await plan(file,parts)
  const a=album(e,true)
  let sent=0,skipped=0
  try {
    for(const [name,entry] of files) {
      if(signal.aborted) break
      const old=a.files[name]
      if(old?.size===entry.size && owned(e,old.path)) skipped++
      else {
        const content=await read(file,entry,64*MB)
        const format=formatOf(content)
        const filename='ct-'+crypto.randomUUID()+'.'+format
        const path=await post(e,'upload',{image:await encoded(content),format,filename,ch_name:folder(e)})
        if(!owned(e,path)) throw Error('图片返回目录不匹配')
        a.files[name]={size:entry.size,path}
        // 旧映射在新包完整前继续可用，替换过的文件也列入本卡的删除清单。
        if(owned(e,old?.path)) a.files['retired/'+old.path.split('/').at(-1)]=old
        sent++
      }
      progress(sent+skipped,files.size,skipped)
      if((sent+skipped)%20===0) e.ctx.saveSettingsDebounced()
    }
    if(!signal.aborted && files.size) link(a,manifest,parts)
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
      if(a.scenes) a.scenes=a.scenes.filter(scene=>scene.src!==item.path)
      if(a.lives) delete a.lives[item.path]
      for(const table of [...Object.values(a.lives??{}),...Object.values(a.expressions??{})])
        for(const [k,v] of Object.entries(table)) if(v===item.path) delete table[k]
      for(const cg of a.cgs) cg.pictures=cg.pictures.filter(src=>src!==item.path)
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
