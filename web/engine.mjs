export const models = {
  '72B': {layers:80, width:8192, kvHeads:8, ffn:29568},
  '7B': {layers:28, width:3584, kvHeads:4, ffn:18944}
}
export const devices = {
  H100:{dense:989, hbm:3350, link:900},
  A100:{dense:312, hbm:2039, link:600}
}
export const assumptions = {
  capacityGB:80, reserveGB:8, computeFraction:.45, memoryFraction:.70,
  networkFraction:.7, localUs:2, remoteUs:8, remoteGBps:50,
  bytes:2, headSize:128, vocab:152064, microbatches:4
}
export const choices = {
  model:Object.keys(models), device:Object.keys(devices),
  tp:[1,2,4],pp:[1,2,4],dp:[1,2,4], link:['compact','separate'],
  batch:[16,32,64,128], input:[128,512,1024,2048,4096,8192], output:[16,32,64,128,256]
}
const a = assumptions

function budget(c, stage) {
  const m = models[c.model]
  const layers = m.layers / c.pp
  const kv = m.kvHeads * a.headSize
  const perLayer = m.width*(2*m.width + 2*kv + 3*m.ffn)
  const embedding = a.vocab*m.width
  const params = (layers*perLayer + embedding*((stage===0)+(stage===c.pp-1))) / c.tp
  const weightsGB = params * a.bytes / 1e9
  const kvBytes = 2 * layers * kv * a.bytes / c.tp
  const cacheGB = kvBytes * (c.input+c.output) * c.batch/c.dp / 1e9
  const node = c.link==='separate'?stage:Math.floor(stage*c.tp/8)
  return {stage, node, layers, weightsGB, cacheGB, totalGB:weightsGB+cacheGB+a.reserveGB,
    kvBytes, blockParams:layers*perLayer/c.tp, headParams:stage===c.pp-1 ? embedding/c.tp : 0}
}

function operation(c, ranks, stage, token) {
  const {dense,hbm,link} = devices[c.device]
  const {width} = models[c.model]
  const r = ranks[stage]
  const size = c.batch / c.dp / a.microbatches
  const count = token===1 ? c.input : 1
  const context = c.input+token-1
  const flops = size*(2*(count*r.blockParams + r.headParams)
    + 4*width*r.layers/c.tp*(token===1?count*(count+1)/2:context))
  const traffic = (r.blockParams+r.headParams)*a.bytes + size*context*r.kvBytes
  const computeMs = flops / (dense*a.computeFraction*1e9)
  const memoryMs = traffic / (hbm*a.memoryFraction*1e6)
  const payload = width*count*size*a.bytes
  const localRate = link/2*a.networkFraction*1e6
  const hops = 2*(c.tp-1)
  const reduceMs = 2*r.layers*hops*(a.localUs/1000 + payload/c.tp/localRate)
  const next = ranks[stage+1]
  const remote = next && next.node!==r.node
  const sendMs = !next ? 0 : remote ?
    a.remoteUs/1000 + payload/(a.remoteGBps*a.networkFraction*1e6) :
    a.localUs/1000 + payload/localRate
  return {computeMs, memoryMs, reduceMs, sendMs}
}

export function simulate(config) {
  for(const [key,options] of Object.entries(choices)){
    if(!options.includes(config[key]))throw RangeError('Unsupported '+key)
  }
  const {tp,pp,dp,output,batch} = config
  const ranks = Array.from({length:pp},(_,i)=>budget(config,i))
  const peakGB = Math.max(...ranks.map(r=>r.totalGB))
  const result = {config, ranks, peakGB, gpus:tp*pp*dp, nodes:dp*(1+ranks.at(-1).node),
    fits:peakGB<=a.capacityGB, stats:null, events:[]}
  if(!result.fits)return result

  const free = Array(pp).fill(0)
  const ready = Array(a.microbatches).fill(0)
  const first = []
  let active = 0, comm = 0
  for(let token=1;token<=output;token++){
    for(let stage=0;stage<pp;stage++){
      const costs = operation(config,ranks,stage,token)
      const local = Math.max(costs.computeMs,costs.memoryMs)
      const transfer = costs.reduceMs+costs.sendMs
      for(let group=0;group<ready.length;group++){
        const start = Math.max(ready[group],free[stage])
        const end = start + local + transfer
        result.events.push({stage, token, group, start, end, ...costs})
        ready[group] = free[stage] = end
        active += local+transfer
        comm += transfer
        if(stage===pp-1 && token===1)first.push(end)
      }
    }
  }
  const ms = ready.at(-1)
  result.stats = {ms, tps:1000*batch*output/ms, firstMs:first.at(-1),
    idleShare:Math.max(0,1-active/(ms*pp)), networkShare:comm/active}
  return result
}

export function compare(config) {
  const alternatives = []
  for(const tp of choices.tp)for(const pp of choices.pp)for(const dp of choices.dp){
    if(tp*pp*dp!==config.tp*config.pp*config.dp)continue
    const {stats,peakGB,nodes} = simulate({...config,tp,pp,dp})
    alternatives.push({tp,pp,dp,nodes,peakGB,stats})
  }
  return alternatives.sort((a,b)=>(b.stats?.tps||0)-(a.stats?.tps||0))
}
