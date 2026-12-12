"""Workspace-level dependency analytics; no runtime execution claims."""
from collections import defaultdict, deque, Counter

DEPENDENCIES={'CALLS','READS','WRITES','COPIES','DEFINES','USES_FIELD','BELONGS_TO','IMPLEMENTED_IN','APPLIES_TO'}

def reachable(start, adjacency, depth=4):
    seen={start}
    queue=deque([(start,0)])
    while queue:
        node,d=queue.popleft()
        if d>=depth: continue
        for nxt in sorted(adjacency.get(node,set())):
            if nxt not in seen:
                seen.add(nxt)
                queue.append((nxt,d+1))
    return seen-{start}

def analyze(nodes, edges):
    by_id={n['id']:n for n in nodes}
    edges=[e for e in edges if e['source'] in by_id and e['target'] in by_id]
    incoming=defaultdict(set)
    outgoing=defaultdict(set)
    calls=defaultdict(set)
    callers=defaultdict(set)
    for e in edges:
        a,b=e['source'],e['target']
        if a==b: continue
        if e['type'] in DEPENDENCIES:
            incoming[b].add(a)
            outgoing[a].add(b)
        if e['type']=='CALLS' and by_id[a]['kind']==by_id[b]['kind']=='program':
            calls[a].add(b)
            callers[b].add(a)
    ranking=[]
    for n in nodes:
        if n['kind']=='module': continue
        nid=n['id']
        reach=reachable(nid,incoming)
        ranking.append({'node':n,'direct':len(incoming[nid]),'downstream':len(reach),'dependencies':len(outgoing[nid]),'affected_programs':sum(by_id[x]['kind']=='program' for x in reach)})
    ranking.sort(key=lambda r:(-r['downstream'],-r['direct'],-r['affected_programs'],r['node']['id']))
    programs=[n['id'] for n in nodes if n['kind']=='program']
    entries=sorted(p for p in programs if not callers[p] and calls[p])
    # Include cyclic or disconnected call clusters without pretending they are entry points.
    covered=set()
    flows=[]
    def add_flow(root,entry):
        members=reachable(root,calls)|{root}
        covered.update(members)
        flow_edges=[e for e in edges if e['type']=='CALLS' and e['source'] in members and e['target'] in members]
        related=[e for e in edges if (e['source'] in members and e['type'] in {'READS','WRITES','COPIES','USES_FIELD'}) or (e['target'] in members and e['type']=='IMPLEMENTED_IN')]
        ids=members|{e['target'] for e in related}|{e['source'] for e in related}
        flows.append({'root':by_id[root],'entry_candidate':entry,'graph':{'nodes':[by_id[i] for i in sorted(ids)],'edges':flow_edges+related},'programs':len(members),'calls':len(flow_edges),'rules':sum(by_id[i]['kind']=='rule' for i in ids)})
    for p in entries[:20]: add_flow(p,True)
    for p in sorted(programs):
        if len(flows)>=20: break
        if p not in covered: add_flow(p,False)
    return {'counts':dict(Counter(n['kind'] for n in nodes)),'relationships':len(edges),'hotspots':ranking[:20],'flows':flows,'unresolved':sum(e.get('confidence')=='unresolved' for e in edges),'note':'Ranked by unique downstream components within four hops, then direct dependents. Call clusters are structural views, not confirmed business processes, runtime order, or measured criticality. Up to 20 flow views.'}
