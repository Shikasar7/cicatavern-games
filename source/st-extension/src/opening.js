// 开场页：和 CicaTavern 同一张（web/cover.js），画在盘面窗口里。换开场、开局选择、掌柜形象都在故事开始前定下。
import {coverPage} from '../../web/cover.js'
import {cleanCover} from '../../web/shared/cover.js'
import {getPath} from '../../web/shared/vars.js'
import {sceneNames} from '../../web/shared/sim/look.js'

const plain=value=>Array.isArray(value) && value.length===2 && typeof value[1]==='string'?value[0]:value

export function createOpening(el,host) {
  const body=el('div',{class:'cg-opening-body'})
  const board=el('button',{type:'button',class:'btn',text:'打开盘面',onclick:()=>host.board()})
  const root=el('main',{class:'cg-opening',hidden:true},[body,
    el('footer',{},[el('p',{text:'选好以后就从聊天里的开场白接着写。发出第一句话以前，都能回来改。'}),
      el('div',{},[board,el('button',{type:'button',class:'btn primary',text:'开始故事',onclick:()=>host.begin()})])])])
  document.body.append(root)
  let key='',page
  function update(ctx,opening) {
    root.hidden=!opening
    if(!opening) return
    board.hidden=!ctx.rawBook
    const card=ctx.sources.card,own=card.extensions?.cicatavern
    const cover=cleanCover(own?.cover),{media}=ctx
    const picture=(...names)=>names.map(name=>media.images?.[name]).find(Boolean)??''
    const motion=opening.motion
    const keepers=(ctx.rawBook?.keepers??[]).map(({id,name,who})=>({id,name,portrait:media.sprites?.[who]??'',
      face:picture('头像·'+who,'face·'+who),moving:motion?picture('头像·'+who+'·动'):''}))
    const choicePictures=(cover.choices??[]).map(choice=>choice.who?choice.options.map((option,i)=>{
      const name=['头像·'+choice.who+'·'+option,...(i?[]:['头像·'+choice.who])].find(one=>media.images?.[one])
      return name?{src:picture(name),moving:motion?picture(name+'·动'):''}:null
    }):[])
    const venue=ctx.rawBook?picture(...sceneNames('spring','day').map(one=>one.name)):''
    const back=venue||media.extras?.cover||opening.avatar
    const doors=(cover.openings??[]).map(one=>picture('开场·'+one.title,'opening·'+one.title))
    const now=JSON.stringify([opening.texts,cover,keepers,choicePictures,back,doors])
    if(now!==key) {
      key=now
      page=coverPage(el,{
        name:card.name,by:(card.tags??[]).slice(0,3).join(' · ')||card.creator,cover,
        palette:own.status_bar?.palette??null,
        art:back?{backdrop:back,soft:!venue&&!media.extras?.cover,portrait:''}:null,
        look:'spring-day',openings:opening.texts,doorPicture:title=>picture('开场·'+title,'opening·'+title),
        keepers,choicePictures,
        onPick:index=>host.opening({index}),
        onChoose:(index,option)=>host.opening({choice:{path:cover.choices[index].path,option}}),
        onKeeper:id=>host.queue([...ctx.ops.filter(op=>op.op!=='look'),{op:'look',id}]),
      })
      body.replaceChildren(page.node)
    }
    const tip=ctx.chat.path.at(-1)
    page.mark(opening.picked)
    page.markKeeper(ctx.ops.findLast(op=>op.op==='look')?.id??tip?.sim?.look??'')
    page.markChoices((cover.choices??[]).map(choice=>{
      const value=plain(getPath(tip?.state,choice.path))
      return typeof value==='string'?value.trim():''
    }))
  }
  return {update,get open(){return !root.hidden}}
}
