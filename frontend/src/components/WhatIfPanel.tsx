import {useState} from 'react'
import {api} from '../api'
import {downloadAssessment} from '../report'
import type {Node,ChangeType,ChangeReport,Kind} from '../api'
const options:{value:ChangeType;label:string;kinds:Kind[];example:string}[]=[
 {value:'field_length',label:'Change field length',kinds:['field'],example:'Increase the field from 8 to 12 digits'},
 {value:'data_type',label:'Change data type',kinds:['field','table'],example:'Change numeric storage to decimal'},
 {value:'remove_program',label:'Remove program',kinds:['program'],example:'Retire this program and migrate its callers'},
 {value:'business_rule',label:'Modify business rule',kinds:['rule','program'],example:'Change the approval condition to a strict greater-than comparison'},
 {value:'schema',label:'Change schema / record layout',kinds:['table','copybook'],example:'Add a new column or change the record layout'},
 {value:'replace_component',label:'Replace component',kinds:['program','copybook','table','field','rule'],example:'Replace with a compatible modern implementation'},
]
export default function WhatIfPanel({root,disabled,onShowImpact}:{root:Node;disabled:boolean;onShowImpact:()=>void}){
 const available=options.filter(o=>o.kinds.includes(root.kind))
 const [open,setOpen]=useState(false),[type,setType]=useState<ChangeType>(available[0]?.value||'replace_component'),[proposal,setProposal]=useState(''),[report,setReport]=useState<ChangeReport>(),[loading,setLoading]=useState(false),[error,setError]=useState('')
 async function run(enrich=false){
  setLoading(true);setError('')
  try{setReport(await api.whatIf(root.id,type,proposal.trim(),enrich))}catch(e){setError((e as Error).message)}finally{setLoading(false)}
 }
 if(!available.length)return null
 return <><button className="wide what-if-trigger" disabled={disabled} onClick={()=>setOpen(true)}>◇ Assess a proposed change</button>
 {open&&<div className="import-dialog what-if-dialog" role="dialog" aria-label="What-if change assessment">
 <div className="source-heading"><h3>What-if change assessment</h3><button disabled={loading} onClick={()=>setOpen(false)}>Close</button></div>
 <p><strong>{root.name}</strong> · {root.kind}</p><p className="muted">Read-only dependency assessment. No COBOL or graph changes are applied.</p>
 <label>Change type<select value={type} disabled={loading} onChange={e=>{setType(e.target.value as ChangeType);setReport(undefined)}}>{available.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
 <label>Proposed modification<textarea rows={3} maxLength={500} disabled={loading} value={proposal} placeholder={available.find(o=>o.value===type)?.example} onChange={e=>{setProposal(e.target.value);setReport(undefined)}}/></label>
 <button className="primary" disabled={loading||!proposal.trim()} onClick={()=>void run()}>{loading?'Analyzing…':'Assess change'}</button>
 {error&&<p role="alert">{error}</p>}
 {report&&<><div className="insight"><div className="source-heading"><strong>Estimated change risk</strong><span className={'risk '+report.risk}>{report.risk}</span></div><p>{report.affected.length} potentially affected components · four-hop search</p><p>{report.summary}</p><small>{report.source==='gemini'?'Gemini interpretation':report.source==='openai'?'OpenAI interpretation':'Deterministic graph assessment'}</small>{report.reason&&<p className="muted">{report.reason}</p>}</div>
 <div className="source-heading"><button disabled={loading} onClick={()=>void run(true)}>Enhance with AI</button><button disabled={loading} onClick={()=>downloadAssessment(report)}>Download report</button><button disabled={loading} onClick={()=>{setOpen(false);onShowImpact()}}>Show impact graph</button></div>
 <h3>Affected components and evidence</h3>
 {!report.affected.length&&<p>No downstream dependencies found in the retrieved graph. This does not guarantee safety.</p>}
 {report.affected.map(n=><details className="rule-review-card" key={n.id}><summary>{n.name} · {n.hops} hops · {n.severity} priority</summary><p>Evidence classification: {n.confidence}</p>{n.path.map((e,i)=><p key={i}>{e.source} → {e.target} ({e.type}){e.file?' · '+e.file+(e.line?':'+e.line:''):''}</p>)}</details>)}
 <h3>Change-specific regression recommendations</h3>
 {report.tests.map(t=><div className="test-case" key={t.id}><strong>{t.title}</strong><small>{t.priority} priority</small><p>{t.scenario}</p><p>Expected: {t.expected}</p></div>)}
 <p className="muted">{report.note}</p></>}
 </div>}</>
}
