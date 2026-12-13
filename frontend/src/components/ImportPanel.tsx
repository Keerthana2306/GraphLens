import {useEffect,useState} from 'react'
import {api} from '../api'
import type {Workspace,ImportResult,ImportQuality} from '../api'
export default function ImportPanel({active,onSwitch,busy}:{active:string;onSwitch:(id:string)=>void;busy:boolean}){
 const [items,setItems]=useState<Workspace[]>([]),[open,setOpen]=useState(false),[title,setTitle]=useState(''),[files,setFiles]=useState<File[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<ImportResult>()
 const publicDemo = import.meta.env.VITE_PUBLIC_DEMO === 'true' || /\.vercel\.app$/.test(window.location.hostname)
 const [manage,setManage]=useState(false),[quality,setQuality]=useState<ImportQuality>(),[confirm,setConfirm]=useState('')
 async function showQuality(){setManage(true);setOpen(false);setQuality(undefined);setConfirm('');setError('');setLoading(true);try{setQuality(await api.importQuality())}catch(e){setError((e as Error).message)}finally{setLoading(false)}}
 async function remove(){if(active==='demo'||!quality||confirm!==quality.title)return;setLoading(true);setError('');try{await api.deleteWorkspace(active,confirm);setItems(old=>old.filter(w=>w.workspace!==active));setManage(false);setResult(undefined);onSwitch('demo')}catch(e){setError((e as Error).message)}finally{setLoading(false)}}
 useEffect(()=>{setManage(false);setConfirm('')},[active])
 useEffect(()=>{api.workspaces().then(setItems).catch(e=>setError(e.message))},[])
 async function upload(){
  setError('');setLoading(true)
  try{
   if(files.length>20||files.some(f=>f.size>100000)||files.reduce((a,f)=>a+f.size,0)>500000)throw Error('Choose at most 20 files, 100 KB each and 500 KB total.')
   const data=await Promise.all(files.map(async f=>({name:f.name,content:await f.text()})))
   const r=await api.importApplication(title.trim(),data)
   setResult(r);setItems(a=>[...a,{workspace:r.workspace,title:r.title}]);onSwitch(r.workspace)
  }catch(e){setError(e instanceof Error?e.message:'Import failed')}finally{setLoading(false)}
 }
 return <div className="import-panel">
  <select aria-label="Application workspace" value={active} disabled={busy||loading} onChange={e=>onSwitch(e.target.value)}><option value="demo">Banking demo</option>{items.map(w=><option key={w.workspace} value={w.workspace}>{w.title}</option>)}</select>
  <button disabled={loading} onClick={()=>{setManage(false);setOpen(v=>!v);setError('')}}>{publicDemo?'Import COBOL · local only':'Import COBOL'}</button>
  {active!=='demo'&&<button disabled={busy||loading} onClick={()=>void showQuality()}>Manage</button>}
  {manage&&<div className="import-dialog" role="dialog" aria-label="Manage imported workspace"><div className="source-heading"><h3>Application details</h3><button disabled={loading} onClick={()=>setManage(false)}>Close</button></div>{loading&&<p>Loading…</p>}{error&&<p role="alert">{error}</p>}{quality&&<><strong>{quality.title}</strong>{quality.source_files==null?<p>Import metrics were not stored by this older parser version.</p>:<dl className="quality-stats"><dt>Source files</dt><dd>{quality.source_files}</dd><dt>Imported components</dt><dd>{quality.import_nodes}</dd><dt>Imported relationships</dt><dd>{quality.import_edges}</dd></dl>}{quality.warnings&&<details open><summary>Parsing notes ({quality.warnings.length})</summary><ul>{quality.warnings.map((w,i)=><li key={i}>{w}</li>)}</ul></details>}<hr/><h3>Delete application</h3><p>This permanently removes only this imported graph and its rule reviews. Type its exact name to confirm.</p><input aria-label="Confirm application name" value={confirm} onChange={e=>setConfirm(e.target.value)}/><button className="danger-action" disabled={loading||busy||confirm!==quality.title} onClick={()=>void remove()}>Delete imported application</button></>}</div>}
  {open&&publicDemo&&<div className="import-dialog" role="dialog" aria-label="Public evaluation mode"><h3>Public evaluation mode</h3><p>This shared cloud demo is read-only. Source uploads and database modifications are intentionally disabled to preserve the evaluation dataset.</p><p>Full COBOL ingestion, automatic graph generation and business rule approval are available in the local prototype. Secure authenticated cloud uploads are part of our roadmap.</p><a href="https://github.com/Keerthana2306/GraphLens" target="_blank" rel="noreferrer">Local setup instructions ↗</a><button onClick={()=>setOpen(false)}>Close</button></div>}
  {open&&!publicDemo&&<div className="import-dialog" role="dialog" aria-label="Import COBOL application"><h3>Import COBOL source</h3><p>Static analysis of literal CALL, COPY, PIC fields and common embedded SQL. Source is not executed. Use only authorized files.</p>
   <label>Application name<input value={title} maxLength={60} onChange={e=>setTitle(e.target.value)}/></label>
   <label>Source files<input type="file" multiple accept=".cbl,.cob,.cpy" onChange={e=>setFiles(Array.from(e.target.files||[]))}/></label>
   <p>{files.length} files selected</p>
   <button className="primary" disabled={loading||busy||!title.trim()||!files.length} onClick={upload}>{loading?'Analyzing…':'Build knowledge graph'}</button>
   {error&&<p role="alert">{error}</p>}
   {result&&<><p>{result.nodes} nodes · {result.edges} relationships imported.</p><details open><summary>Parsing notes ({result.warnings.length})</summary><ul>{result.warnings.map((w,i)=><li key={i}>{w}</li>)}</ul></details></>}
   <button disabled={loading} onClick={()=>setOpen(false)}>Close</button>
  </div>}
 </div>
}
