import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs'
import {join} from 'node:path'

export const key = s => s.mode+' '+s.url
export function watches(dir,clock=Date.now){
 const file=join(dir,'watches.json')
 let state=existsSync(file)?JSON.parse(readFileSync(file)):{jobs:[],alerts:[]}
 function save(next){
  writeFileSync(file+'.tmp',JSON.stringify(next))
  renameSync(file+'.tmp',file)
  state=next
 }
 const get=shot=>state.jobs.find(j=>key(j)===key(shot))
 function update(job,alerts=state.alerts){
  save({jobs:[job,...state.jobs.filter(j=>key(j)!==key(job))],alerts})
 }
 return {
  state:()=>state,get,
  configure(shot,minutes,threshold,enabled){
   if(!Number.isInteger(minutes)||minutes<1||minutes>10080||
    !Number.isFinite(threshold)||threshold<0||threshold>100||typeof enabled!=='boolean')
     throw Error('주기는 1~10080분, 변경률은 0~100%로 입력하세요.')
   const job={...get(shot),url:shot.url,mode:shot.mode,minutes,threshold,enabled,
     next:enabled?clock()+minutes*60000:null}
   update(job)
   return job
  },
  due:()=>state.jobs.filter(j=>j.enabled&&j.next<=clock()).sort((a,b)=>a.next-b.next)[0],
 }
}
