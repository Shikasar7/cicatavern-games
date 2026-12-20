// Checkpoints belong to this browser, not the character or the ST settings.
// A blocked/quota-limited database must not prevent installing complete files.
let opened
function database() {
  return opened ??= new Promise((resolve,reject)=>{
    const request=indexedDB.open('cicatavern-transfer',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('parts')
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>resolve(request.result)
  })
}
async function access(action) {
  try {
    const db=await database()
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('parts','readwrite')
      const request=action(tx.objectStore('parts'))
      tx.oncomplete=()=>resolve(request.result)
      tx.onabort=()=>reject(tx.error)
    })
  } catch { return undefined }
}

export function browserPart(file) {
  const key=file.sha256+'-'+file.size
  return {
    get:async()=> {
      const part=await access(s=>s.get(key))
      return part?.data instanceof Uint8Array ? part.data : null
    },
    put:data=>access(s=>{
      // At most four unfinished objects. Clean old versions on the next write.
      const read=s.openCursor(), rows=[]
      read.onsuccess=()=>{
        const c=read.result
        if(c) {
          if(c.key!==key) rows.push([c.key,c.value.at])
          c.continue()
        } else {
          rows.sort((a,b)=>b[1]-a[1])
          for(const [id] of rows.slice(3)) s.delete(id)
          s.put({at:Date.now(),data:data.slice()},key)
        }
      }
      return read
    }),
    clear:()=>access(s=>s.delete(key)),
  }
}
