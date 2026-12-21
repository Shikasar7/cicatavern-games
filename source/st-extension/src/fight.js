import {openBattle} from '../../web/game-battle.js'
import {innFor} from '../../web/sim-board.js'
import {chanceToWin,encounterCards,encounterLine,encounterSetup,fieldedOf,fightSettled,sheetFor,sparDayOf,bestiaryName} from '../../web/game-play.js'
import {fightCgsFor,FIGHT_GROUP} from '../../web/shared/vn.js'

export function combat(el,host,scene) {
  let battle
  const progress=new Map()
  function encounter(ctx,op,{gate,spot,crew=[]}) {
    if(!ctx || ctx.generating || battle) return {error:'当前回合尚未结束'}
    const {chat,gameBook:book,media}=ctx
    const tip=chat.path.at(-1)
    if(!book || book.level!=='full' || !gate || tip?.role!=='assistant') return {error:'没有可用的战斗'}
    if(op && tip.gate) return {error:'请先处理故事中的战斗或检定'}
    const place=op?tip.id+':'+spot:tip.id
    const sheet=sheetFor(chat,book,ctx.moves)
    const setup=encounterSetup(sheet,book,gate,chat.id,place,{
      day:gate.spar?sparDayOf(chat.path):null,inn:ctx.rawBook?innFor(chat,ctx.rawBook,ctx.sources):null,crew,
    })
    const faceFor=name=>media.sprites?.[name]||media.images?.['头像·'+name]||media.foes?.[name]||''
    const foeShown=name=>{
      const id=bestiaryName(book.foes,name)??name
      return {moves:book.foes[id]?.moves??[],picture:media.foes?.[id]||faceFor(name)}
    }
    const settle=fight=>{
      battle=null
      progress.delete(place)
      return host.fight(tip.id,structuredClone({settle:true,battle:fight}),structuredClone(op))
    }
    return {
      panel:encounterCards(el,setup,foeShown,book.words),
      party:fieldedOf(sheet).map(m=>m.name),
      line:encounterLine(setup,chanceToWin(setup)),ahead:Boolean(setup.opening),
      resumes:progress.has(place),ready:Promise.resolve(),
      leave:()=>settle({over:'story'}),
      start:()=>{
        if(battle) return
        battle=openBattle({
          el,setup,foeShown,faceFor,energyName:book.energyName,words:book.words,background:scene(),
          skillPicture:name=>media.skills?.[name]??'',itemPicture:name=>media.images?.[name]??'',
          fightCg:async ask=>fightCgsFor(media.cgs??[],ask).map(g=>({name:g.name.replace(FIGHT_GROUP,''),urls:g.pictures,motion:g.motion})),
          settled:done=>fightSettled(chat,book,ctx.moves,done),resume:progress.get(place),
          onProgress:fight=>progress.set(place,structuredClone(fight)),onEnd:settle,
        })
      },
    }
  }
  return {
    encounter,
    pending(tip) {
      return !!battle || [...progress.keys()].some(key=>key===tip || key.startsWith(tip+':'))
    },
    close(){
      if(!battle) return false
      battle.close()
      battle=null
      return true
    },
  }
}
