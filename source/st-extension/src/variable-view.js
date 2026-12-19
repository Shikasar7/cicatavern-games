// 只折叠与原文末尾标签内容完全对应的段落。世界书、正则、编辑器和已渲染的卡片 UI 均不改。
const compact = text => text.replace(/\s/g,'')
function fold(node,chat) {
  if (!node || node.querySelector('details.cica-vars,textarea')) return
  const message=chat[Number(node.closest('.mes')?.getAttribute('mesid'))]
  if (!message || message.is_user || message.is_system) return
  const match=/<(UpdateVariable|initvar)>\s*((?:(?!<\/?\1>)[\s\S])*)<\/\1>\s*$/i.exec(message.mes)
  if (!match) return
  const body=compact(match[2].replace(/<\/?(?:initvar|JSONPatch|Analysis)>/gi,''))
  if (!body) return
  let tail=node.lastElementChild
  let found=''
  const parts=[]
  while (tail?.matches('p') && !tail.querySelector(':not(br,q,em,strong)')) {
    found=compact(tail.textContent)+found
    if (!body.endsWith(found)) return
    parts.unshift(tail)
    if (found===body) break
    tail=tail.previousElementSibling
  }
  if (!parts.length || found!==body) return
  const details=document.createElement('details')
  details.className='cica-vars'
  const summary=document.createElement('summary')
  summary.textContent=/<initvar>/i.test(match[0])?'开场变量':'变量更新'
  const content=document.createElement('div')
  parts[0].before(details)
  content.append(...parts)
  details.append(summary,content)
}

export function watchVariables(chat) {
  const root=document.querySelector('#chat')
  if (!root) return ()=>{}
  const scan=scope=>scope.querySelectorAll('.mes_text').forEach(node=>fold(node,chat))
  const observer=new MutationObserver(records=>{
    for(const change of records) {
      const node=change.target.closest?.('.mes_text')
      if (node) fold(node,chat)
      else for (const added of change.addedNodes) {
        if(added.nodeType===1) added.matches('.mes_text')?fold(added,chat):scan(added)
      }
    }
  })
  scan(root)
  observer.observe(root,{childList:true,subtree:true})
  return ()=>{
    observer.disconnect()
    for(const block of root.querySelectorAll('details.cica-vars')) block.replaceWith(...block.lastElementChild.childNodes)
  }
}
