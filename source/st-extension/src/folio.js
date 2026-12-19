import {decorate,icon} from './art.js'
import {WEAR_SLOTS} from '../../web/shared/game/growth.js'

// Keep the shared menu's inputs and event handlers intact. Only the game iframe uses this layout.
export function folio(el,face,pictures) {
  let current
  return ({dialog,body,tabs,tab,keys,now})=>{
    const changed=tab!==current
    const refocus=!!current && changed
    current=tab
    decorate(dialog)
    dialog.dataset.page=tab
    for(const [i,b] of [...tabs.children].entries()) {
      b.dataset.page=keys[i]
      b.prepend(icon(keys[i]))
    }
    const active=tabs.querySelector('.on')
    const title=el('h2',{text:tab==='self' && now.hero ? now.hero : active.textContent})
    const header=el('header',{class:'cg-folio-head'},[title])
    if(tab==='self' && now.hero && face(now.hero))
      header.prepend(el('img',{src:face(now.hero),alt:''}))
    if(tab==='gear') {
      // Use the actual slots, including worn items no longer listed in the bag.
      const rows=[...body.querySelectorAll('.growth-gear')]
      const equipped=rows.filter((_,i)=>now.gear?.[WEAR_SLOTS[i]]).length
      header.append(el('small',{text:'已装备 '+equipped+' / '+rows.length}))
      body.replaceChildren(el('div',{class:'cg-rack'},rows))
    }
    body.prepend(header)
    for(const [i,row] of body.querySelectorAll('.growth-gear').entries()) {
      const pick=row.querySelector('select')
      const slot=WEAR_SLOTS[i%WEAR_SLOTS.length]
      const src=pictures?.[pick.value]
      row.classList.toggle('cg-worn',!!pick.value)
      row.prepend(src && pick.value ? el('img',{src,alt:''}) : icon(slot==='weapon'?'gear':slot==='charm2'?'charm':slot))
    }
    for(const [i,row] of body.querySelectorAll('.bag-row:has(.bag-number)').entries()) {
      const label=row.querySelector('.bag-name')
      const heart=i===0
      label.prepend(icon(heart?'heart':'leaf'))
      if(heart) row.classList.add('cg-health')
    }
    if(changed) body.scrollTop=0
    if(refocus) active.focus({preventScroll:true})
  }
}
