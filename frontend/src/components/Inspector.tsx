import { colors } from '../api'
import type { Node, Direction, Counts, Explanation, Ask, Graph } from '../api'
import ChangeActions from './ChangeActions'
import WhatIfPanel from './WhatIfPanel'
type Props={onRetryExplanation:()=>void;business:boolean;impact?:Graph;evidence?:Graph;target?:string;onTrace:(id:string)=>void;onClearTrace:()=>void;node?:Node; counts?:Counts; explanation?:Explanation; asking?:Ask; busy:boolean; explaining:boolean; direction?:Direction; onExpand:()=>void; onImpact:(d:Direction)=>void; onClear:()=>void}
export default function Inspector(p:Props){
  const n=p.node
  return <aside className="inspector"><div className="section-label">COMPONENT INSPECTOR</div>
    {p.asking&&<div className="insight query-top"><h3>Query answer <small>{p.asking.source==='gemini'?'Gemini intent':p.asking.source==='openai'?'OpenAI intent':p.asking.source==='local'?'Fast local query':p.asking.source==='fallback'?'Keyword fallback':'Source unknown'}</small></h3><p>{p.asking.answer}</p>{!p.business&&<details><summary>Show Cypher</summary><pre>{p.asking.cypher}</pre></details>}</div>}
    {n?<><span className="kind-badge" style={{color:colors[n.kind],borderColor:colors[n.kind]}}>{n.kind}</span><h2>{p.business&&n.kind==='program'?n.summary:n.name}</h2><p>{n.summary}</p>
      <dl><dt>Module</dt><dd>{n.module||n.name}</dd>{!p.business&&<><dt>Identifier</dt><dd className="mono">{n.id}</dd></>}</dl>
      {['module','program','table','copybook'].includes(n.kind)&&<button className="wide" disabled={p.busy} onClick={p.onExpand}>Expand component ↗</button>}
      <div className="section-label">CHANGE IMPACT</div><p className="muted">Explore dependencies within four hops.</p>
      <div className="impact-buttons">{(['up','down','both'] as Direction[]).map((d,i)=><button key={d} disabled={p.busy} className={p.direction===d?'active':''} onClick={()=>p.onImpact(d)}>{(p.business?['What it relies on','What could be affected','All dependencies']:['↑ Show upstream','↓ Show downstream','↕ Show both'])[i]}</button>)}</div>
      <WhatIfPanel key={n.id} root={n} disabled={p.busy||p.explaining} onShowImpact={()=>p.onImpact('down')}/>
      <button className="wide subtle" onClick={p.onClear} disabled={!p.direction}>Clear impact</button>
      {p.counts&&<div className="counts">{Object.entries(p.counts).map(([k,v])=><div key={k}><strong>{v}</strong><small>{k}</small></div>)}</div>}
      <div className="insight"><h3>✧ AI explanation {p.explanation&&<span className={'risk '+p.explanation.risk}>{p.explanation.risk} risk</span>}</h3>
        {p.explaining&&!p.explanation?<p><i className="spinner"/> Analysing dependencies…</p>:p.explanation?<><p>{p.explanation.explanation}</p><small>{p.explanation.source==='gemini'?'Generated with Gemini':p.explanation.source==='openai'?'Generated with OpenAI':p.explanation.source==='fallback'?'Graph-based template fallback':p.explanation.source==='local'?'Initial graph-based assessment':'Source unknown'}</small>{p.explanation.cached&&<small> · Cached verified response</small>}{p.explaining&&<p className="muted"><i className="spinner"/> Enhancing with AI…</p>}{!p.explaining&&p.explanation.source==='fallback'&&<><p className="muted">{p.explanation.reason||'AI enrichment unavailable'}</p><button className="wide" onClick={p.onRetryExplanation}>Retry AI explanation</button></>}</>:<p className="muted">Run impact analysis to understand the potential change risk.</p>}</div>
      {p.impact&&p.direction&&<ChangeActions key={n.id+':'+p.direction} root={n} impact={p.impact} direction={p.direction} evidence={p.evidence} target={p.target} onTrace={p.onTrace} onClearTrace={p.onClearTrace} business={p.business}/>}
    </>:<div className="empty-inspector"><h2>Explore a component</h2><p>Select a node to see its business purpose and dependencies. Double-click to expand.</p></div>}

  </aside>
}
