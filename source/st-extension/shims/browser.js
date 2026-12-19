import { joined, createTag } from '../../web/shared/i18n.js'
export const t = createTag(null)
export const zh = (strings,...args) => joined(strings,args)
export const randomUUID = () => crypto.randomUUID()
export const unavailable = () => { throw Error('浏览器无此接口') }
export { unavailable as imageKind, unavailable as randomBytes }
export const lang = 'zh'
export { unavailable as copyFile, unavailable as mkdir, unavailable as readFile, unavailable as rm,
  unavailable as stat, unavailable as writeFile }
export default {}
