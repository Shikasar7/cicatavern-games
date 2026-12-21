import { readInitvar, greetingState } from '../../server/initial-vars.mjs'
export { applyWrites, applyStateUpdates } from '../../server/state.mjs'

export function initial(data, greeting) {
  const entries = Object.values(data.character_book?.entries ?? {}).filter(e =>
    e?.initvar || /initvar|初始变量|\[init/i.test(e?.comment) || /^@@initial_variables/m.test(e?.content))
  const base = readInitvar(entries, e=>String(e.content).replace(/^@@[^\n]*\n/gm,''))
  return greetingState(base,greeting)
}

const options = message_id => ({type:'message',message_id})
export function external(mvu,index,own) {
  const state = mvu?.getMvuData(options(index))?.stat_data
  if (!state || !Object.keys(state).length) return own
  const paths = []
  function compare(a,b,path) {
    if (a===b) return
    if (!a || !b || typeof a!=='object' || typeof b!=='object') paths.push(path)
    else for (const key of new Set([...Object.keys(a),...Object.keys(b)])) compare(a[key],b[key],path?path+'.'+key:key)
  }
  compare(own,state,'')
  if (paths.length) console.warn('MVU 变量变动',paths)
  return structuredClone(state)
}

export async function mirror(mvu,index,state) {
  if (!mvu) return
  const opt = options(index)
  const data = mvu.getMvuData(opt)
  await mvu.replaceMvuData({...data,stat_data:structuredClone(state)},opt)
}
