import { useEffect, useState } from 'react'
import { api, kinds, colors } from '../api'
import type { Kind, Node } from '../api'
const demoExamples=['Which programs depend on CUSTUPD?','Which business rules relate to the ACCOUNT table?','What is affected if I change CUST-BALANCE?']
type Props={workspace:string;filters:Kind[]; onFilter:(k:Kind)=>void; onFocus:(n:Node)=>void; onAsk:(q:string)=>void; onReset:()=>void; busy:boolean}
export default function Sidebar(p:Props){
  const [examples,setExamples]=useState<string[]>(p.workspace==='demo'?demoExamples:[])
  useEffect(()=>{let live=true;api.examples().then(q=>{if(live)setExamples(q)}).catch(()=>{if(live)setExamples(p.workspace==='demo'?demoExamples:[])});return()=>{live=false}},[p.workspace])
  const [q,setQ]=useState(''),[question,setQuestion]=useState(''),[results,setResults]=useState<Node[]>([]),[searching,setSearching]=useState(false),[error,setError]=useState('')
  useEffect(()=>{
    let active=true
    if(!q.trim())return
    const timer=setTimeout(async()=>{setSearching(true);setError('');try{const g=await api.search(q.trim());if(active)setResults(g.nodes)}catch(e){if(active)setError(String((e as Error).message))}finally{if(active)setSearching(false)}},250)
    return()=>{active=false;clearTimeout(timer)}
  },[q])
  function search(value:string){setQ(value);setResults([]);setError('');setSearching(false)}
  return <aside className="sidebar">
    <div className="brand"><div className="brand-icon">◈</div><div><h1>GraphLens</h1><small>ENTERPRISE INTELLIGENCE</small></div></div>
    <div className="section-label">EXPLORE</div><label htmlFor="search">Find a component</label>
    <div className="search-wrap"><input id="search" value={q} placeholder="Search programs, fields..." onChange={e=>search(e.target.value)} autoComplete="off"/>
      {q.trim()&&<div className="dropdown">{searching?<small>Searching…</small>:error?<small>{error}</small>:results.length?results.map(n=><button key={n.id} onClick={()=>{search('');p.onFocus(n)}}><strong>{n.name}</strong><small>{n.kind} · {n.module||'Enterprise'}</small></button>):<small>No results yet</small>}</div>}
    </div>
    <div className="section-label">AI ASSISTANT</div>
    <form onSubmit={e=>{e.preventDefault();if(question.trim())p.onAsk(question.trim())}}>
      <label htmlFor="question">Ask in plain English</label><textarea id="question" value={question} maxLength={500} onChange={e=>setQuestion(e.target.value)} placeholder="What would happen if I changed…?" rows={3}/>
      <button className="primary" disabled={p.busy||!question.trim()}>Ask GraphLens <span>↗</span></button>
    </form>
    <details className="demo-guide"><summary>Guided demo · 3 use cases</summary><p>1. Explore program callers.<br/>2. Inspect dependencies.<br/>3. Assess a proposed change.</p></details><small className="muted">TRY A QUESTION</small>
    {examples.map(e=><button key={e} className="example" disabled={p.busy} onClick={()=>{setQuestion(e);p.onAsk(e)}}>{e} <span>↗</span></button>)}
    <div className="section-label">NODE FILTERS</div>
    <div className="filter-grid">{kinds.map(k=><label className="filter" key={k}><input type="checkbox" checked={p.filters.includes(k)} onChange={()=>p.onFilter(k)}/><i style={{background:colors[k]}}/>{k}</label>)}</div>
    <button className="reset" onClick={()=>{search('');setQuestion('');p.onReset()}}>↺ Reset view</button>
    <footer>{p.workspace==='demo'?'COBOL · CARD PROCESSING':'COBOL · IMPORTED APPLICATION'}</footer>
  </aside>
}
