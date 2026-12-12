import {useState,useEffect,useRef} from 'react'
import {api} from '../api'
import type {EnterpriseAnalysis,Node,Graph,Kind} from '../api'
export default function EnterprisePanel({disabled,onFocus,onFlow}:{disabled:boolean;onFocus:(n:Node)=>void;onFlow:(g:Graph,root:Node)=>void}){
 const [open,setOpen]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(''),[data,setData]=useState<EnterpriseAnalysis>(),[tab,setTab]=useState<'hotspots'|'flows'>('hotspots'),[kind,setKind]=useState<Kind|'all'>('all')
 const alive=useRef(true)
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[])
 async function load(){
  setOpen(true);setLoading(true);setError('');setData(undefined)
  try{const result=await api.enterpriseAnalysis();if(alive.current)setData(result)}catch(e){if(alive.current)setError((e as Error).message)}finally{if(alive.current)setLoading(false)}
 }
 const ranking=data?.hotspots.filter(r=>kind==='all'||r.node.kind===kind)||[]
 const maximum=Math.max(1,...(data?.hotspots.map(r=>r.downstream)||[]))
 return <><button disabled={disabled||loading} onClick={()=>void load()}>Enterprise analysis</button>
 {open&&<div className="import-dialog enterprise-dialog" role="dialog" aria-label="Enterprise analysis">
 <div className="source-heading"><h3>Enterprise analysis</h3><button onClick={()=>setOpen(false)}>Close</button></div>
 {loading&&<p>Analyzing workspace dependencies…</p>}{error&&<p role="alert">{error}</p>}
 {data&&<>
 <div className="enterprise-metrics"><div><strong>{Object.values(data.counts).reduce((a,b)=>a+(b||0),0)}</strong><small>Components</small></div><div><strong>{data.relationships}</strong><small>Relationships</small></div><div><strong>{data.flows.length}</strong><small>Call views</small></div><div><strong>{data.unresolved}</strong><small>Unresolved edges</small></div></div>
 <div className="impact-buttons"><button className={tab==='hotspots'?'active':''} onClick={()=>setTab('hotspots')}>Dependency hotspots</button><button className={tab==='flows'?'active':''} onClick={()=>setTab('flows')}>Business process views</button></div>
 {tab==='hotspots'?<><p className="muted">Top 20 components by downstream reach. Counts are unique components, not probability of failure.</p>
 <select aria-label="Filter ranked hotspots" value={kind} onChange={e=>setKind(e.target.value as Kind|'all')}><option value="all">All component types</option>{['program','field','table','copybook','rule'].map(k=><option key={k}>{k}</option>)}</select>
 {!ranking.length&&<p>No ranked components of this type.</p>}
 {ranking.map(r=><div className="rule-review-card" key={r.node.id}><div className="source-heading"><strong>{r.node.name}</strong><small>{r.node.kind}</small></div><div className="hotspot-track"><div style={{width:(100*r.downstream/maximum)+'%'}}/></div><p>{r.downstream} downstream · {r.direct} direct dependents · {r.affected_programs} programs</p><small>{r.dependencies} outgoing dependencies</small><button disabled={disabled} onClick={()=>{setOpen(false);onFocus(r.node)}}>Explore component ↗</button></div>)}
 </>:<><p className="muted">Explore program call clusters with connected data and reviewed rules. These are structural views, not verified execution sequences.</p>
 {!data.flows.length&&<p>No program call views available.</p>}
 {data.flows.map(f=><div className="rule-review-card" key={f.root.id}><strong>{f.root.name}</strong><small>{f.entry_candidate?'Candidate entry program':'Alternate or isolated call cluster'}</small><p>{f.programs} programs · {f.calls} calls · {f.rules} rules</p><p>{f.graph.nodes.filter(n=>n.kind==='program').map(n=>n.name).join(' · ')}</p><button disabled={disabled} onClick={()=>{setOpen(false);onFlow(f.graph,f.root)}}>Visualize process dependencies ↗</button></div>)}</>}
 <small className="muted">{data.note}</small>
 </>}
 </div>}</>
}
