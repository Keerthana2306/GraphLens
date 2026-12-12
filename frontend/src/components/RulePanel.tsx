import {useState} from 'react'
import {api} from '../api'
import type {RuleCandidate,RuleSuggestion} from '../api'
export default function RulePanel({disabled,onApproved}:{disabled:boolean;onApproved:()=>void}){
 const [open,setOpen]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(''),[rows,setRows]=useState<RuleCandidate[]>([]),[drafts,setDrafts]=useState<Record<string,RuleSuggestion>>({})
 async function load(){
  setOpen(true);setLoading(true);setError('')
  try{setRows(await api.ruleCandidates())}catch(e){setError((e as Error).message)}finally{setLoading(false)}
 }
 async function generate(){
  setLoading(true);setError('')
  try{
   const ids=rows.filter(r=>r.status==='pending'&&!drafts[r.id]?.text).slice(0,8).map(r=>r.id)
   if(!ids.length)return
   const result=await api.ruleSuggestions(ids)
   setDrafts(old=>({...old,...Object.fromEntries(result.rules.map(r=>[r.id,r]))}))
  }catch(e){setError((e as Error).message)}finally{setLoading(false)}
 }
 async function review(r:RuleCandidate,decision:'approved'|'rejected'){
  setLoading(true);setError('')
  try{
   const text=drafts[r.id]?.text||''
   await api.reviewRule(r.id,decision,text)
   setRows(old=>old.map(x=>x.id===r.id?{...x,status:decision,text}:x))
   if(decision==='approved')onApproved()
  }catch(e){setError((e as Error).message)}finally{setLoading(false)}
 }
 return <div className="rule-panel"><button disabled={disabled||loading} onClick={()=>open?setOpen(false):void load()}>Business rules</button>
 {open&&<div className="import-dialog rule-dialog" role="dialog" aria-label="Business rule review">
 <div className="source-heading"><h3>Business rule review</h3><button disabled={loading} onClick={()=>setOpen(false)}>Close</button></div>
 <p className="muted">Review simple IF blocks captured during import. Approve only descriptions supported by source. AI suggestions are not verified rules.</p>
 <button disabled={loading||!rows.some(r=>r.status==='pending'&&!drafts[r.id]?.text)} onClick={generate}>{loading?'Processing…':'Suggest rules with AI (up to 8)'}</button>
 {error&&<p role="alert">{error}</p>}
 {!loading&&!rows.length&&<p>No captured IF blocks. Re-import older applications using the updated importer.</p>}
 {rows.map(r=><section className="rule-review-card" key={r.id}>
 <div className="source-heading"><strong>{r.program} · {r.file}:{r.line}</strong><small>{r.status}</small></div>
 <pre>{r.snippet}</pre>
 {r.status==='pending'?<>
 <small>{drafts[r.id]?.source==='gemini'?'Gemini suggestion — review required':drafts[r.id]?.source==='openai'?'OpenAI suggestion — review required':'Enter a source-backed description manually or request an AI suggestion.'}</small>
 {drafts[r.id]?.reason&&<p role="status" className="muted">{drafts[r.id].reason}</p>}
 <textarea aria-label={'Rule description for '+r.program} maxLength={300} rows={3} disabled={loading} value={drafts[r.id]?.text||''} onChange={e=>setDrafts(old=>({...old,[r.id]:{id:r.id,text:e.target.value,source:'manual'}}))}/>
 <div className="source-heading"><button disabled={loading} onClick={()=>void review(r,'rejected')}>Reject</button><button className="primary" disabled={loading||!drafts[r.id]?.text.trim()} onClick={()=>void review(r,'approved')}>Approve rule</button></div>
 </>:<p>{r.text||'Rejected by reviewer'}</p>}
 </section>)}
 </div>}</div>
}
