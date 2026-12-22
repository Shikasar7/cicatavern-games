// 更新自己。SillyTavern 只在它自己换版本时才自动更新扩展，平时得玩家去「管理扩展程序」里找；这里每天看一次有没有新版，
// 问一句就更新，或者玩家勾选后自动更新。拉代码走 ST 自带的扩展接口，换上新版要刷新页面。
const DAY=86400000
const notes='https://github.com/Shikasar7/cicatavern-games/releases/latest'
const name='CicaTavern 游戏'
const running=typeof CICA_VERSION==='string'?CICA_VERSION:''
const here=decodeURIComponent(/\/third-party\/([^/]+)\//.exec(import.meta.url)?.[1]??'')

const element=(tag,text)=>{
  const node=document.createElement(tag)
  if(text) node.textContent=text
  return node
}
const toast=(kind,text,options)=>globalThis.toastr?.[kind](text,name,{escapeHtml:true,...options})
const settings=ctx=>(ctx.extensionSettings.cica??={}).update??={}
const ask=(ctx,path,body,ms)=>fetch('/api/'+path,{method:body?'POST':'GET',headers:ctx.getRequestHeaders(),
  body:body&&JSON.stringify(body),signal:AbortSignal.timeout(ms)})

/** 有没有新版。→ {fresh, locked: 装给所有人而这个账号不是管理员, unlinked: 用 ZIP 装的，没有更新来源} */
export async function look(ctx,folder=here) {
  const found=await ask(ctx,'extensions/discover',null,20000).then(r=>r.json())
  const global=found.find(x=>x.name==='third-party/'+folder)?.type==='global'
  const locked=global && !(await ask(ctx,'users/me',null,20000).then(r=>r.json())).admin
  const answer=await ask(ctx,'extensions/version',{extensionName:folder,global},60000)
  if(!answer.ok) throw Error('连不上 GitHub，没查到有没有新版')
  const {isUpToDate,remoteUrl}=await answer.json()
  return {global,locked,unlinked:!remoteUrl,fresh:!!remoteUrl && isUpToDate===false}
}
/** 拉下新版。→ 新的版本号 */
export async function pull(ctx,global,folder=here) {
  const answer=await ask(ctx,'extensions/update',{extensionName:folder,global},180000)
  if(answer.status===403) throw Error('这个扩展是装给所有人的，要用管理员账号更新')
  if(!answer.ok) throw Error('没更新成。先检查能不能连上 GitHub；还是不行，就在「管理扩展程序」里删掉它，用仓库地址重装一次，聊天和配图会保留')
  const manifest=await fetch('/scripts/extensions/third-party/'+encodeURIComponent(folder)+'/manifest.json',{cache:'no-store'})
  return (await manifest.json()).version
}
// 刷新页面不会打断什么：没在生成，输入框没有草稿，没开着窗口。
const idle=()=>!document.body.dataset.generating && !document.querySelector('#send_textarea')?.value.trim() && !document.querySelector('dialog[open]')
let busy=false
async function install(ctx,global) {
  if(busy) return
  busy=true
  const wait=toast('info','正在更新，最多要等一两分钟…',{timeOut:0,extendedTimeOut:0,tapToDismiss:false})
  try {
    const version=await pull(ctx,global)
    if(idle()) {
      toast('success','已更新到 '+version+'，正在刷新页面…')
      // 等 ST 把刚改的设置存下来
      await new Promise(ok=>setTimeout(ok,1500))
      if(idle()) return location.reload()
    }
    toast('success','已更新到 '+version+'。手上的事忙完后，点这里刷新页面',{timeOut:0,extendedTimeOut:0,onclick:()=>location.reload()})
  } catch(err) {
    toast('error',err.name==='TimeoutError'?'等太久了，这次没更新成。换个网络再试':err.message,{timeOut:12000})
  } finally {
    globalThis.toastr?.clear(wait,{force:true})
    busy=false
  }
}
async function offer(ctx,global) {
  const prefs=settings(ctx)
  const box=element('div')
  box.className='cica-media-confirm'
  const link=element('a','看看改了什么')
  link.href=notes
  link.target='_blank'
  link.rel='noopener noreferrer'
  const about=element('p','现在用的是 '+running+'。更新要连接 GitHub，完成后刷新页面。聊天、存档和配图都不受影响。')
  about.append(' ',link)
  const label=element('label',' 以后自动更新（每天第一次打开酒馆时检查）')
  const auto=element('input')
  auto.type='checkbox'
  auto.checked=!!prefs.auto
  label.prepend(auto)
  box.append(element('h3',name+'有新版'),about,label)
  const answer=await ctx.callGenericPopup(box,ctx.POPUP_TYPE.CONFIRM,'',{okButton:'更新',cancelButton:'以后再说'})
  automatic(ctx,auto.checked)
  if(answer===ctx.POPUP_RESULT.AFFIRMATIVE) await install(ctx,global)
}
function automatic(ctx,on) {
  settings(ctx).auto=on
  ctx.saveSettingsDebounced()
  const box=document.querySelector('#cica-auto-update')
  if(box) box.checked=on
}
/** 每天第一次打开酒馆时看一次。查不到就算了，不打扰。 */
export async function daily(ctx) {
  const prefs=settings(ctx)
  if(!here || Math.abs(Date.now()-(prefs.at??0))<DAY) return
  prefs.at=Date.now()
  ctx.saveSettingsDebounced()
  const found=await look(ctx).catch(()=>null)
  if(!found?.fresh || found.locked) return
  if(prefs.auto && idle()) return install(ctx,found.global)
  // 让 ST 自己的窗口和这一轮回复先走完
  do await new Promise(ok=>setTimeout(ok,900))
  while(document.querySelector('dialog[open]') || document.body.dataset.generating)
  await offer(ctx,found.global)
}
/** 扩展面板里的一行：版本、检查更新、自动更新。 */
export function updateRow(context) {
  const row=element('div')
  row.id='cica-update'
  const check=element('button','检查更新')
  check.type='button'
  check.className='menu_button menu_button_icon interactable'
  check.onclick=async()=>{
    const ctx=context()
    check.disabled=true
    check.textContent='正在检查…'
    try {
      const found=await look(ctx)
      if(found.unlinked) toast('info','这份是用 ZIP 装的，没法自动更新。在「管理扩展程序」里删掉它，用仓库地址重装一次就可以了，聊天和配图会保留',{timeOut:12000})
      else if(!found.fresh) toast('success','已经是最新版 '+running)
      else if(found.locked) toast('info','有新版。这个扩展是装给所有人的，要用管理员账号更新')
      else void offer(ctx,found.global)
    } catch(err) {
      toast('error',err.name==='TimeoutError'?'连 GitHub 等太久了，换个网络再试':err.message)
    } finally {
      check.disabled=false
      check.textContent='检查更新'
    }
  }
  const label=element('label',' 自动更新')
  const auto=element('input')
  auto.type='checkbox'
  auto.id='cica-auto-update'
  auto.checked=!!context().extensionSettings.cica?.update?.auto
  auto.onchange=()=>automatic(context(),auto.checked)
  label.prepend(auto)
  row.append(element('span',name+' '+running),check,label)
  return row
}
