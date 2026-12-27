// Use around non-overlapping awaited actions in one Playwright context.
// Only requests started inside the marked interval receive a label.
export function operationRecorder(clock=Date.now){
  const windows=[]
  let busy=false
  return {
    async step(name,action){
      if(busy||typeof name!=='string'||!name.trim()||name.length>64)throw Error('Use one named step at a time')
      busy=true
      const start=clock()
      try{
        const result=await action()
        windows.push({start,end:clock(),name:name.trim()})
        return result
      }finally{busy=false}
    },
    annotate(har){
      if(busy)throw Error('Wait for the active step')
      for(const entry of har.log.entries){
        const t=Date.parse(entry.startedDateTime)
        const hits=windows.filter(w=>w.start<=t&&t<w.end)
        if(hits.length===1&&!entry._traceloomOperation)entry._traceloomOperation=hits[0].name
      }
      return har
    }
  }
}
