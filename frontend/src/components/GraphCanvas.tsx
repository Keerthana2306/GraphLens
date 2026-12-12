import { useEffect, useRef, useState } from 'react'
import cytoscape from 'cytoscape'
import type { Core, Layouts, StylesheetStyle, ElementDefinition } from 'cytoscape'
import fcose from 'cytoscape-fcose'
import { colors, edgeId } from '../api'
import type { Graph, Kind, Node, Edge } from '../api'
cytoscape.use(fcose)
function businessLabel(n:Node){
  const clean=n.summary.replace(/\.$/,'').trim()
  if(!clean||/^program declared in /i.test(clean)||/^referenced program/i.test(clean))return n.name
  const words=clean.split(/\s+/)
  return words.length>5?words.slice(0,5).join(' ')+'…':clean
}
const shapes = {module:'round-rectangle',program:'ellipse',copybook:'diamond',table:'barrel',field:'ellipse',rule:'hexagon'} as const
const styles: StylesheetStyle[] = [
  {selector:'node',style:{'background-color':'data(color)','shape':'ellipse','width':'data(size)','height':'data(height)','label':'data(displayLabel)','color':'#e2e8f0','font-size':15,'font-weight':600,'text-valign':'bottom','text-margin-y':7,'text-wrap':'wrap','text-max-width':'110px','text-outline-color':'#0b1120','text-outline-width':2,'border-width':1,'border-color':'#94a3b8','border-opacity':.35}},
  ...Object.entries(shapes).map(([k,shape])=>({selector:'node[kind = "'+k+'"]',style:{shape}})),
  {selector:'node[kind = "module"]',style:{'text-valign':'center','text-margin-y':0,'font-size':15,'text-outline-width':0,'color':'#fff'}},
  {selector:'edge',style:{'width':'data(width)','line-color':'#52627b','target-arrow-color':'#52627b','target-arrow-shape':'triangle','curve-style':'bezier','arrow-scale':.8,'font-size':9,'color':'#e2e8f0','text-background-color':'#111827','text-background-opacity':1,'text-background-padding':'3px'}},
  {selector:'edge[confidence = "inferred"]',style:{'line-style':'dashed'}},
  {selector:'edge[confidence = "unresolved"]',style:{'line-style':'dotted','line-color':'#eab308','target-arrow-color':'#eab308'}},
  {selector:'edge.show-label',style:{label:'data(type)'}},
  {selector:'edge.hover',style:{label:'data(type)','line-color':'#a5b4fc','target-arrow-color':'#a5b4fc'}},
  {selector:'.dim',style:{opacity:.15}},
  {selector:'node.hop1',style:{'background-color':'#ef4444'}},{selector:'node.hop2',style:{'background-color':'#f97316'}},
  {selector:'node.hop3',style:{'background-color':'#eab308'}},{selector:'node.hop4',style:{'background-color':'#fde68a'}},
  {selector:'node.root',style:{'border-width':4,'border-color':'#fff','border-opacity':1}},
  {selector:'edge.evidence',style:{'line-color':'#67e8f9','target-arrow-color':'#67e8f9','width':4,'label':'data(type)'}},
  {selector:'node.evidence',style:{'border-width':3,'border-color':'#67e8f9','border-opacity':1}},
  {selector:'node.stub',style:{'border-style':'dashed'}},
]
type Props = {graph:Graph; evidence?:Graph; business?:boolean; selected?:string; impact?:Graph; filters:Kind[]; onEdge:(edge:Edge)=>void; onSelect:(id:string)=>void; onExpand:(id:string)=>void}
export default function GraphCanvas(p:Props) {
  const host=useRef<HTMLDivElement>(null), cy=useRef<Core|null>(null), layout=useRef<Layouts|null>(null)
  const callbacks=useRef(p)
  const [zoom,setZoom]=useState(100)
  const [labels,setLabels]=useState(false)
  const fit=(c:Core)=>{if(!c.nodes().length)return;c.fit(undefined,38);if(c.zoom()>1.35){c.zoom(1.35);c.center()}}
  useEffect(()=>{callbacks.current=p},[p])
  useEffect(()=>{
    if(!host.current)return
    const c=cytoscape({container:host.current,elements:[],style:styles,minZoom:.08,maxZoom:3,wheelSensitivity:.2,boxSelectionEnabled:false})
    cy.current=c
    let lastId='',lastTime=0
    c.on('tap','node',e=>{const id=e.target.id(), now=Date.now(); callbacks.current.onSelect(id); if(lastId===id&&now-lastTime<320){callbacks.current.onExpand(id);lastId=''}else{lastId=id;lastTime=now}})
    c.on('tap','edge',e=>callbacks.current.onEdge(e.target.data() as Edge))
    c.on('mouseover','edge',e=>e.target.addClass('hover'))
    c.on('mouseout','edge',e=>e.target.removeClass('hover'))
    c.on('zoom',()=>setZoom(Math.round(c.zoom()*100)))
    const observer=new ResizeObserver(()=>{c.resize();fit(c)});observer.observe(host.current)
    return()=>{observer.disconnect();layout.current?.stop();c.destroy();cy.current=null}
  },[])
  useEffect(()=>{
    const c=cy.current;if(!c)return
    const visible=p.graph.nodes.filter(n=>p.filters.includes(n.kind)), ids=new Set(visible.map(n=>n.id))
    const elements:ElementDefinition[] = visible.map((n:Node)=>({data:{...n,displayLabel:p.business&&n.kind==='program'?businessLabel(n):n.kind==='module'?n.name+(n.count===undefined?'':'\n'+n.count+' programs'):n.kind==='rule'&&n.name.length>30?n.name.slice(0,28)+'…':n.name,color:colors[n.kind]||'#64748b',size:n.kind==='module'?116+Math.min(n.count||0,20)*3:n.kind==='field'?30:46,height:n.kind==='module'?70:n.kind==='field'?24:46},classes:n.stub?'stub':''}))
    p.graph.edges.filter(e=>ids.has(e.source)&&ids.has(e.target)).forEach(e=>elements.push({data:{...e,id:'edge:'+edgeId(e),width:Math.min(7,1.3+(e.weight||0)*.65)}}))
    layout.current?.stop();c.batch(()=>{c.elements().remove();c.add(elements)})
    if(elements.length){const next=c.layout({name:'fcose',animate:false,fit:false,randomize:true,nodeDimensionsIncludeLabels:true,idealEdgeLength:82,nodeRepulsion:3200} as cytoscape.LayoutOptions);layout.current=next;next.one('layoutstop',()=>{fit(c);c.edges().toggleClass('show-label',labels)});next.run()}
  },[p.graph,p.filters,p.business])
  useEffect(()=>{cy.current?.edges().toggleClass('show-label',labels)},[labels])
  useEffect(()=>{
    const c=cy.current;if(!c)return
    c.elements().removeClass('dim root hop1 hop2 hop3 hop4 evidence')
    if(p.impact){const ids=new Set(p.impact.nodes.map(n=>n.id)), edges=new Set(p.impact.edges.map(edgeId))
      c.nodes().forEach(n=>{if(!ids.has(n.id()))n.addClass('dim')})
      c.edges().forEach(e=>{if(!edges.has(edgeId(e.data())))e.addClass('dim')})
      p.impact.nodes.forEach(n=>{if(n.hops)c.getElementById(n.id).addClass('hop'+Math.min(n.hops,4))})
    }
    if(p.evidence){
      const ns=new Set(p.evidence.nodes.map(n=>n.id)), es=new Set(p.evidence.edges.map(edgeId))
      c.nodes().forEach(n=>{n.removeClass('dim');n.addClass(ns.has(n.id())?'evidence':'dim')})
      c.edges().forEach(e=>{e.removeClass('dim');e.addClass(es.has(edgeId(e.data()))?'evidence':'dim')})
    }
    if(p.selected)c.getElementById(p.selected).addClass('root')
  },[p.graph,p.filters,p.selected,p.impact,p.evidence,p.business])
  return <div className="canvas-wrap"><div ref={host} className="canvas"/><div className="zoom-tools">
    <button title="Zoom in" onClick={()=>{const c=cy.current;if(c)c.zoom({level:c.zoom()*1.2,renderedPosition:{x:c.width()/2,y:c.height()/2}})}}>+</button>
    <button title="Zoom out" onClick={()=>{const c=cy.current;if(c)c.zoom({level:c.zoom()/1.2,renderedPosition:{x:c.width()/2,y:c.height()/2}})}}>−</button>
    <span className="zoom-value">{zoom}%</span><button title="Fit visible graph" onClick={()=>{if(cy.current)fit(cy.current)}}>Fit</button><button aria-pressed={labels} onClick={()=>setLabels(v=>!v)}>{labels?'Hide labels':'Edge labels'}</button></div></div>
}
