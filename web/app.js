import {choices, devices, models, assumptions, simulate, compare} from './engine.mjs'

const $ = id => document.getElementById(id)
const base = {model:'72B',device:'H100',tp:2,pp:2,dp:2,link:'compact',batch:32,input:1024,output:64}
const presets = {balanced:base, large:{...base,input:8192,batch:128}, small:{...base,model:'7B',pp:1,tp:1,dp:4}}
const fields = {
  model:'Model',device:'Accelerator',tp:'Tensor parallel',pp:'Pipeline stages',
  dp:'Data replicas',link:'Stage placement',batch:'Concurrent requests',input:'Prompt tokens',output:'Output tokens'
}
const display = (key,v) => {
  if(key==='model')return 'Qwen2.5 · '+v
  if(key==='device')return v+' SXM · 80 GB'
  if(key==='link')return v==='compact'?'Pack up to 8 GPUs':'Separate hosts'
  return v.toLocaleString('en-US')
}
const gb = n => n.toFixed(1)+' GB'
const ms = n => n.toFixed(n<10?2:1)+' ms'
const pct = n => (n*100).toFixed(1)+'%'
const seconds = n => (n/1000).toFixed(2)+' s'
const total = e => e.reduceMs+e.sendMs
let config = {...base}
let run, layouts

for(const [key,label] of Object.entries(fields)){
  if(key==='tp'||key==='batch')$('config').insertAdjacentHTML('beforeend',`<h3>${key==='tp'?'Parallelism':'Workload'}</h3>`)
  const opts=choices[key]
  const options=opts.map(v=>`<option value="${v}">${display(key,v)}</option>`).join('')
  if(['tp','pp','dp'].includes(key)){
    $('config').insertAdjacentHTML('beforeend',`<div class="row split"><span>${label}</span>
      <div role="group" aria-label="${label}" id="${key}" class="push">${opts.map(n=>`<button value="${n}" aria-label="${label} ${n}">${n}</button>`).join('')}</div></div>`)
    $(key).onclick=e=>{
      if(e.target.tagName==='BUTTON')change({[key]:+e.target.value})
    }
  }else if(typeof opts[0]==='number'){
    $('config').insertAdjacentHTML('beforeend',`<label>${label}<output id="${key}Value" for="${key}"></output>
      <input type="range" aria-label="${label}" min="0" max="${opts.length-1}" step="1" id="${key}"></label>`)
    $(key).oninput=e=>change({[key]:opts[e.target.value]})
  }else{
    $('config').insertAdjacentHTML('beforeend',`<label>${label}<select id="${key}">${options}</select></label>`)
    $(key).onchange=e=>change({[key]:e.target.value})
  }
}
for(const [id,preset] of Object.entries(presets))$(id).onclick=()=>change(preset)

const compact=matchMedia('(max-width:880px)')
function expand(open){
  $('toggle').hidden=!compact.matches
  $('toggle').setAttribute('aria-expanded',open)
  $('toggle').textContent=open?'Collapse':'Edit'
  $('config').hidden=!open
}
compact.onchange=()=>expand(!compact.matches)
$('toggle').onclick=()=>expand($('config').hidden)
expand(!compact.matches)
function sync(){
  for(const [k,v] of Object.entries(config)){
    if($(k).tagName==='SELECT')$(k).value=v
    else if($(k).tagName==='INPUT'){
      $(k).value=choices[k].indexOf(v)
      $(k).setAttribute('aria-valuetext',display(k,v))
      $(k+'Value').textContent=display(k,v)
    }else for(const button of $(k).children)button.setAttribute('aria-pressed',+button.value===v)
  }
  for(const [id,p] of Object.entries(presets))$(id).setAttribute('aria-pressed',Object.keys(p).every(k=>p[k]===config[k]))
  $('link').disabled=config.pp===1
}

