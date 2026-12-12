# GraphLens

**AI-assisted knowledge graph exploration and change intelligence for legacy COBOL applications.**

CODERED '26 · Unisys Track · PS 01: Intelligent Knowledge Graph Visualization

GraphLens helps developers, modernization teams, business analysts and QA engineers understand legacy dependencies without having to write Cypher. It combines deterministic Neo4j graph retrieval with optional Gemini interpretation and human-reviewed business rules.

## Working prototype

- Interactive module, program, copybook, table, field and rule exploration.
- Natural-language questions mapped to bounded, predefined Cypher query templates.
- Upstream/downstream impact analysis and shortest dependency evidence paths.
- COBOL source upload with file/line evidence and explicit, inferred or unresolved relationship classifications.
- AI-assisted suggestions for simple IF blocks; human approval before creating graph rule nodes.
- Read-only what-if assessments, heuristic risk, regression recommendations and printable HTML reports.
- Workspace-level dependency hotspots, structural program call views, import quality notes and confirmed deletion of imported graphs.
- Business and developer views, node filters, edge labels and graph zoom controls.

## Architecture

```mermaid
flowchart LR
  U[Developer or analyst] --> F[React + TypeScript / Cytoscape]
  F -->|HTTP JSON + workspace ID| B[FastAPI]
  S[COBOL source files] --> B
  B --> P[Bounded static parser]
  P --> N[(Neo4j)]
  B -->|Parameterized Cypher| N
  B --> A[Optional Gemini or OpenAI]
  A --> B
  N --> B
  B --> F
  F --> R[Printable impact report]
```

Neo4j stores the graph; Python computes change assessments and bounded dependency analytics. AI interprets questions and retrieved evidence, and suggests descriptions for captured rule candidates. AI output does not execute arbitrary Cypher or modify the graph without explicit rule approval.

## Local setup (Windows PowerShell)

Requirements: Python with pip, Node.js compatible with the Vite version in package.json, npm, Docker, Neo4j 5.x with support for scoped CALL subqueries, and optionally a Gemini API key.

```powershell
git clone https://github.com/Keerthana2306/GraphLens.git
cd GraphLens
docker run --name neo -p 127.0.0.1:7474:7474 -p 127.0.0.1:7687:7687 -e NEO4J_AUTH=neo4j/password123 -d neo4j:5.26
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

For a new installation only, edit backend/.env to set the local database credentials. Use a private Gemini key and a model available to your account. Do not commit .env. The example password is for local demo use only. Existing users should start their existing Neo4j container instead of creating another one.

```powershell
python seed.py
python -m uvicorn main:app --reload --port 8000
```

The seed command refreshes known synthetic demo entities, preserving imported workspace entities. Do not run it against an unrelated or production database.

In a second terminal, from the repository root:

```powershell
cd frontend
npm install
npm run build
npm run dev
```

Open http://localhost:5173. API documentation: http://localhost:8000/docs. The prototype is local-first; no public deployment is claimed.

## Demonstration dataset

The default Banking demo is a predefined synthetic graph. It has business rules but no underlying source snippets. The separate source fixture demonstrates real static ingestion.

From repository root:

```powershell
python examples/generate_banking_demo.py
```

Import all 18 files inside examples/banking_demo (13 programs and 5 copybooks). Name the application Legacy Banking Source Demo.

Suggested demonstration:
1. Expand the imported application, then PAYMENT. Inspect CALLS and COPY evidence.
2. Ask "Which programs depend on CHECKFUNDS?" or "What is affected if I change PAY-AMOUNT?"
3. Open Business rules > Extract & review. Review the CHECKFUNDS condition and approve a source-backed description.
4. Select PAY-AMOUNT and assess a proposed increase in integer digits from 8 to 12. Review affected components and suggested tests; download the report.
5. Open Enterprise analysis to inspect hotspots and visualize PAYMENT process dependencies.
6. Switch back to the predefined Banking demo to demonstrate module-level abstraction and existing business rules.

The COBOL fixtures are synthetic examples intended for static parsing, not compiled or executed banking software. No real customer data is included.

## Validation

From backend with the virtual environment active:

```powershell
python -m unittest test_change_assessment test_enterprise_analysis test_banking_fixture -v
```

The suite contains 12 test methods covering bounded traversal, risk categories, paths, read-only assessments, structural flow extraction, cycle handling and fixture parsing/isolation. Run the suite to establish actual results for your environment. Frontend validation: npm run build. Live Neo4j integration and user workflows require separate manual verification.

## Scope and limitations

- Parser supports a bounded COBOL subset: literal CALL, direct COPY, PIC fields, common embedded SQL and simple non-nested IF blocks. Dynamic calls, complex SQL, nested copybooks and runtime behavior are not fully resolved.
- Import limits: 20 files, 200 nodes and 2,000 relationships. Analytics limits: 1,000 components and 10,000 relationships. Impact uses up to four hops in the UI.
- Risk and hotspot scores are structural heuristics, not measured business criticality or runtime predictions. Regression recommendations are not executed tests.
- Workspace IDs scope application data but are not authentication or authorization. This prototype is intended for local use with synthetic or authorized source only. Source snippets may be sent to the configured external AI provider when AI rule suggestions are requested.
- AI may be unavailable; deterministic exploration and assessments remain available.
- No production SLA, performance benchmark or enterprise deployment is claimed.

## Future roadmap

Advanced COBOL parsing and control-flow analysis; runtime trace integration; executable test generation; rule versioning; graph-scale optimization; authenticated role-based access, audit logs and secure enterprise deployment.
