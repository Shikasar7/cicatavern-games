import {readFile} from 'node:fs/promises'
const files=[
  "CREATORS.md",
  "LICENSE",
  "NOTICE.md",
  "README.md",
  "board.html",
  "board.js",
  "ferry-lights.webp",
  "folio.css",
  "host.css",
  "index.js",
  "lobby.css",
  "manifest.json",
  "moon-window.webp",
  "resonance.css",
  "sim-art/bistro-day.webp",
  "sim-art/bistro-night.webp",
  "sim-art/bistro-tall-day.webp",
  "sim-art/bistro-tall-night.webp",
  "sim-art/coin.webp",
  "sim-art/estate-day.webp",
  "sim-art/estate-night.webp",
  "sim-art/estate-tall-day.webp",
  "sim-art/estate-tall-night.webp",
  "sim-art/farm-day.webp",
  "sim-art/farm-night.webp",
  "sim-art/farm-tall-day.webp",
  "sim-art/farm-tall-night.webp",
  "sim-art/gate.webp",
  "sim-art/lantern.webp",
  "sim-art/pawn-day.webp",
  "sim-art/pawn-night.webp",
  "sim-art/pawn-tall-day.webp",
  "sim-art/pawn-tall-night.webp",
  "style.css"
]
for(const file of files){
  const expected=await readFile('../'+file)
  const built=await readFile('dist-st/cicatavern-games/'+file)
  if(!expected.equals(built)) throw Error('Build differs: '+file)
}
console.log('Verified', files.length, 'files')