const repeat=(count,draw)=>Array.from({length:count},(_,i)=>draw(i)).join('')
function circuit(){
  return `<defs>
    <linearGradient id="substrate" x2=".25" y2="1">
      <stop stop-color="#44726d"/><stop offset=".13" stop-color="#23443f"/><stop offset="1" stop-color="#092520"/>
    </linearGradient>
    <linearGradient id="steel" x2=".7" y2="1">
      <stop stop-color="#ecfff5"/><stop offset=".35" stop-color="#87afa3"/><stop offset=".6" stop-color="#385751"/><stop offset="1" stop-color="#bad3c8"/>
    </linearGradient>
    <linearGradient id="silicon" x2=".9" y2=".7">
      <stop stop-color="#ffffff"/><stop offset=".28" stop-color="currentColor"/><stop offset=".88" stop-color="#0a302c"/><stop offset="1" stop-color="currentColor"/>
    </linearGradient>
    <pattern id="tiles" width="5" height="5" patternUnits="userSpaceOnUse">
      <rect width="4" height="4" rx=".6" fill="#073431" opacity=".58"/>
    </pattern>
    <g id="chip">
      <rect x="-51" y="-35" width="102" height="74" rx="5" fill="#030f12" stroke="#52766c"/>
      <rect x="-51" y="-37" width="102" height="70" rx="5" fill="url(#substrate)" stroke="#789e90"/>
      ${[-1,1].map(side=>`<g transform="scale(${side} 1)">
        <path stroke="#8ab9a2" stroke-width=".7" fill="none" d="M50 -9h-6l-9 -9M50 8h-6l-9 9M50 -4h-8l-7 -7M50 3h-8l-7 7M50 0H35"/>
        ${repeat(2,j=>`<circle cx="45" cy="${j*58-31}" r="2.3" stroke="#82a497" fill="#031a1b"/>
        ${repeat(8,i=>`<rect x="${i*4+3}" y="${j*60-34}" width="2.7" height="3.6" fill="${i%2?'#af9e66':'#789d91'}"/>`)}`)}
      </g>`).join('')}
      </g>
    <g id="package"><rect x="-36" y="-27" width="72" height="52" rx="3" fill="url(#steel)"/>
      <rect x="-32" y="-24" width="64" height="46" rx="2" fill="#0b2526"/>
      ${repeat(6,i=>`<rect x="${i<3?-30:20}" y="${i%3*14-21}" width="10" height="12" rx="1" fill="#25443d" stroke="#8bb2a9"/>`)}
      </g>
    <g id="die"><rect x="-17" y="-20" width="34" height="38" fill="url(#silicon)" stroke="currentColor"/>
      <rect x="-17" y="-20" width="34" height="38" fill="url(#tiles)"/>
      <path d="M-16 -1H16M0-19V17" stroke="#0a3c38" stroke-width="2"/>
    </g>
  </defs>`
}

