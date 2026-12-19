import {wornOn} from '../../web/shared/vn.js'
import {cleanArtStyles,stylesOn,styleFor,groupPictures} from '../../web/shared/art-styles.js'

// 只在本次快照选图，换装、画风都跟随当前消息路径，不把选择写回卡。
export function illustrate(media,path) {
  const cast=media.roster??[]
  const art=cleanArtStyles(media.art)
  const shown=stylesOn(path,art)
  const idOf=name=>cast.find(p=>p.name===name||p.aliases?.includes(name))?.id
  const worn=wornOn(path,cast,idOf)
  const pages=[]
  const add=(name,pictures)=>{
    const urls=pictures.filter(Boolean)
    if(urls.length) pages.push({name,pictures:urls})
  }
  const extras=media.extras??{}
  add('封面',[extras.cover])
  for(const v of media.variants??[]) {
    const style=styleFor(shown,v.id)
    const choose=record=>record?.styles?.[style]||record?.src
    const clothes=choose(v.outfits[worn.get(v.id)])
    const src=clothes||choose(v.base)||extras.refs?.[v.id]
    if(src) media.sprites[v.name]=src
    media.expressions[v.name]=clothes?{}:Object.fromEntries(Object.entries(v.expressions).map(([key,item])=>[key,choose(item)]))
    const all=[v.base,...Object.values(v.outfits),...Object.values(v.expressions)]
    add(v.name+' · 立绘',all.flatMap(item=>[item.src,...Object.values(item.styles)]))
  }
  for(const p of cast) {
    const ref=extras.refs?.[p.id]
    if(ref && !media.sprites[p.name]) media.sprites[p.name]=ref
    add(p.name+' · 参考图',[ref])
    add(p.name+' · 表情包',(extras.stickers?.[p.id]?.items??[]).map(item=>item.src))
  }
  add('状态栏素材',Object.values(extras.look??{}).map(item=>item.src))
  for(const group of media.cgs??[]) {
    group.original=group.pictures
    group.pictures=groupPictures(group,shown.base)
  }
  media.pages=pages
}
