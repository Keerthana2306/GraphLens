import {useState} from 'react'
import {api} from '../api'
import type {RuleCandidate,RuleSuggestion,BusinessRule,Node} from '../api'
export default function RulePanel({disabled,onApproved,demo,onExplore}:{disabled:boolean;onApproved:()=>void;demo:boolean;onExplore:(n:Node)=>void}){
 const [open,setOpen]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(''),[rows,setRows]=useState<RuleCandidate[]>([]),[drafts,setDrafts]=useState<Record<string,RuleSuggestion>>({})
 const [rules,setRules]=useState<BusinessRule[]>([]),[tab,setTab]=useState<'browse'|'review'>('browse'),[query,setQuery]=useState('')
 async function load(){
  setOpen(true);setLoading(true);setError('')
  try{const [existing,candidates]=await Promise.all([api.businessRules(),demo?Promise.resolve([]):api.ruleCandidates()]);setRules(existing);setRows(candidates)}catch(e){setError((e as Error).message)}finally{setLoading(false)}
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
   if(decision==='approved'){onApproved();setRules(await api.businessRules())}
  }catch(e){setError((e as Error).message)}finally{setLoading(false)}
 }
 return <div className="rule-panel"><button disabled={disabled||loading} onClick={()=>open?setOpen(false):void load()}>Business rules</button>
 {open&&<div className="import-dialog rule-dialog" role="dialog" aria-label="Business rules">
 <div className="source-heading"><h3>Business rules</h3><button disabled={loading} onClick={()=>setOpen(false)}>Close</button></div>
 <div className="impact-buttons"><button disabled={loading} className={tab==='browse'?'active':''} onClick={()=>setTab('browse')}>Existing rules ({rules.length})</button>{!demo&&<button disabled={loading} className={tab==='review'?'active':''} onClick={()=>setTab('review')}>Extract & review ({rows.filter(r=>r.status==='pending').length})</button>}</div>
 {error&&<p role="alert">{error}</p>}
 {tab==='browse'?<><p className="muted">{demo?'Predefined synthetic banking rules. Original COBOL source is not available for this dataset.':'Rules approved and stored in this application graph.'}</p><input aria-label="Search business rules" placeholder="Search rules or linked components..." value={query} onChange={e=>setQuery(e.target.value)}/>{loading&&<p>Loading rules…</p>}{!loading&&!rules.length&&<p>No rules in this workspace yet. Use Extract & review to add source-backed rules.</p>}{rules.filter(r=>[r.node.name,r.node.summary,r.node.module,...r.links.map(l=>l.node.name)].join(' ').toLowerCase().includes(query.toLowerCase())).map(r=><section className="rule-review-card" key={r.node.id}><strong>{r.node.name}</strong>{r.node.summary!==r.node.name&&<p>{r.node.summary}</p>}<small>{r.node.module} · {demo?'Predefined demo rule':'Reviewed application rule'}</small>{r.links.map((l,i)=><div key={i}><button disabled={disabled||loading} onClick={()=>{setOpen(false);onExplore(l.node)}}>{l.node.name} ↗</button> <small>{l.type.replaceAll('_',' ')}</small>{!demo&&l.snippet&&<details><summary>{l.file}{l.line?':'+l.line:''} · Source evidence</summary><pre>{l.snippet}</pre></details>}</div>)}<button disabled={disabled||loading} onClick={()=>{setOpen(false);onExplore(r.node)}}>Explore rule ↗</button></section>)}</>:<>
 <p className="muted">Review simple IF blocks captured during import. Approve only descriptions supported by source. AI suggestions are not verified rules.</p>
 <button disabled={loading||!rows.some(r=>r.status==='pending'&&!drafts[r.id]?.text)} onClick={generate}>{loading?'Processing…':'Suggest rules with AI (up to 8)'}</button>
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
 </section>)}</>}
 </div>}</div>
}
