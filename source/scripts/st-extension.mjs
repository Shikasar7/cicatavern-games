import { build, context } from 'esbuild'
import { resolve, basename } from 'node:path'
import { cp, readFile, mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

export const name = 'cicatavern-games'
export const display = 'CicaTavern 游戏'
export const FORBIDDEN = /(^|\/)(server\/(subscription\/|store\.mjs|workshop\/|http\.mjs)|.*(?:author[-_.]?key|private[-_.]?key|\.pem$|\.key$))/
export function guard(inputs) {
  for (const input of inputs) if (FORBIDDEN.test(input.replaceAll('\\','/'))) throw Error('禁止打包：' + input)
}

export async function pack(outdir = resolve('dist-st',name), watch = false) {
  const backdrops=['moon-window','ferry-lights'].map(file=>resolve('..',file+'.webp'))
  const shim = resolve('st-extension/shims/browser.js')
  const files = { 'NOTICE.md':'../NOTICE.md', 'CREATORS.md':'../CREATORS.md', 'README.md':'../README.md', LICENSE:'../LICENSE', 'board.html':'../board.html',
    'folio.css':'../folio.css','lobby.css':'../lobby.css','host.css':'../host.css','style.css':'web/style.css','resonance.css':'web/resonance.css','manifest.json':'../manifest.json' }
  const manifest = JSON.parse(await readFile(files['manifest.json'],'utf8'))
  const options = {
    entryPoints:['st-extension/src/index.js','st-extension/src/board.js'], platform:'browser', format:'esm',
    bundle:true, minify:true, charset:'utf8', write:false, metafile:true, outdir,
    plugins:[{name:'st',setup(b) {
      b.onResolve({filter:/^\/|^node:|\.mjs$/}, a => {
        if (a.path.startsWith('node:') || a.path==='/i18n.js') return {path:shim}
        if (a.path.startsWith('/')) return {path:resolve('web',a.path.slice(1))}
        for (const key of ['store','i18n','appearance']) {
          if (resolve(a.resolveDir,a.path)===resolve('server',key+'.mjs'))
            return {path:key==='appearance'?shim:resolve('scripts/creator-kit-shims',key+'.mjs')}
        }
      })
      b.onLoad({filter:/st-extension[\\/]src[\\/]index\.js$/},async a=>({
        contents:await readFile(a.path,'utf8'),watchFiles:[...backdrops,...Object.values(files).map(p=>resolve(p))],
      }))
      b.onLoad({filter:/[\\/]sim[\\/]look\.js$/},async a=>({
        contents:(await readFile(a.path,'utf8')).replace('/sim-art/','./sim-art/'),
      }))
      b.onEnd(async result => {
        if (result.errors.length) return
        guard(Object.keys(result.metafile.inputs))
        const outputs = {}
        for (const file of result.outputFiles) {
          if (file.contents.length>=1500000) throw Error('超出体积限制 '+basename(file.path))
          outputs[basename(file.path)] = file.text
        }
        for (const [dest,src] of Object.entries(files)) outputs[dest] = await readFile(src,'utf8')
        outputs['manifest.json'] = JSON.stringify({...JSON.parse(outputs['manifest.json']),display_name:display},null,2)
        outputs['style.css'] = outputs['style.css'].replace(/@font-face\s*\{[^}]*\/fonts\/[^}]*\}/g,'')
        if (Object.values(outputs).some(s=>/-----BEGIN (?:\w+ )?PRIVATE KEY-----/.test(s))) throw Error('检测到私钥')
        await mkdir(outdir,{recursive:true})
        for(const backdrop of backdrops) await cp(backdrop,resolve(outdir,basename(backdrop)))
        await cp('../sim-art',resolve(outdir,'sim-art'),{recursive:true})
        outputs['style.css']=outputs['style.css'].replaceAll('/sim-art/','./sim-art/')
        for (const [dest,body] of Object.entries(outputs)) await writeFile(resolve(outdir,dest),body)
      })
    }}],
    define:{CICA_VERSION:JSON.stringify(manifest.version)},
  }
  if (watch) return (await context(options)).watch()
  return build(options)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] !== 'build') throw Error('用法：build [--watch]')
  await pack(undefined, process.argv.includes('--watch'))
}
