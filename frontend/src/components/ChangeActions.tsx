import {useState,useRef,useEffect} from 'react'
import {api} from '../api'
import type {Graph,Node,Direction,TestPlan} from '../api'
type Props={root:Node;impact:Graph;direction:Direction;evidence?:Graph;target?:string;business:boolean;onTrace:(id:string)=>void;onClearTrace:()=>void}
export default function ChangeActions(p:Props){
  const [plan,setPlan]=useState<TestPlan>(),[loading,setLoading]=useState(false),[error,setError]=useState(''),[checked,setChecked]=useState<string[]>([])
  const alive=useRef(true)
  useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[])
  const candidates=p.impact.nodes.filter(n=>n.id!==p.root.id)
  async function generate(){setLoading(true);setError('');try{const r=await api.tests(p.root.id,p.direction);if(alive.current){setPlan(r);setChecked([])}}catch(e){if(alive.current)setError((e as Error).message)}finally{if(alive.current)setLoading(false)}}
  function download(){if(!plan)return;const body=['GraphLens regression recommendations','Component: '+p.root.name,'Direction: '+p.direction,plan.note,...plan.tests.map(t=>[checked.includes(t.id)?'[x]':'[ ]',t.title,'Priority: '+t.priority,t.scenario,'Expected: '+t.expected,'Evidence: '+t.components.join(', ')].join('\n'))].join('\n\n');const url=URL.createObjectURL(new Blob([body],{type:'text/plain'}));const a=document.createElement('a');a.href=url;a.download='graphlens-tests.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  return <section className="change-actions"><h3>Dependency evidence</h3><p className="muted">Choose an impacted component or click it on the graph to investigate its connection to {p.root.name}.</p>
    <select aria-label="Affected component" value={p.target||''} onChange={e=>{if(e.target.value)p.onTrace(e.target.value);else p.onClearTrace()}}><option value="">Choose a component…</option>{candidates.map(n=><option key={n.id} value={n.id}>{n.name} ({n.hops??0} hops)</option>)}</select>
    {p.target&&!p.evidence&&<button className="wide" onClick={()=>p.onTrace(p.target!)}>Trace dependency path</button>}
    {p.evidence&&<><p>{p.evidence.edges.length} relationship(s) · shortest path</p>{p.evidence.nodes.map((n,i)=><div className="path-step" key={n.id}>{p.business&&n.kind==='program'?n.summary:n.name}{p.evidence!.edges[i]&&<small>{p.evidence!.edges[i].source===n.id?'↓':'↑'} {p.evidence!.edges[i].type.replaceAll('_',' ')}</small>}</div>)}<button className="wide subtle" onClick={p.onClearTrace}>Clear path highlight</button></>}
    <h3>Regression recommendations</h3><p className="muted">Suggested checks based on retrieved business rules and programs; not executed tests.</p>
    <button className="wide" disabled={loading} onClick={generate}>{loading?'Generating…':plan?'Regenerate test plan':'Generate test plan'}</button>
    {error&&<p role="alert">{error}</p>}
    {plan&&<><p>{checked.length}/{plan.tests.length} reviewed · {plan.source==='gemini'?'Gemini-assisted':plan.source==='openai'?'OpenAI-assisted':'Graph-based fallback'}</p>{plan.tests.map(t=><div className="test-case" key={t.id}><label><input type="checkbox" checked={checked.includes(t.id)} onChange={()=>setChecked(a=>a.includes(t.id)?a.filter(x=>x!==t.id):[...a,t.id])}/>{t.title}</label><small>{t.priority} priority</small><p>{t.scenario}</p><p><strong>Expected:</strong> {t.expected}</p><small>Evidence: {t.components.map(id=>p.impact.nodes.find(n=>n.id===id)?.name||id).join(', ')}</small></div>)}<button className="wide" onClick={download}>Export test checklist</button></>}
  </section>
}
