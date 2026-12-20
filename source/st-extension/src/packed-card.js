// 保留 ST 卡片原字段、内嵌世界书和剧本。仅新建卡时合入清单，补图绝不改原卡。
export function withManifest(card,manifest) {
  const data=card.data??card
  const ext=data.extensions??={}
  const ct=ext.cicatavern??={}
  if(manifest.rules) ct.game={...ct.game,...manifest.rules,foes:{...ct.game?.foes,...manifest.rules.foes}}
  if(manifest.sim) ct.sim=manifest.sim
  if(manifest.regexSets) ct.regexSets=manifest.regexSets
  if(manifest.settings) ct.mediaSettings=manifest.settings
  return card
}
function chunk(keyword,card) {
  const encoder=new TextEncoder()
  const data=encoder.encode(JSON.stringify(card))
  let binary=''
  for(let i=0;i<data.length;i+=16384) binary+=String.fromCharCode(...data.subarray(i,i+16384))
  const text=encoder.encode('tEXt'+keyword+'\0'+btoa(binary))
  const out=new Uint8Array(text.length+8),view=new DataView(out.buffer)
  view.setUint32(0,text.length-4)
  out.set(text,4)
  let crc=-1
  for(const byte of text) {
    crc^=byte
    for(let i=0;i<8;i++) crc=(crc>>>1)^((crc&1)?0xedb88320:0)
  }
  view.setUint32(out.length-4,~crc)
  return out
}
export function packedCard(bytes,format,manifest,transform=withManifest) {
  const decode=new TextDecoder()
  if(format==='json') return new Blob([JSON.stringify(withManifest(JSON.parse(decode.decode(bytes)),manifest))],{type:'application/json'})
  const pieces=[bytes.subarray(0,8)]
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  let found=false
  for(let pos=8;pos+12<=bytes.length;) {
    const end=pos+12+view.getUint32(pos)
    if(end>bytes.length) break
    const type=decode.decode(bytes.subarray(pos+4,pos+8))
    const tag=decode.decode(bytes.subarray(pos+8,pos+13))
    if(type==='tEXt' && (tag==='chara'||tag==='ccv3\0')) {
      const key=tag.startsWith('ccv3')?'ccv3':'chara'
      const raw=atob(decode.decode(bytes.subarray(pos+9+key.length,end-4)))
      const data=new Uint8Array(raw.length)
      for(let i=0;i<raw.length;i++) data[i]=raw.charCodeAt(i)
      const card=JSON.parse(decode.decode(data))
      pieces.push(chunk(key,transform(card,manifest)))
      found=true
    } else pieces.push(bytes.subarray(pos,end))
    if(type==='IEND' && found) return new Blob(pieces,{type:'image/png'})
    pos=end
  }
  throw Error('无法读取角色卡 PNG 中的数据')
}
