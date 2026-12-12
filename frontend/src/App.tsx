import { useEffect, useMemo, useRef, useState } from 'react'
import { api, colors, kinds, empty, merge, setWorkspace } from './api'
import type { Graph, Node, Kind, Direction, Ask, Explanation, Edge } from './api'
import GraphCanvas from './components/GraphCanvas'
import Sidebar from './components/Sidebar'
import Inspector from './components/Inspector'
import ImportPanel from './components/ImportPanel'
import RulePanel from './components/RulePanel'
import EnterprisePanel from './components/EnterprisePanel'
import './styles.css'
type Frame={label:string; graph:Graph; selected?:string}
export default function App(){
  const [workspace,setActiveWorkspace]=useState('demo')
  const [edgeDetail,setEdgeDetail]=useState<Edge>()
  const [frames,setFrames]=useState<Frame[]>([{label:'Overview',graph:empty}])
  const [selected,setSelected]=useState<string>(),[filters,setFilters]=useState<Kind[]>(kinds)
  const [impact,setImpact]=useState<Graph>(),[direction,setDirection]=useState<Direction>()
  const [asking,setAsking]=useState<Ask>(),[explanation,setExplanation]=useState<Explanation>()
  const [busy,setBusy]=useState(true),[explaining,setExplaining]=useState(false),[error,setError]=useState(''),[toast,setToast]=useState('')
  const [full,setFull]=useState(false),[business,setBusiness]=useState(false)
  const [evidence,setEvidence]=useState<Graph>(),[target,setTarget]=useState<string>()
  const traceToken=useRef(0)
  const token=useRef(0), toastTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
  const frame=frames[frames.length-1], base=frame.graph
  function notify(message:string){setToast(message);clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(''),3500)}
  function cap(g:Graph,priority?:string):Graph{
    if(g.nodes.length<=200)return g
    notify('Showing top 200');const nodes=[...g.nodes].sort((a,b)=>Number(b.id===priority)-Number(a.id===priority)).slice(0,200),ids=new Set(nodes.map(n=>n.id))
    return {...g,nodes,edges:g.edges.filter(e=>ids.has(e.source)&&ids.has(e.target))}
  }
  function clear(){setEdgeDetail(undefined);++traceToken.current;setEvidence(undefined);setTarget(undefined);setImpact(undefined);setDirection(undefined);setExplanation(undefined);setExplaining(false)}
  function begin(){const t=++token.current;clear();setBusy(true);setError('');return t}
  function fail(t:number,e:unknown){if(t===token.current)setError(e instanceof Error?e.message:'Something went wrong. Please retry.')}
  function finish(t:number){if(t===token.current)setBusy(false)}
  function switchWorkspace(id:string){setWorkspace(id);setActiveWorkspace(id);setFrames([{label:'Overview',graph:empty}]);reset()}
  function reset(){
    const t=begin();setAsking(undefined);setSelected(undefined);setFilters(kinds)
    void api.overview().then(g=>{if(t===token.current)setFrames([{label:'Overview',graph:cap(g)}])}).catch(e=>fail(t,e)).finally(()=>finish(t))
  }
  useEffect(()=>{let alive=true;const t=++token.current
    void api.overview().then(g=>{if(alive&&t===token.current)setFrames([{label:'Overview',graph:g}])}).catch(e=>{if(alive)fail(t,e)}).finally(()=>{if(alive)finish(t)})
    return()=>{alive=false;clearTimeout(toastTimer.current)}
  },[])
  const graph=useMemo(()=>impact===base?base:impact?merge(base,impact,selected):base,[base,impact,selected])
  const visibleGraph=useMemo(()=>{if(graph.nodes.length<=200)return graph;const nodes=graph.nodes.slice(0,200),ids=new Set(nodes.map(n=>n.id));return {nodes,edges:graph.edges.filter(e=>ids.has(e.source)&&ids.has(e.target))}},[graph])
  const node=graph.nodes.find(n=>n.id===selected)
  function select(id:string){if(impact&&selected){++traceToken.current;setEvidence(undefined);setTarget(id!==selected&&impact.nodes.some(n=>n.id===id)?id:undefined);return}if(id===selected)return;++token.current;setBusy(false);clear();setSelected(id);if(!base.nodes.some(n=>n.id===id)){const n=graph.nodes.find(n=>n.id===id);if(n)setFrames(f=>[...f.slice(0,-1),{...frame,graph:cap(merge(base,{nodes:[n],edges:[]}),id)}])}}
  async function expand(id:string){
    if(busy)return
    const n=graph.nodes.find(x=>x.id===id);if(!n||!['module','program','copybook','table'].includes(n.kind))return
    const t=begin();setSelected(id);setAsking(undefined)
    try{const g=await api.expand(id);if(t!==token.current)return
      const linked=n.kind==='module'?{...g,edges:[...g.edges,...g.nodes.filter(x=>x.kind==='program'&&x.module===n.name).map(x=>({source:id,target:x.id,type:'CONTAINS'}))]}:g
      const joined=cap(merge(merge(base,{nodes:[n],edges:[]}),linked,id),id)
      setFilters(kinds);setFrames(f=>[...f,{label:n.name,graph:joined,selected:id}])
    }catch(e){fail(t,e)}finally{finish(t)}
  }
  function focus(n:Node){
    ++token.current;setBusy(false);clear();setAsking(undefined);setError('');setFilters(kinds);setSelected(n.id)
    if(!base.nodes.some(x=>x.id===n.id))setFrames(f=>[...f,{label:n.name,graph:cap(merge(base,{nodes:[n],edges:[]}),n.id),selected:n.id}])
  }
  function showFlow(g:Graph,root:Node){++token.current;setBusy(false);clear();setAsking(undefined);setError('');setFilters(kinds);setSelected(root.id);setFrames(f=>[f[0],{label:'Process · '+root.name,graph:cap(g,root.id),selected:root.id}])}
  function collapse(i:number){++token.current;setBusy(false);clear();setAsking(undefined);setError('');setFrames(f=>f.slice(0,i+1));setSelected(frames[i].selected)}
  async function explainFast(id:string,d:Direction,t:number){
    try{
      const local=await api.explain(id,d,false)
      if(t!==token.current)return
      setExplanation(local)
      const result=await api.explain(id,d,true)
      if(t===token.current)setExplanation(result)
    }catch(e){if(t===token.current)fail(t,e)}
    finally{if(t===token.current)setExplaining(false)}
  }
  async function retryExplanation(){
    if(!selected||!direction||explaining)return
    const t=token.current
    setExplaining(true)
    try{const result=await api.explain(selected,direction,true);if(t===token.current)setExplanation(result)}
    catch(e){fail(t,e)}
    finally{if(t===token.current)setExplaining(false)}
  }
  async function ask(q:string){
    const t=begin();setAsking(undefined)
    try{const a=await api.ask(q);if(t!==token.current)return
      const id=typeof a.entity==='string'?a.nodes.find(n=>n.id===a.entity||n.name===a.entity)?.id:a.entity.id
      setSelected(id);setFilters(kinds);setAsking(a);setFrames(f=>[f[0],{label:'AI query',graph:cap(a,id),selected:id}])
      if(a.intent==='impact_of'&&id){setDirection('down');setImpact(a);setExplaining(true);setBusy(false);void explainFast(id,'down',t)}
    }catch(e){fail(t,e)}finally{finish(t)}
  }
  async function runImpact(d:Direction){
    if(!node|| (impact&&direction===d&&explaining))return
    const id=node.id,t=begin();setDirection(d)
    try{const g=await api.impact(id,d);if(t!==token.current)return
      if(merge(base,g,id).nodes.length>200)notify('Showing top 200')
      setImpact(g);setFilters(kinds);setExplaining(true);setBusy(false)
      void explainFast(id,d,t)
    }catch(e){fail(t,e);if(t===token.current)setDirection(undefined)}finally{finish(t)}
  }
  async function trace(id:string){
    if(!selected||!direction)return
    const t=token.current, r=++traceToken.current;setError('');setEvidence(undefined);setTarget(id)
    try{const g=await api.path(selected,id,direction);if(t===token.current&&r===traceToken.current){setFilters(kinds);setEvidence(g)}}catch(e){if(r===traceToken.current)fail(t,e)}
  }
  function clearImpact(){++token.current;setBusy(false);clear();setError('')}
  return <div className={full?"workspace fullscreen":"workspace"}>
    <Sidebar key={workspace} workspace={workspace} filters={filters} onFilter={k=>setFilters(f=>f.includes(k)?f.filter(x=>x!==k):[...f,k])} onFocus={focus} onAsk={ask} onReset={reset} busy={busy}/>
    <main className="main">
      <header className="topbar"><div><div className="section-label">KNOWLEDGE GRAPH</div><nav>{frames.map((f,i)=><span key={i}>{i>0&&<b> / </b>}<button onClick={()=>collapse(i)} className={i===frames.length-1?'current':''}>{f.label}</button></span>)}</nav></div><div className="header-actions"><ImportPanel active={workspace} onSwitch={switchWorkspace} busy={busy}/><RulePanel key={'rules:'+workspace} demo={workspace==='demo'} disabled={busy} onExplore={focus} onApproved={()=>{reset();notify('Reviewed rule added to graph')}}/><EnterprisePanel key={'enterprise:'+workspace} disabled={busy} onFocus={focus} onFlow={showFlow}/><button aria-label="Switch between business and developer view" aria-pressed={business} onClick={()=>setBusiness(v=>!v)}>{business?"Business view":"Developer view"}</button><button onClick={()=>setFull(v=>!v)}>{full?"Exit focus":"Focus graph"}</button></div></header>
      <div className="graph-toolbar"><span>{visibleGraph.nodes.filter(n=>filters.includes(n.kind)).length} components · {visibleGraph.edges.filter(e=>visibleGraph.nodes.some(n=>n.id===e.source&&filters.includes(n.kind))&&visibleGraph.nodes.some(n=>n.id===e.target&&filters.includes(n.kind))).length} connections</span><span>Double-click a node to expand · click an edge for evidence</span></div>
      {asking&&<div className="answer-strip"><strong>Query result</strong> {asking.answer}</div>}
      {impact&&<div className="impact-strip"><strong>{impact.nodes.filter(n=>n.id!==selected).length} connected components</strong><span>{direction} · within four hops</span>{explanation&&<span className={"risk "+explanation.risk}>{explanation.risk} risk</span>}</div>}
      <div className="graph-region"><GraphCanvas graph={visibleGraph} selected={selected} impact={impact} evidence={evidence} business={business} filters={filters} onEdge={setEdgeDetail} onSelect={select} onExpand={expand}/>
        {edgeDetail&&<div className="source-evidence"><div className="source-heading"><strong>Relationship evidence</strong><button onClick={()=>setEdgeDetail(undefined)} aria-label="Close evidence">×</button></div><p>{graph.nodes.find(n=>n.id===edgeDetail.source)?.name||edgeDetail.source} → {graph.nodes.find(n=>n.id===edgeDetail.target)?.name||edgeDetail.target}</p><p>{edgeDetail.type} · {edgeDetail.confidence==='explicit'?'Explicit source reference':edgeDetail.confidence==='inferred'?'Inferred relationship':edgeDetail.confidence==='unresolved'?'Unresolved dependency':'Not classified'}</p>{edgeDetail.file&&<p>{edgeDetail.file}{edgeDetail.line?' · Line '+edgeDetail.line:''}</p>}{edgeDetail.snippet?<pre>{edgeDetail.snippet}</pre>:<p className="muted">Source snippet unavailable. Older imports require re-import.</p>}<small>Static evidence, not proof of runtime behavior.</small></div>}
        {busy&&<div className="loading"><i className="spinner"/> Loading graph…</div>}
        {error&&<div className="error" role="alert">{error}<button onClick={()=>setError('')}>×</button></div>}
        {toast&&<div className="toast" role="status">{toast}</div>}
        {!visibleGraph.nodes.length&&!busy&&!error&&<div className="loading">No graph data. Select Reset view to retry.</div>}
      </div>
      <div className="legend">{impact?<><span>Impact distance</span>{['#ef4444','#f97316','#eab308','#fde68a'].map((c,i)=><span key={c}><i style={{background:c}}/>Hop {i+1}</span>)}</>:kinds.map(k=><span key={k}><i style={{background:colors[k]}}/>{k}</span>)}<span className="edge-key"><i className="edge-sample solid"/>Explicit / unclassified</span><span className="edge-key"><i className="edge-sample dashed"/>Inferred</span><span className="edge-key"><i className="edge-sample dotted"/>Unresolved</span></div>
    </main>
    <Inspector key={selected||'none'} business={business} impact={impact} evidence={evidence} target={target} onTrace={trace} onClearTrace={()=>{++traceToken.current;setEvidence(undefined);setTarget(undefined)}} node={node} counts={impact?.summary||impact?.counts||(impact?{programs:impact.nodes.filter(n=>n.id!==selected&&n.kind==='program').length,tables:impact.nodes.filter(n=>n.id!==selected&&n.kind==='table').length,fields:impact.nodes.filter(n=>n.id!==selected&&n.kind==='field').length,rules:impact.nodes.filter(n=>n.id!==selected&&n.kind==='rule').length}:undefined)} onRetryExplanation={retryExplanation} explanation={explanation} asking={asking} busy={busy} explaining={explaining} direction={direction} onExpand={()=>selected&&void expand(selected)} onImpact={runImpact} onClear={clearImpact}/>
  </div>
}
