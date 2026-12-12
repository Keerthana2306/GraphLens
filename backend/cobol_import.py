"""Bounded static COBOL importer. Never executes uploaded source."""
import re
from pathlib import PurePosixPath
from uuid import uuid4

NAME = r'[A-Z][A-Z0-9_-]*'
def parse(files, title):
    workspace = uuid4().hex
    nodes, edges, warnings = {}, {}, []
    def node(kind, name, summary, stub=False, scope=''):
        key = workspace+':'+kind+':'+(scope+':' if scope else '')+name
        if key not in nodes or not stub:
            nodes[key] = dict(id=key,name=name,kind=kind,summary=summary,module=title,workspace=workspace,stub=stub)
        return key
    sources = {}
    def link(a,b,t,file,line,confidence='explicit'):
        snippet = sources.get(file,{}).get(line,'')[:500]
        edges.setdefault((a,b,t),dict(source=a,target=b,type=t,file=file,line=line,snippet=snippet,confidence=confidence))
    mod = node('module',title,'Imported COBOL application; module grouping is by upload.')
    units=[]
    for f in files:
        filename=PurePosixPath(f.name.replace('\\','/')).name
        if not filename.lower().endswith(('.cbl','.cob','.cpy')):
            raise ValueError('Only .cbl, .cob and .cpy files are supported.')
        if filename in sources: raise ValueError('Duplicate source filename: '+filename)
        sources[filename] = dict(enumerate(f.content.splitlines(),1))
        lines=[]
        for i,line in enumerate(f.content.splitlines(),1):
            if len(line)>6 and re.fullmatch(r'[ 0-9]{6}',line[:6]):
                if line[6] in '*/': continue
                if line[6]=='-': warnings.append(f'{filename}:{i}: continuation not resolved')
                line=line[7:72]
            line=line.split('*>',1)[0].upper()
            lines.append((i,line))
        code='\n'.join(x[1] for x in lines)
        prog=re.search(r'\bPROGRAM-ID\s*\.\s*('+NAME+r')',code)
        if filename.lower().endswith('.cpy'):
            kind='copybook'; name=PurePosixPath(filename).stem.upper()
        elif prog:
            kind='program';name=prog.group(1)
        else:
            warnings.append(f'{filename}: no PROGRAM-ID; skipped');continue
        if any(n['kind']==kind and n['name']==name for n in nodes.values()): raise ValueError('Duplicate program or copybook name: '+name)
        key=node(kind,name,f'{kind.capitalize()} declared in {filename}.')
        if kind=='program': link(mod,key,'CONTAINS',filename,next((i for i,l in lines if 'PROGRAM-ID' in l),1),'inferred')
        units.append((filename,kind,key,lines))
    if not any(u[1]=='program' for u in units): raise ValueError('Upload at least one file with PROGRAM-ID.')
    definitions={}
    for filename,kind,key,lines in units:
        definitions[key]={}
        for i,line in lines:
            m=re.match(r'\s*(?:0[1-9]|[1-4][0-9]|77)\s+('+NAME+r')\s+PIC(?:TURE)?\s+([^\s.]+)',line)
            if m and m.group(1)!='FILLER':
                name=m.group(1)
                field=node('field',name,f'COBOL field declared with PIC {m.group(2)} in {filename}, line {i}.',scope=nodes[key]['name']+':'+str(i))
                definitions[key].setdefault(name,set()).add(field)
                if kind=='copybook': link(key,field,'DEFINES',filename,i)
    for filename,kind,key,lines in units:
        if kind!='program': continue
        procedure=False
        conditions=[]
        visible={name:set(ids) for name,ids in definitions[key].items()}
        for _,line in lines:
            for m in re.finditer(r'\bCOPY\s+["\']?('+NAME+r')',line):
                copy_id=workspace+':copybook:'+m.group(1)
                for name,ids in definitions.get(copy_id,{}).items(): visible.setdefault(name,set()).update(ids)
        for pos,(i,line) in enumerate(lines):
            if 'PROCEDURE DIVISION' in line: procedure=True
            if procedure and re.match(r'\s*IF\s+',line) and len(conditions)<20:
                block=[]
                for j,statement in lines[pos:pos+12]:
                    block.append(sources[filename][j][:300])
                    if re.match(r'\s*END-IF\b',statement): break
                if re.match(r'\s*END-IF\b',lines[pos+len(block)-1][1]) and not any(re.match(r'\s*IF\s+',x[1]) for x in lines[pos+1:pos+len(block)]):
                    import json
                    conditions.append(json.dumps({'line':i,'file':filename,'snippet':'\n'.join(block),'fields':[next(iter(visible[n])) for n in sorted(set(re.findall(NAME,line)) & visible.keys()) if len(visible[n])==1]}))
            for m in re.finditer(r'\bCALL\s+["\']('+NAME+r')["\']',line):
                link(key,node('program',m.group(1),'Referenced program; source may be missing.',True),'CALLS',filename,i)
            if re.search(r'\bCALL\s+[^"\s\']',line): warnings.append(f'{filename}:{i}: dynamic CALL not resolved')
            for m in re.finditer(r'\bCOPY\s+["\']?('+NAME+r')',line):
                link(key,node('copybook',m.group(1),'Referenced copybook; source may be missing.',True),'COPIES',filename,i)
            if procedure:
                tokens = set(re.findall(NAME,re.sub(r'"[^"]*"|\'[^\']*\'','',line)))
                for name in sorted(tokens & visible.keys()):
                    if len(visible[name])!=1:
                        warnings.append(f'{filename}:{i}: ambiguous field {name}; usage not linked');continue
                    link(key,next(iter(visible[name])),'USES_FIELD',filename,i,'inferred')
        nodes[key]['rule_candidates']=conditions
        # Common embedded SQL statements, including multiline SQL blocks.
        code='\n'.join(line for _,line in lines)
        for sql in re.finditer(r'\bEXEC\s+SQL\b(.*?)\bEND-EXEC\b',code,re.S):
            i=lines[code[:sql.start()].count('\n')][0]
            for pattern,rel in [(r'\b(?:FROM|JOIN)\s+('+NAME+r')','READS'),(r'\b(?:UPDATE|INSERT\s+INTO|DELETE\s+FROM)\s+('+NAME+r')','WRITES')]:
                for m in re.finditer(pattern,sql.group(1)):
                    link(key,node('table',m.group(1),'Table referenced by embedded SQL.'),rel,filename,i)
    for n in list(nodes.values()):
        if n['kind']=='program' and n['stub']: link(mod,n['id'],'CONTAINS','unresolved',0,'unresolved')
    for e in edges.values():
        if nodes[e['target']]['stub']: e['confidence']='unresolved'
    if len(nodes)>200 or len(edges)>2000: raise ValueError('Import exceeds prototype limit of 200 nodes or 2000 edges.')
    warnings.extend(f"{n['name']}: referenced source missing" for n in nodes.values() if n['stub'])
    warnings.append('Static subset only: fields are scoped to the program and its direct copybooks; ambiguous references are skipped. Nested COPY, dynamic calls, aliases, complex SQL and business rules are not resolved.')
    return workspace,list(nodes.values()),list(edges.values()),list(dict.fromkeys(warnings))[:100]
