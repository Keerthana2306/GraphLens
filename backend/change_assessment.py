"""Read-only, deterministic change assessment over a retrieved dependency graph."""
from collections import deque

CHANGE_TYPES = {
    'field_length': ({'field'}, 'Field length', 'Verify record layouts, truncation, padding and boundary lengths.'),
    'data_type': ({'field','table'}, 'Data type', 'Verify conversion, precision, overflow and serialization.'),
    'remove_program': ({'program'}, 'Remove program', 'Verify callers have a replacement and no unresolved invocation remains.'),
    'business_rule': ({'rule','program'}, 'Business rule', 'Verify true, false and boundary conditions against approved requirements.'),
    'schema': ({'table','copybook'}, 'Schema/layout', 'Verify readers, writers, shared layouts and compatibility.'),
    'replace_component': ({'program','copybook','table','field','rule'}, 'Replace component', 'Verify interface compatibility and behavioral parity.'),
}

def assess(root, graph, change_type, proposal):
    allowed, label, guidance = CHANGE_TYPES[change_type]
    if root['kind'] not in allowed:
        raise ValueError('Change type is not applicable to this component.')
    nodes = {n['id']:n for n in graph['nodes']}
    if root['id'] not in nodes:
        raise ValueError('Root not present in retrieved graph.')
    reverse = {}
    for e in graph['edges']:
        if e['type'] not in {'CALLS','READS','WRITES','COPIES','DEFINES','USES_FIELD','BELONGS_TO','IMPLEMENTED_IN','APPLIES_TO'}: continue
        if e['source'] in nodes and e['target'] in nodes:
            reverse.setdefault(e['target'],[]).append(e)
    paths={root['id']:[]}
    queue=deque([root['id']])
    while queue:
        current=queue.popleft()
        if len(paths[current])>=4: continue
        for e in sorted(reverse.get(current,[]),key=lambda x:(x['source'],x['type'])):
            if e['source'] not in paths:
                paths[e['source']]=paths[current]+[e]
                queue.append(e['source'])
    affected=[]
    for nid,edges in paths.items():
        if nid==root['id']: continue
        n=nodes[nid]
        direct=len(edges)==1
        severity='high' if direct and (change_type in {'remove_program','data_type','schema'} or n['kind']=='rule') else 'medium' if direct else 'low'
        certainty='unresolved' if any(e.get('confidence')=='unresolved' for e in edges) else 'inferred' if any(e.get('confidence')=='inferred' for e in edges) else 'explicit' if all(e.get('confidence')=='explicit' for e in edges) else 'unclassified'
        affected.append({'id':nid,'name':n['name'],'kind':n['kind'],'hops':len(edges),'severity':severity,'confidence':certainty,'path':[{'source':nodes[e['source']]['name'],'target':nodes[e['target']]['name'],'type':e['type'],'file':e.get('file'),'line':e.get('line')} for e in edges]})
    affected.sort(key=lambda n:({'high':0,'medium':1,'low':2}[n['severity']],n['hops'],n['id']))
    tests=[{'id':'root','title':'Validate proposed '+label.lower(),'scenario':guidance+' Proposed change: '+proposal,'expected':'Results match reviewed requirements; no unintended regression.','components':[root['id']],'priority':'high'}]
    for n in affected[:8]:
        specific={'rule':'Exercise both outcomes and boundary cases of the reviewed rule.','program':'Compare representative inputs and outputs before and after the change.','table':'Verify reads/writes and stored values remain compatible.','copybook':'Compare serialized record layout and consuming programs.','field':'Check values at valid and invalid boundaries.'}.get(n['kind'],'Check compatibility with the changed component.')
        tests.append({'id':n['id'],'title':'Regression: '+n['name'],'scenario':specific+' '+guidance,'expected':'Observed behavior agrees with approved change requirements.','components':[root['id'],n['id']],'priority':n['severity']})
    total=len(affected)
    risk='high' if total>=20 or any(n['severity']=='high' for n in affected) else 'medium' if total else 'low'
    return {'root':root,'change_type':change_type,'label':label,'proposal':proposal,'risk':risk,'affected':affected,'tests':tests,'guidance':guidance,'note':'Read-only static dependency assessment, not a runtime simulation. Four-hop search, up to 150 retrieved nodes; missing or inferred dependencies may change the result. Test suggestions are not executed results. Risk is a heuristic.'}
