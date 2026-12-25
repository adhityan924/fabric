import test from 'node:test'
import assert from 'node:assert/strict'
import {compare,simulate,choices} from './web/engine.mjs'
const base={model:'72B',device:'H100',tp:2,pp:2,dp:2,link:'compact',batch:32,input:1024,output:64}
const run=opts=>simulate({...base,...opts})

test('72B stage has 40 layers, two sets of four 128-channel heads in BF16',()=>{
  const {ranks,events,stats}=run()
  assert.equal(ranks[0].kvBytes,40*2*4*128*2)
  assert.equal(ranks[0].cacheGB,40*2*4*128*2*16*1088/1e9)
  assert.equal(events.length,64*4*2)
  assert.equal(stats.tps,32*64*1000/stats.ms)
  console.log({stats,peak:run().peakGB})
})
test('input bounds are discrete',()=>{
  for(const k of Object.keys(choices))assert.throws(()=>run({[k]:0}), RangeError)
})
test('capacity veto for unsharded and cache-intensive runs',()=>{
  for(const params of [{tp:1,pp:1},{batch:128,input:8192,dp:1}]){
    const r=run(params)
    assert.equal(r.fits,false)
    assert.equal(r.stats,null)
    assert.equal(r.events.length,0)
  }
})
test('a replica duplicates weights and halves the cache at fixed batch',()=>{
  const a=run(), b=run({dp:4})
  assert.equal(a.ranks[0].weightsGB,b.ranks[0].weightsGB)
  assert.equal(a.ranks[0].cacheGB,b.ranks[0].cacheGB*2)
})
test('each stage serializes work, each sequence waits for previous stage and token',()=>{
  for(const pp of choices.pp){
    const {events,stats}=run({pp,model:'7B'})
    const stageEnd=Array(pp).fill(0),groupEnd=Array(4).fill(0)
    for(const e of events){
      assert.equal(e.start,Math.max(groupEnd[e.group],stageEnd[e.stage]))
      assert.ok(e.end>e.start)
      stageEnd[e.stage]=groupEnd[e.group]=e.end
    }
    assert.equal(stats.ms,Math.max(...groupEnd))
  }
})
test('communication disappears without partitioning',()=>{
  const {stats}=run({model:'7B',tp:1,pp:1})
  assert.equal(stats.networkShare,0)
  assert.ok(Math.abs(stats.idleShare)<1e-10)
})
test('remote send cost and placement reflect eight GPUs per host',()=>{
  const split=run({tp:4,pp:4})
  assert.deepEqual(split.ranks.map(r=>r.node),[0,0,1,1])
  assert.ok(split.events[4].sendMs>split.events[0].sendMs)
  assert.ok(run({link:'separate'}).stats.firstMs>run().stats.firstMs)
})
test('slower GPU takes longer, same memory',()=>{
  const h=run(),a=run({device:'A100'})
  assert.ok(a.stats.ms>h.stats.ms)
  assert.equal(a.peakGB,h.peakGB)
})
test('constant GPU count and sorted comparison',()=>{
  const rows=compare(base)
  assert.equal(rows.length,7)
  assert.ok(rows.every(r=>r.tp*r.pp*r.dp===8))
  for(let i=1;i<rows.length;i++)assert.ok((rows[i-1].stats?.tps||0)>=(rows[i].stats?.tps||0))
})

test('eight GPUs can rescue the long context workload by switching to wider tensor groups',()=>{
  const config={...base,batch:128,input:8192}
  const blocked=simulate(config)
  const candidates=compare(config)
  assert.equal(blocked.fits,false)
  assert.ok(candidates.some(x=>x.stats))
  assert.ok(candidates[0].peakGB<80)
  console.log({blockedGB:blocked.peakGB,alternative:candidates[0]})
})
test('prompt compute and later cache bandwidth have different limits',()=>{
  const {events}=run()
  assert.ok(events[0].computeMs>events[0].memoryMs)
  assert.ok(events.at(-1).computeMs<events.at(-1).memoryMs)
  const tail=events.filter(e=>e.stage===0&&e.token>1&&e.group===0)
  assert.ok(tail.at(-1).memoryMs>tail[0].memoryMs)
  assert.equal(tail[0].sendMs,0.002+4*8192*2/(450*.7*1e6))
})
test('total weights are conserved over every tensor and pipeline partition',()=>{
  for(const tp of choices.tp)for(const pp of choices.pp){
    const {ranks}=run({tp,pp})
    const weights=ranks.reduce((s,r)=>s+tp*r.weightsGB,0)
    assert.ok(Math.abs(weights-2*(80*(2*8192**2 + 2*8192*1024 + 3*8192*29568)+2*152064*8192)/1e9)<1e-8)
  }
})
