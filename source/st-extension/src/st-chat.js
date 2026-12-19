export const engine = typeof CICA_VERSION === 'string' ? CICA_VERSION : '0.1.0'
export const visible = m => m && !m.is_system && !m.is_hidden && m.extra?.type !== 'narrator'
export const record = m => m?.extra?.cica
export const object = x => x && typeof x==='object' && !Array.isArray(x)
export const valid = r => object(r) && r.v===1 && typeof r.id==='string' && r.id && object(r.state)
export const booked = r => valid(r) && Array.isArray(r.ops) && typeof r.prompt==='string'
export const openingId = (seed,m) => 'open-'+seed+'-'+(m.swipe_id ?? 0)
export function key(text) {
  let a=2166136261, b=5381
  for (const ch of String(text)) {
    a=Math.imul(a^ch.codePointAt(0),16777619)
    b=Math.imul(b,33)^ch.codePointAt(0)
  }
  return a+':'+b
}
export function write(m,r) {
  m.extra = {...m.extra,cica:r}
  if (!r) delete m.extra.cica
  const swipe = m.swipe_info?.[m.swipe_id ?? 0]
  if (swipe && !m.is_user) swipe.extra = {...swipe.extra,cica:structuredClone(r)}
}
export function rows(chat,end=chat.length) {
  const out=[]
  for (let i=0;i<end;i++) if (visible(chat[i])) out.push({m:chat[i],i})
  return out
}
export function pathOf(list) {
  return list.flatMap(({m})=>{
    const r=record(m)
    if (!valid(r)) return []
    return [{...r,game:m.is_user?null:r.sheet,role:m.is_user?'user':'assistant',text:m.mes,simOps:r.ops}]
  })
}
export function metadata(meta, uuid) {
  if (!object(meta.cica) || typeof meta.cica.seed!=='string' || !meta.cica.seed)
    meta.cica={v:1,seed:uuid(),queue:{tip:'',ops:[]}}
  if (!Array.isArray(meta.cica.queue?.ops)) meta.cica.queue={tip:'',ops:[]}
  return meta.cica
}
export function prune(chat) {
  const replies=chat.filter(m=>visible(m) && !m.is_user && valid(record(m)))
  for(let i=1;i<replies.length-20;i++) {
    const m=replies[i]
    if (i%10===0 || record(m).imported || !record(m).sim) continue
    for (const target of [m,...(m.swipe_info ?? [])]) {
      const r=record(target)
      if (valid(r) && r.from) {
        const {sim,...rest}=r
        target.extra={...target.extra,cica:rest}
      }
    }
  }
}
export function annotate(copy,chat) {
  const source=chat.filter(m=>!m.is_system)
  const latest=copy.findLastIndex(m=>visible(m) && m.is_user)
  for (const [i,m] of copy.entries()) {
    if (!visible(m) || !m.is_user) continue
    // ST 在 MESSAGE_SENT 失败时已经复制了旧 extra，补账后按原楼层找新账。
    const original=source[m.index]
    const r=record(original?.is_user ? original : m)
    if (!booked(r)) continue
    const extra=[r.prompt,i===latest?r.direction:null].filter(Boolean).join('\n\n')
    if(extra) copy[i]={...m,mes:m.mes+'\n\n'+extra}
  }
}
