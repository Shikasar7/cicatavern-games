// 图标与灯笼离线可用，不依赖酒馆主题或字体图标。
const svgImage = body => 'url("data:image/svg+xml,'+encodeURIComponent(body)+'")'
const lantern = svgImage(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 64">
 <defs><radialGradient id="a"><stop stop-color="#ffda7c"/><stop offset=".65" stop-color="#ec7841"/><stop offset="1" stop-color="#9d342c"/></radialGradient></defs>
 <g stroke="#f7ca7c" fill="none" stroke-linecap="round"><path d="M22 0v6m-8 6 8-7 8 7M22 44v15m-2-6-1 10m5-10 1 8"/><rect x="13" y="11" width="18" height="4" rx="1" fill="#492f26"/><rect x="13" y="42" width="18" height="4" rx="1" fill="#492f26"/>
 <rect x="4" y="15" width="36" height="27" rx="12" fill="url(#a)"/>
 <path stroke="#8d331c" opacity=".7" d="M17 15c-9 5-9 22 0 27m10-27c9 5 9 22 0 27m-5-27v27"/>
 <path d="M6 22q16-5 32 0M6 35q16 5 32 0"/>
 <path d="M22 22l5 6-5 6-5-6Z" fill="#9c3725"/>
 <circle cx="22" cy="50" r="2" fill="#cd5037"/></g></svg>`)

export function decorate(node) {
  node.style.setProperty('--cg-lantern',lantern)
  return node
}

const strokes={
  gear:'M4 20 19 5m-7 0 9-2-2 9M4 11l9 9m-9-3 3 3',
  armour:'m9 3-6 3 2 5 2-1v10l5 2 5-2V10l2 1 2-5-6-3q-3 5-6 0ZM7 16l5 2 5-2',
  charm:'M5 3q7 13 14 0M12 9l5 6-5 7-5-7ZM12 13v4',
  growth:'M4 21q1-9 12-14M6 17C3 10 8 4 20 3c0 10-3 16-14 14ZM15 15l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z',
  map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16m6-14v16',
  deeds:'M8 14 5 22l6-3 1-4 1 4 6 3-3-8M19 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0M12 6v6M9 9h6',
  self:'M5 21v-2c0-2 3-3 5-4v-2a5 5 0 0 1-2-4V7a4 4 0 0 1 8 0v2a5 5 0 0 1-2 4v2c2 1 5 2 5 4v2 M8 7c3 1 5-1 6-2l2 2 M8 16l5 5m3-5-4 4',
  bag:'M5 9c0-3 2-5 5-5h4c3 0 5 2 5 5v10q0 2-2 2H7q-2 0-2-2V9ZM5 10l7 3 7-3 M10 4V2h4v2 M11 13v2h2v-2 M8 14v4m8-4v4 M5 11H3v7h2m14-7h2v7h-2',
  party:'M5 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M5.5 6.5a3 3 0 0 0 0 6M18.5 6.5a3 3 0 0 1 0 6M1.5 18a4 4 0 0 1 2.7-3.8M22.5 18a4 4 0 0 0-2.7-3.8',
  quests:'M6 4h12a2 2 0 0 1 2 2v3h-3m0-3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2h11v2a2 2 0 0 0 1 2M6 17V6q0-2 2-2M9 9h5m-5 4h3',
  chapter:'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1ZM12 6v14M6 9h3m-3 4h3m6-4h3m-3 4h3',
  left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',
  pause:'M9 5v14m6-14v14',resume:'M7 4v16l12-8Z',
  panels:'M3 5h18v14H3ZM15 5v14M7 9h4m-4 4h2',
  leaf:'M4 20 16 8M6 18C0 4 15 7 20 3c0 11-3 19-14 15Z',
  heart:'M12 21C-4 11 4 0 12 7c8-7 16 4 0 14Z',
  picture:'M3 4h18v16H3ZM3 17l6-6 5 5 3-3 4 4M17 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  crystal:'M12 2 3 9l9 13 9-13ZM3 9h18M12 2 8 9l4 13 4-13Z',
  pin:'M12 22S4 14 4 10a8 8 0 0 1 16 0c0 4-8 12-8 12ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  open:'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
  send:'M20.8 14.1A9 9 0 0 1 9.9 3.2a9 9 0 1 0 10.9 10.9Z M17 3v6m-3-3h6',
  settings:'M4 7h4m4 0h8M4 17h8m4 0h4 M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M16 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  wide:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
  shrink:'M10 4v6H4m16 0h-6V4M4 14h6v6m4 0v-6h6',
  hide:'M5 9l7 7 7-7',
  close:'M6 6l12 12M18 6 6 18',
  coin:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9h6v6H9Z',
  calendar:'M6 5h12q2 0 2 2v11q0 2-2 2H6q-2 0-2-2V7q0-2 2-2M4 10h16M8 3v4m8-4v4',
  folder:'M3 7V5a1 1 0 0 1 1-1h6l3 3h7a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM12 17v-6m-3 3 3-3 3 3',
  undo:'M9 4 3 10l6 6M3 10h10q7 0 7 7v2',
  retry:'M20 7v5h-5m5 0a8 8 0 1 0-2 6',
  check:'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M8 8h.5m3.5 4h.5m3.5 4h.5',
  battle:'M4 4l3 1 12 12-2 2L5 7ZM14 19l5-5m-2 4 3 3M14 8l3-3 3-1-1 3-3 3M5 14l5 5m-6 2 6-6',
}
export function icon(name) {
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg')
  for (const [key,value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true})) svg.setAttribute(key,value)
  const path=document.createElementNS(ns,'path')
  path.setAttribute('d',strokes[name])
  svg.append(path)
  return svg
}
