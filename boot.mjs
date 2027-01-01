import {marker,guardedBlock} from './trusted.mjs';
import {execFile,spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {appendFileSync,readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs'
import {promisify} from 'node:util'
import {isIP} from 'node:net'
import {networkInterfaces} from 'node:os'
import {valid,script,list} from './firewall.mjs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const run=promisify(execFile)
const ps=process.env.SystemRoot+'\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'
const alerts=existsSync('journal.json')?JSON.parse(readFileSync('journal.json','utf8')):[]
const dirty = new Map()
function save(file,value){
 dirty.set(file,value)
 try{
 writeFileSync(file+'.tmp',JSON.stringify(value))
 renameSync(file+'.tmp',file)
 dirty.delete(file)
 }catch(error){console.error('Retrying '+file,error.code)}
}
function log(title,detail,level='High',apps=[],time=Date.now()){
 const entry={title,detail,level,time,apps}
 if(title==='IP automatically blocked'){
 try{appendFileSync('automatic-blocks.jsonl',JSON.stringify(entry)+'\n',{flush:true})}
 catch{console.error('Unable to archive automatic block')}
 }
 alerts.push(entry)
 if(alerts.length>200)alerts.shift()
 save('journal.json',alerts)
}
let updated=0, feed=new Set(), pending='', rates=[],sample=0
const handled=new Map()
let lastFeedError=0
const skipped=new Set()
function eligible(ip){
 if(existsSync(marker(ip))){skipped.add(ip);return false}
 if(skipped.delete(ip))handled.delete(ip)
 return !handled.has(ip)||handled.get(ip)<Date.now()
}
async function refresh(){
 try{
 const r=await fetch('https://feodotracker.abuse.ch/downloads/ipblocklist.json',{signal:AbortSignal.timeout(15000),redirect:'error'})
 if(!r.ok)throw Error()
 const entries=await r.json()
 if(!Array.isArray(entries)||entries.length>10000||!entries.every(e=>isIP(e.ip_address)))throw Error()
 feed=new Set(entries.map(e=>e.ip_address).filter(valid))
 updated=Date.now()
 }catch{
 if(Date.now()-Math.max(started,updated)>600000&&Date.now()-lastFeedError>1800000){
 log('Auto-block paused','Cannot refresh Feodo Tracker. Retrying in 30 seconds.','Medium')
 lastFeedError=Date.now()
 }
 }
 setTimeout(refresh,Date.now()-updated<270000?300000:30000)
}
const started=Date.now()
refresh()
function enabled(){return !existsSync('paused') }
async function identify(ip,rows,observed){
 const pids=[...new Set(rows.filter(r=>r.ip===ip).map(r=>Number(r.pid)).filter(n=>Number.isSafeInteger(n)&&n>=0))]
 const names=new Map()
 try{
 const command="[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $cutoff=[DateTimeOffset]::FromUnixTimeMilliseconds("+observed+").UtcDateTime; foreach($id in @("+pids.join(",")+")){try{$p=[Diagnostics.Process]::GetProcessById($id);if($p.StartTime.ToUniversalTime() -le $cutoff){@{id=$p.Id;name=$p.ProcessName}|ConvertTo-Json -Compress}}catch{}};exit 0"
 const {stdout}=await run(ps,['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,timeout:5000})
 for(const line of stdout.trim().split(/\r?\n/)){const p=JSON.parse(line);names.set(p.id,p.name)}
 }catch{}
 return pids.map(pid=>({pid,name:names.get(pid)||null,protocols:[...new Set(rows.filter(r=>r.ip===ip&&Number(r.pid)===pid).map(r=>r.proto))]}))
}
async function inspect(){
 if(!enabled()){handled.clear();return}
 if(pending||Date.now()-updated>600000||Date.now()-sample>8000)return
 const local=new Set(Object.values(networkInterfaces()).flat().map(a=>a.address))
 const ip=rates.find(r=>feed.has(r.ip)&&!local.has(r.ip)&&eligible(r.ip))?.ip
 if(!ip)return
 pending=ip
 const identity=identify(ip,rates,sample)
 try{
 const existing=(await list()).find(r=>r.ip===ip)
 if(existing&&!existing.full)throw Error()
 if(!existing){
 if(!enabled()||Date.now()-updated>600000||!feed.has(ip))return
 await run(ps,['-NoProfile','-NonInteractive','-Command',guardedBlock(ip,script('block',ip))],{windowsHide:true,timeout:30000})
 if(existsSync(marker(ip)))return
 const blockedAt=Date.now()
 if(!(await list()).some(r=>r.ip===ip&&r.full)){if(existsSync(marker(ip)))return;throw Error()}
 log('IP automatically blocked',ip+' / Feodo Tracker match','High',await identity,blockedAt)
 }
 handled.set(ip,Infinity)
 }catch{
 handled.set(ip,Date.now()+300000)
 log('Automatic block failed',ip+' / Review the Windows Firewall rules.','Critical')
 }finally{pending=''}
}
function collect(){
 const child=spawn(fileURLToPath(new URL('./Sensor.exe',import.meta.url)),['0'],{windowsHide:true,stdio:['ignore','pipe','ignore']})
 let rows=[],last=Date.now()
 const watchdog=setInterval(()=>{if(Date.now()-last>15000)child.kill()},5000)
 child.on('error',()=>{})
 child.once('close',()=>{clearInterval(watchdog);setTimeout(collect,5000)})
 createInterface({input:child.stdout}).on('line',line=>{
 const [pid,ip,proto,up,down]=line.split(' ')
 if(pid==='END'){
 last=sample=Date.now()
 rates=rows.map(r=>({...r,up:Math.round(r.up*1000/Math.max(+ip,1)),down:Math.round(r.down*1000/Math.max(+ip,1))}))
 rows=[]
 void inspect()
 }else if(rows.length<10000&&isIP(ip)&&Number.isFinite(+down))rows.push({pid,ip,proto,up:+up,down:+down})
 })
}
function publish(){
 if(dirty.has('journal.json'))save('journal.json',alerts)
 save('live.json',{time:Date.now(),started,sample,updated,pending,enabled:enabled(),rates:Date.now()-sample<8000?rates:[]})
}
collect()
publish()
setInterval(publish,2000)
