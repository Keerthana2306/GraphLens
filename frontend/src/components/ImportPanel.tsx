import {useEffect,useState} from 'react'
import {api} from '../api'
import type {Workspace,ImportResult} from '../api'
export default function ImportPanel({active,onSwitch,busy}:{active:string;onSwitch:(id:string)=>void;busy:boolean}){
 const [items,setItems]=useState<Workspace[]>([]),[open,setOpen]=useState(false),[title,setTitle]=useState(''),[files,setFiles]=useState<File[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<ImportResult>()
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
  <button disabled={loading} onClick={()=>{setOpen(v=>!v);setError('')}}>Import COBOL</button>
  {open&&<div className="import-dialog" role="dialog" aria-label="Import COBOL application"><h3>Import COBOL source</h3><p>Static analysis of literal CALL, COPY, PIC fields and common embedded SQL. Source is not executed. Use only authorized files.</p>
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
