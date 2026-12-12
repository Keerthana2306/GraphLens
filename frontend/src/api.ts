export type Kind = 'module' | 'program' | 'copybook' | 'table' | 'field' | 'rule'
export type Direction = 'up' | 'down' | 'both'
export type Node = { id: string; name: string; kind: Kind; summary: string; module?: string | null; count?: number; hops?: number; stub?: boolean }
export type Edge = { source: string; target: string; type: string; weight?: number; file?:string|null; line?:number|null; snippet?:string|null; confidence?:'explicit'|'inferred'|'unresolved'|null }
export type Counts = Record<'programs'|'tables'|'fields'|'rules', number>
export type Graph = { nodes: Node[]; edges: Edge[]; counts?: Counts; summary?: Counts }
export type Ask = Graph & { intent: string; entity: Node | string; cypher: string; answer: string; source?: 'openai'|'gemini'|'fallback'|'local' }
export type Explanation = { reason?: string; cached?: boolean; explanation: string; risk: 'low'|'medium'|'high'; source?: 'openai'|'gemini'|'fallback'|'local' }
const base = (import.meta.env.VITE_API || 'http://localhost:8000').replace(/\/$/, '')
let workspace = 'demo'
export function setWorkspace(id:string){workspace=id}
export type Workspace = {workspace:string;title:string}
export type ImportResult = Workspace & {nodes:number;edges:number;warnings:string[]}
async function request<T>(path: string, body?: object): Promise<T> {
  let res: Response
  try { res = await fetch(base + '/api/' + path, body ? { method: 'POST', headers: {'Content-Type':'application/json','X-GraphLens-Workspace':workspace}, body: JSON.stringify(body) } : {headers:{'X-GraphLens-Workspace':workspace}}) }
  catch { throw new Error('Cannot reach GraphLens API. Check that FastAPI is running on port 8000.') }
  if (!res.ok) { const data = await res.json().catch(() => ({})); throw new Error(typeof data.detail === 'string' ? data.detail : 'Request failed (' + res.status + '). Please try again.') }
  return res.json()
}
const enc = encodeURIComponent
export type TestCase = {id:string;title:string;scenario:string;expected:string;components:string[];priority:string}
export type TestPlan = {tests:TestCase[];source:string;note:string}
export type RuleCandidate = {id:string;program_id:string;program:string;file:string;line:number;snippet:string;fields:string[];status:'pending'|'approved'|'rejected';text:string}
export type RuleSuggestion = {id:string;text:string;source:string;reason?:string|null}
export type ChangeType = 'field_length'|'data_type'|'remove_program'|'business_rule'|'schema'|'replace_component'
export type ChangeImpact = {id:string;name:string;kind:Kind;hops:number;severity:'high'|'medium'|'low';confidence:string;path:{source:string;target:string;type:string;file?:string|null;line?:number|null}[]}
export type ChangeReport = {root:Node;change_type:ChangeType;label:string;proposal:string;risk:'high'|'medium'|'low';affected:ChangeImpact[];tests:TestCase[];guidance:string;note:string;source:string;summary:string;reason?:string}
export type Hotspot = {node:Node;direct:number;downstream:number;dependencies:number;affected_programs:number}
export type ProcessFlow = {root:Node;entry_candidate:boolean;graph:Graph;programs:number;calls:number;rules:number}
export type EnterpriseAnalysis = {counts:Partial<Record<Kind,number>>;relationships:number;hotspots:Hotspot[];flows:ProcessFlow[];unresolved:number;note:string}
export type BusinessRule = {node:Node;links:{node:Node;type:string;file?:string|null;line?:number|null;snippet?:string|null}[]}
export type ImportQuality = {title:string;source_files:number|null;import_nodes:number|null;import_edges:number|null;warnings:string[]|null}
export const api = {
  importQuality: () => request<ImportQuality>('import-quality'),
  deleteWorkspace: (workspace:string,confirm_title:string) => request<{deleted:string}>('delete-workspace',{workspace,confirm_title}),
  businessRules: () => request<BusinessRule[]>('business-rules'),
  enterpriseAnalysis: () => request<EnterpriseAnalysis>('enterprise-analysis'),
  whatIf: (id:string,change_type:ChangeType,proposal:string,enrich=false) => request<ChangeReport>('what-if',{id,change_type,proposal,enrich}),
  examples: () => request<string[]>('examples'),
  ruleCandidates: () => request<RuleCandidate[]>('rule-candidates'),
  ruleSuggestions: (ids:string[]) => request<{rules:RuleSuggestion[]}>('rule-suggestions',{ids}),
  reviewRule: (id:string,decision:'approved'|'rejected',text:string) => request<{status:string;rule_id:string|null}>('rule-review',{id,decision,text}),
  workspaces: () => request<Workspace[]>('workspaces'),
  importApplication: (title:string,files:{name:string;content:string}[]) => request<ImportResult>('import',{title,files}),
  path: (id:string,target:string,direction:Direction) => request<Graph>('path?id='+enc(id)+'&target='+enc(target)+'&direction='+direction),
  tests: (id:string,direction:Direction) => request<TestPlan>('tests',{id,direction}),
  overview: () => request<Graph>('overview'),
  expand: (id: string) => request<Graph>('expand?id='+enc(id)),
  search: (q: string) => request<Graph>('search?q='+enc(q)),
  impact: (id: string, direction: Direction) => request<Graph>('impact?id='+enc(id)+'&direction='+direction+'&depth=4'),
  ask: (question: string) => request<Ask>('ask', {question}),
  explain: (id: string, direction: Direction, enrich = true) => request<Explanation>('explain', {id,direction,enrich}),
}
export const kinds: Kind[] = ['module','program','copybook','table','field','rule']
export const colors: Record<Kind,string> = {module:'#6366f1',program:'#2589cf',copybook:'#a66de1',table:'#159a82',field:'#647caa',rule:'#d49a43'}
export const empty: Graph = {nodes:[],edges:[]}
export function edgeId(e: Edge) { return JSON.stringify([e.source,e.type,e.target]) }
export function merge(a: Graph, b: Graph, priority?: string): Graph {
  const nodes = new Map(a.nodes.map(n=>[n.id,n]))
  b.nodes.forEach(n=>nodes.set(n.id,{...nodes.get(n.id),...n}))
  const list = [...nodes.values()]
  if (priority) list.sort((x,y)=>Number(y.id===priority)-Number(x.id===priority))
  const edges = new Map([...a.edges,...b.edges].map(e=>[edgeId(e),e]))
  return {nodes:list,edges:[...edges.values()]}
}