function scrollCue(){
  $('pan').hidden=!$('pan').childElementCount||$('map').scrollWidth<=$('map').clientWidth
}
new ResizeObserver(scrollCue).observe($('map'))
function map(){
  const {tp,pp,dp,device}=config
  const width=Math.max(224,tp*134+36)
  const gap=110
  const view=pp*width+(pp-1)*gap+110
  const height=48+dp*169
  const boards=repeat(dp,d=>{
    const y=40+d*169
    return `<text x="43" y="${y+60}" class="replica">DP 0${d+1}</text>
      <text x="43" y="${y+81}" class="host">${config.batch/dp} req</text>`+
    run.ranks.map(r=>{
      const x=88+r.stage*(width+gap)
      const next=run.ranks[r.stage+1]
      const remote=next&&next.node!==r.node
      const host=d*run.nodes/dp+r.node+1
      const label=`Stage ${r.stage+1} · Layers ${r.layers*r.stage+1}–${r.layers*(r.stage+1)}`
      return `<g transform="translate(${x},${y})" data-stage="${r.stage}"
        ${run.fits?`role="button" tabindex="0" aria-label="Inspect stage ${r.stage+1} on host ${host}"`:''}>
        ${!d?`<text x="${width/2}" y="-13">${label}</text>`:''}
        <rect class="plate" width="${width}" height="150" rx="8"/>
        <path class="locator" d="M-4 15V-4H15M${width-15} -4h19v19M-4 135v19h19M${width-15} 154h19v-19"/>
        <text x="14" y="21" class="host" style="text-anchor:start">Host ${host}${tp>1?' · NVLink':''}</text>
        <text x="${width-14}" y="21" class="phase" style="text-anchor:end">${run.fits?'Idle':gb(r.totalGB)}</text>
        ${repeat(tp,i=>{
          const cx=width/2+134*(i-(tp-1)/2)
          return `${i<tp-1?`<path d="M${cx+51} 62h32m-32 5h32m-32 5h32m-32 5h32m-32 5h32" stroke="currentColor" class="bus"/>`:''}
            <g transform="translate(${cx},72)" class="assembly">
              <use href="#chip"/>
              <use href="#package" class="carrier"/>
              <use href="#die" class="wafer"/>
            </g>
            <text x="${cx}" y="132" class="number">GPU ${String((d*pp+r.stage)*tp+i).padStart(2,'0')}</text>`
        })}
        <rect x="12" y="143" width="${width-24}" height="2" fill="#37635b"/>
        <rect x="12" y="143" width="${width-24}" class="progress" height="2" fill="currentColor"/>
        ${next?`<g class="interconnect ${remote?'remote':''}">
          <path fill="none" d="M${width} 72h${gap}m-18-5 7 5-7 5" stroke="currentColor" stroke-width="2"/>
          <path fill="none" d="M${width} 67h${gap}m-${gap} 10h${gap}" stroke="currentColor" opacity=".38"/>
          <text x="${width+gap/2}" y="54" class="wire">${remote?'NIC':'Local'}</text>
          <text x="${width+gap/2}" y="101" class="handoff"></text>
        </g>`:''}
      </g>`
    }).join('')
  })
  $('hardware').textContent=run.gpus+' × '+device+' · '+run.nodes+(run.nodes===1?' host':' hosts')
  $('map').innerHTML=`<svg viewBox="0 0 ${view} ${height}" style="min-width:${view*.82}px;max-height:${height*1.09}px" role="group" aria-label="${dp} replicas. Each uses ${pp} stages with ${tp} GPUs per stage.">
    ${circuit()}${boards}</svg>`
  $('pan').innerHTML=run.fits&&pp>1?run.ranks.map(r=>
    `<button value="${r.stage}">Stage ${r.stage+1}</button>`).join(''):''
  scrollCue()
}

function memory(){
  const {peakGB,fits}=run
  const peak=run.ranks.find(r=>r.totalGB===peakGB)
  const parts=[['Weights',peak.weightsGB],['KV cache',peak.cacheGB],['Reserved',assumptions.reserveGB],['Free',Math.max(0,80-peakGB)]]
  $('capacity').textContent=gb(peakGB)+' / 80 GB'
  $('capacity').className='push '+(fits?'':'bad')
  $('memory').innerHTML=`<div class="bar">${parts.map(([,v])=>`<i style="width:${100*v/Math.max(80,peakGB)}%"></i>`).join('')}
    ${fits?'':'<b style="left:'+8000/peakGB+'%"></b>'}</div>
    <div class="row parts">${parts.map(([name,v])=>`<span>${name} <strong>${gb(v)}</strong></span>`).join('')}</div>`
  $('warning').textContent=fits?'':`Over capacity by ${gb(peakGB-80)} per peak GPU. Increase the tensor width or pipeline depth, or shorten the prompt. Timing estimates are unavailable.`
  $('warning').hidden=fits
}

function timeline(){
  $('trace').hidden=$('play').hidden=!run.fits
  if(!run.fits){
    $('wiring').textContent='Capacity exceeded. No operations scheduled.'
    return
  }
  const {events,stats}=run
  events.sort((a,b)=>a.start-b.start||a.stage-b.stage)
  const scale=v=>v*1000/stats.ms
  $('trace-note').textContent=`One replica · ${config.batch/config.dp/4} requests per microbatch · ${pct(stats.idleShare)} idle · ${pct(stats.networkShare)} of busy time in communication`
  const axis=[0,.25,.5,.75,1].map(n=>`<span>${seconds(n*stats.ms)}</span>`).join('')
  const tracks=run.ranks.map(r=>{
    const bars=events.filter(e=>e.stage===r.stage).map(e=>{
      const end=e.end-total(e)
      return `<rect x="${scale(e.start)}" width="${scale(end-e.start)}" height="23" fill="${e.token===1?'#00816d':'#8e83df'}"/><rect x="${scale(end)}" width="${scale(total(e))}" height="23" fill="#e38938"/>`
    }).join('')
    return `<div class="track"><span>S${r.stage+1}</span><svg viewBox="0 0 1000 23" data-lane="${r.stage}" preserveAspectRatio="none" aria-hidden="true">${bars}<path class="pin" stroke="#092b2a" stroke-width="3" vector-effect="non-scaling-stroke" d="M0 0V23"/></svg></div>`
  }).join('')
  $('timeline').innerHTML=tracks+'<div class="axis">'+axis+'</div>'
  $('cursor').max=events.length-1
  inspect(events.findIndex(e=>e.stage===config.pp-1 && e.token===1))
}

