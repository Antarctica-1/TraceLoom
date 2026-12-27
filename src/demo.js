export function demo(base=false) {
  const sequence=[
    ['app','/',200,110],['app','/main.js',200,170],['cdn','/style.css',200,80],
    ['api','/v2/session',200,90],['api','/v2/profile/17',200,base?120:740],
    ['api','/v2/orders',base?200:401,base?180:360],['api','/v2/refresh',base?200:503,base?90:1120],
    ['cdn','/icon.png',200,60],['api','/v2/orders',base?200:401,240],
    ['api','/v2/cart',200,130],['api','/v2/summary',200,base?160:620],
    ['app','/settings',200,100]]
  if(!base) sequence.push(['api','/v2/orders',401,280])
  return {log:{version:'1.2',creator:{name:'Synthetic',version:'1'},entries:sequence.map(([site,path,status,time],i)=>({
    startedDateTime:new Date(Date.UTC(2026,4,1)+[0,120,130,260,380,410,790,880,1950,2010,2130,2220,2800][i]).toISOString(),time,
    timings:{send:0,wait:time-20,receive:20},
    request:{method:path.endsWith('refresh')?'POST':'GET',url:'https://'+site+'.example.invalid'+path+'?account=private-demo',
      headers:[{name:'X-Demo',value:'private-demo'}],cookies:[{name:'sid',value:'private-demo'}],queryString:[]},
    response:{status,headers:[],content:{text:'{"user":"private-demo"}'}},_internal:'private-demo'
  }))}}
}

export function growthDemo(base=false){
  const steps=base?['catalog','cart','review']:['cart','delivery','review','catalog']
  return {log:{entries:steps.map((step,i)=>({
    startedDateTime:new Date(1760000000000+i*500).toISOString(),
    request:{method:'GET',url:'https://fixture.invalid/state'},
    response:{status:!base&&step==='cart'?503:200},time:!base&&step==='cart'?950:100,
    _traceloomOperation:step,
    _initiator:{stack:{callFrames:[{url:'https://fixture.invalid/app.js',functionName:'loadState'}]}}
  }))}}
}

export function contextDemo(base=false){
  const log=demo(base).log
  const rows=log.entries
  const prefix=base?'normal':'current'
  rows[3]._requestId=prefix+'-session'
  rows[4]._requestId=prefix+'-profile'
  for(const [i,side] of [[5,base?0:1],[8,base?1:0]]){
    const url='https://app.example.invalid/'+(side?'profile':'session')+'.js'
    rows[i]._initiator={requestId:prefix+(side?'-profile':'-session'),type:'script',
      stack:{callFrames:[{url,functionName:side?'loadProfile':'loadSession'}]}}
    rows[i]._traceloomOperation='checkout'
  }
  if(!base){
    rows[12]._initiator={requestId:prefix+'-session',type:'script',
      stack:{callFrames:[{url:'https://app.example.invalid/retry.js',functionName:'retry'}]}}
    rows[12]._traceloomOperation='retry'
  }
  return {log}
}

export function gqlDemo(base=false){
  const doc=demo(true)
  const e=doc.log.entries[5]
  e.request.url='https://api.example.invalid/graphql'
  e.request.method='POST'
  e.request.postData={mimeType:'application/json',text:JSON.stringify({operationName:'Orders',query:'query Orders { orders { id } }'})}
  e.response.content={mimeType:'application/json',text:JSON.stringify(base?{data:{orders:[]}}:{errors:[{message:'Synthetic timeout'}]})}
  if(!base)doc.log.entries.pop()
  return doc
}
