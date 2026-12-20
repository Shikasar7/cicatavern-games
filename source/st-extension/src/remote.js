import {album,digestOf,formatOf,link,mediaFiles,mediaParts,owned,savePicture} from './assets.js'

const MB=1024**2
function address(raw,origin) {
  const url=new URL(raw)
  if(url.protocol!=='https:'||url.port||url.username||url.password||url.hash||url.href.length>2048||
    (origin && origin!==url.origin)) throw Error('素材必须与清单使用同一 HTTPS 来源')
  return url
}
async function bytes(url,limit,signal,local=false) {
  const res=await fetch(url,{credentials:local?'same-origin':'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal})
  if(local && res.status===404) return null
  if(!res.ok) throw Error((local?'本地酒馆返回 ':'素材站返回 ')+res.status)
  const reader=res.body.getReader(), chunks=[]
  let n=0
  for(;;) {
    const {done,value}=await reader.read()
    if(done) break
    n+=value.length
    if(n>limit) {await reader.cancel();throw Error('素材超过清单大小')}
    chunks.push(value)
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer())
}
export function remotePlan(binding,source,doc,video) {
  if(binding?.version!==1 || !Array.isArray(doc?.files) || !Array.isArray(doc.videoFiles??[]) ||
     !/^[\w.-]{1,48}$/.test(doc.version??'')) throw Error('无法识别素材清单')
  const entries=new Map()
  let total=0
  for(const f of [...doc.files,...(doc.videoFiles??[])]) {
    const {name,format,size,sha256,url}=f
    if(typeof name!=='string'||name.length>96||entries.has(name)||entries.size>=4096||
      !['png','webp','jpg','mp4'].includes(format)||!name.toLowerCase().endsWith('.'+format)||
      !Number.isSafeInteger(size)||size<1||size>64*MB||(total+=size)>4096*MB||
      !/^[a-f0-9]{64}$/.test(sha256)) throw Error('素材条目无效')
    if(typeof url!=='string'||(format==='mp4'&&!name.startsWith('cgs/'))) throw Error('素材地址或视频分类无效')
    address(url,source.origin)
    entries.set(name,f)
  }
  const files=mediaFiles(binding,{has:()=>true,get:name=>entries.get(name)},mediaParts)
  for(const [name,f] of files) {
    if(!video && /\.mp4$/i.test(name)) files.delete(name)
    else if(!f) throw Error('服务器缺少 '+name)
  }
  if(!files.size) throw Error('没有可用的配图')
  return files
}

// A legacy ZIP album recorded size and ST path only. Read only the current
// character's own media directory. Never send paths or file data to the CDN.
async function inspectAlbum(e,a,files,binding,signal,progress) {
  const known=new Map(), keep=new Map()
  const legacy=[]
  for(const [name,old] of Object.entries(a.files)) {
    if(!owned(e,old.path)) continue
    if(old.sha256 && !old.custom) known.set(old.sha256,old)
    if(files.has(name) && (!old.sha256 || old.custom || (old.migrated && old.sha256!==files.get(name).sha256))) legacy.push([name,old])
  }
  for(const name of files.keys()){
    if(a.files[name]) continue
    const aliases=binding.previousNames?.[name]
    if(!Array.isArray(aliases)) continue
    const old=aliases.map(key=>a.files[key]).find(row=>owned(e,row?.path))
    if(old) legacy.push([name,old])
  }
  let n=0
  for(const [name,old] of legacy) {
    signal.throwIfAborted()
    const data=await bytes(old.path,64*MB,signal,true)
    if(old.sha256 && known.get(old.sha256)===old) known.delete(old.sha256)
    if(data) {
      const hash=await digestOf(data)
      const wanted=files.get(name)
      const original=hash===wanted.sha256 || (old.migrated && !old.custom && hash===old.sha256) || [binding.originals?.[name]].flat().includes(hash)
      const local={...old,size:data.length,sha256:hash,custom:!original,migrated:true}
      if(!original) keep.set(name,local)
      else known.set(hash,local)
    }
    progress(++n,legacy.length,0,'local')
  }
  return {known,keep}
}

// Download into the existing ST album. Pending entries survive pauses but are not
// linked to game views until every selected file has passed verification.
export async function syncRemote(e,video,signal,progress,ask=confirm) {
  const ct=e.data.extensions.cicatavern
  const source=address(ct.asset_manifest_url)
  if(!crypto.subtle) throw Error('请在 localhost 或 HTTPS 下打开酒馆以校验素材')
  if(!await ask('连接 '+source.host+' 检查作者的素材清单？该网站会收到你的网络请求。','检查素材清单')) return false
  const doc=JSON.parse(new TextDecoder().decode(await bytes(source.href,4*MB,AbortSignal.any([signal,AbortSignal.timeout(30000)]))))
  const files=remotePlan(ct.asset_bindings,source,doc,video)
  const a=album(e,true)
  const {known,keep}=await inspectAlbum(e,a,files,ct.asset_bindings,signal,progress)
  const missing=new Map()
  for(const f of files.values()) if(!keep.has(f.name)&&!known.has(f.sha256)) missing.set(f.sha256,f.size)
  const size=[...missing.values()].reduce((n,v)=>n+v,0)
  const kept=keep.size?'保留 '+keep.size+' 份本地改图或来源未确认的文件。':''
  const detail=size?'从 '+source.host+' 下载 '+missing.size+' 份（'+(size/MB).toFixed(2)+' MiB），保存到当前酒馆并更新本卡配图？':'已有文件可直接使用，无需下载素材。应用清单？'
  if(!await ask('素材 '+doc.version+' · '+(video?'含动态 CG':'静态 CG')+'。'+kept+detail,size?'开始下载':'应用配图')) return false
  const next={}
  let n=0,skipped=0
  try {
    for(const [name,f] of files) {
      signal.throwIfAborted()
      let local=keep.get(name)??known.get(f.sha256)
      if(!local) {
        const data=await bytes(f.url,f.size,AbortSignal.any([signal,AbortSignal.timeout(300000)]))
        const hash=await digestOf(data)
        if(hash!==f.sha256||data.length!==f.size||formatOf(data)!==f.format) throw Error('校验未通过：'+name)
        signal.throwIfAborted()
        const path=await savePicture(e,data)
        local={path,size:f.size,sha256:hash}
        a.files['pending/'+hash]=local
        known.set(hash,local)
      } else skipped++
      next[name]=local
      progress(++n,files.size,skipped)
      if(n%20===0) e.ctx.saveSettingsDebounced()
    }
    signal.throwIfAborted()

    const candidate={files:next}
    link(candidate,ct.asset_bindings,mediaParts)
    // Keep unselected ZIP videos addressable for a later upgrade to motion CGs.
    if(!video) for(const [name,old] of Object.entries(a.files)) {
      if(/^cgs\/[\w-]+\.mp4$/.test(name)&&owned(e,old.path)) next[name]=old
    }
    const active=new Set(Object.values(next).map(f=>f.path))
    for(const old of Object.values(a.files)) if(owned(e,old.path)&&!active.has(old.path))
      next['retired/'+old.path.split('/').at(-1)]=old
    Object.assign(a,candidate,{remoteVersion:doc.version})
    return true
  } finally { e.ctx.saveSettingsDebounced() }
}