let timer,resume
function stop(){
  clearInterval(timer)
  timer=null
  $('play').textContent='Play trace'
}
function select(index){
  stop()
  inspect(index)
}

function inspect(index,time){
  const e=run.events[index]
  const at=time??(e.start+e.end)/2
  resume=time
  const phase=op=>op.token===1?'Prefill':'Decode '+(op.token-1)
  $('cursor').value=index
  $('cursor').setAttribute('aria-valuetext',`Stage ${e.stage+1}, ${phase(e)}, microbatch ${e.group+1}`)
  $('prev').disabled=index===0
  $('next').disabled=index===run.events.length-1
  for(const button of $('pan').children)button.setAttribute('aria-pressed',+button.value===e.stage)
  const live=run.events.filter(x=>x.start<=at&&x.end>at)
  for(const g of document.querySelectorAll('[data-stage]')){
    const op=live.find(x=>x.stage===+g.dataset.stage)
    g.classList.toggle('active',!!op)
    g.classList.toggle('decode',op?.token>1)
    g.classList.toggle('chosen',e.stage===+g.dataset.stage)
    g.setAttribute('aria-pressed',e.stage===+g.dataset.stage)
    g.querySelector('.phase').textContent=op?phase(op)+' · B'+(op.group+1):'Idle'
    g.querySelector('.progress').style.transform='scaleX('+(op?(at-op.start)/(op.end-op.start):0)+')'
    const link=g.querySelector('.handoff')
    if(link)link.textContent=op?(op.sendMs*1000).toFixed(1)+' µs':''
  }
  document.querySelectorAll('.pin').forEach(line=>line.setAttribute('transform',`translate(${at*1000/run.stats.ms},0)`))
  $('wiring').innerHTML=`<strong>${seconds(at)}</strong>`+live.map(x=>`<span class="${x===e?'selected':''}">S${x.stage+1} · ${phase(x)} · Batch ${x.group+1}</span>`).join('')
  const limit=total(e)>Math.max(e.computeMs,e.memoryMs)?'Communication':e.computeMs>e.memoryMs?'Compute':'Memory'
  $('explain').innerHTML=`<strong>Stage ${e.stage+1} · ${phase(e)} · Microbatch ${e.group+1}</strong><span>${ms(e.end-e.start)} · ${limit} bound</span>
    <p>Local time is the longer of compute (${ms(e.computeMs)}) and memory (${ms(e.memoryMs)}). Add ${ms(e.reduceMs)} in reductions and ${ms(e.sendMs)} in handoff.</p>`
}
$('play').onclick=()=>{
  if(timer)return stop()
  let index=+$('cursor').value
  if(index===run.events.length-1&&resume===undefined)index=0
  const begin=resume??run.events[index].start
  const start=performance.now()
  $('play').textContent='Pause'
  timer=setInterval(()=>{
    const time=begin+run.stats.ms*(performance.now()-start)/18000
    if(time>=run.stats.ms)return select(run.events.length-1)
    while(run.events[index+1]?.start<=time)index++
    while(index>0&&run.events[index].end<=time)index--
    inspect(index,time)
  },80)
}

function pickStage(target){
  if(!target||!run.fits)return
  const stage=+target.dataset.stage
  const ref=run.events[+$('cursor').value]
  select(run.events.findIndex(op=>op.stage===stage&&op.token===ref.token&&op.group===ref.group))
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const parts=target.querySelectorAll('.carrier,.wafer')
    for(const [i,part] of parts.entries()){
      part.getAnimations().forEach(a=>a.cancel())
      const offset=i%2?'13px -14px':'-7px 8px'
      part.animate({translate:['0 0',offset,offset,'0 0']},
                   {duration:820,delay:Math.floor(i/2)*32,easing:'cubic-bezier(.4,0,.2,1)'})
    }
    $('explain').animate({opacity:[.45,1],translate:['0 5px','0 0']},{duration:240,easing:'ease-out'})
  }
}
$('pan').onclick=e=>{
  const button=e.target.closest('button')
  if(!button)return
  const target=$('map').querySelector(`[data-stage="${button.value}"]`)
  pickStage(target)
  const map=$('map')
  const plate=target.querySelector('.plate').getBoundingClientRect()
  const offset=plate.x+plate.width/2-map.getBoundingClientRect().x-map.clientWidth/2
  map.scrollBy({left:offset,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}
$('map').onclick=e=>pickStage(e.target.closest('[data-stage]'))
$('map').onkeydown=e=>{
  if(e.target.closest('[data-stage]')&&['Enter',' '].includes(e.key)){
    e.preventDefault()
    pickStage(e.target.closest('[data-stage]'))
  }
}
$('cursor').oninput=e=>select(+e.target.value)
$('prev').onclick=()=>select(+$('cursor').value-1)
$('next').onclick=()=>select(+$('cursor').value+1)
$('timeline').onclick=e=>{
  const svg=e.target.closest('svg')
  if(!svg)return
  const bounds=svg.getBoundingClientRect()
  const time=(e.clientX-bounds.left)/bounds.width*run.stats.ms
  const i=run.events.findIndex(x=>x.stage===+svg.dataset.lane && x.start<=time && x.end>time)
  if(i>=0)select(i)
}

function change(update){
  stop()
  config={...config,...update}
  sync()
  run=simulate(config)
  layouts=compare(config)
  const {stats}=run
  const metrics=[['Output rate',stats?stats.tps.toFixed(1):'N/A','tok/s'],
    ['Slowest first token',stats?seconds(stats.firstMs):'N/A',''],['Burst duration',stats?seconds(stats.ms):'N/A',''],
    ['Memory fit',run.fits?'Fits':'Blocked','']]
  $('metrics').innerHTML=metrics.map(([label,value,unit])=>`<div><span>${label}</span><b>${value}</b> ${stats?unit:''}</div>`).join('')
  $('metrics').classList.toggle('blocked',!run.fits)
  map()
  memory()
  timeline()
  $('compare').textContent='Compare layouts · '+run.gpus+' GPUs'
  $('table').innerHTML=layouts.map(({tp,pp,dp,nodes,peakGB,stats},i)=>{
    const active=config.tp===tp&&config.pp===pp&&config.dp===dp
    const ratio=stats?100*stats.tps/layouts[0].stats.tps:0
    return `<tr class="${active?'current':''}"><td><button data-row="${i}" aria-pressed="${active}">TP ${tp} · PP ${pp} · DP ${dp}</button></td>
      <td>${nodes}</td><td>${gb(peakGB)}</td><td><i style="width:${ratio}px"></i>${stats?stats.tps.toFixed(1)+' tok/s':'Blocked'}</td>
      <td>${stats?seconds(stats.firstMs):'N/A'}</td><td>${stats?pct(stats.networkShare):'N/A'}</td></tr>`
  }).join('')
  const gpu=devices[config.device]
  const m=models[config.model]
  const target=config.device.toLowerCase()
  $('source').innerHTML=`<a href="https://www.nvidia.com/en-us/data-center/${target}/">NVIDIA ${config.device} SXM</a> · ${gpu.dense} dense BF16 TFLOP/s, ${gpu.hbm} GB/s memory bandwidth, ${gpu.link} GB/s bidirectional NVLink.
    <a href="https://huggingface.co/Qwen/Qwen2.5-${config.model}/blob/main/config.json">Qwen2.5 ${config.model}</a> · ${m.layers} layers, ${m.width} hidden dimensions, ${m.kvHeads} key/value heads.`
}

$('table').onclick=e=>{
  const button=e.target.closest('button')
  if(!button)return
  const {tp,pp,dp}=layouts[+button.dataset.row]
  change({tp,pp,dp})
  $('metrics').focus({preventScroll:true})
  $('metrics').scrollIntoView({block:'start'})
}
$('export').onclick=()=>{
  const data={kind:'Analytical estimates, no GPU measurements',device:devices[config.device],
    model:models[config.model],assumptions,run,layouts}
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
  link.download='fabric-'+config.model+'-'+config.device+'.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
change(base)
