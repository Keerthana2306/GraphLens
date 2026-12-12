"""Refresh only GraphLens synthetic demo entities; preserve imported workspaces."""
import os
from collections import defaultdict
from pathlib import Path
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv(Path(__file__).with_name('.env'))
MODULES = {'Customer': 'Manages customer profiles and identity checks.', 'Account': 'Maintains accounts, balances and spending limits.', 'Card': 'Manages card issuance, PINs and authorizations.', 'Transaction': 'Validates, posts and settles card payments.', 'Reporting': 'Produces financial and regulatory reports.'}
# table | module | summary | field names and business descriptions (five per table)
TABLES = '''CUSTOMER|Customer|Stores customer identity and contact records.|CUST-ID:Unique customer identifier;CUST-NAME:Customer full name;CUST-STATUS:Customer activity status;CUST-KYC:Identity verification status;CUST-EMAIL:Customer email address
ACCOUNT|Account|Stores account balances and credit limits.|ACCT-ID:Unique account identifier;CUST-BALANCE:Current customer account balance;AVAIL-BALANCE:Funds available for spending;CREDIT-LIMIT:Maximum permitted credit;ACCT-STATUS:Account activity status
CARD|Card|Stores card details and lifecycle status.|CARD-NUMBER:Unique card reference;CARD-EXPIRY:Card expiration date;CARD-STATUS:Card activity status;CARD-ACCT:Account linked to the card;PIN-FAIL-COUNT:Number of consecutive failed PIN checks
TXN|Transaction|Stores card payments and reversals.|TXN-ID:Unique payment identifier;TXN-AMOUNT:Payment amount;TXN-DATE:Payment date;TXN-STATUS:Payment processing status;MERCHANT-ID:Merchant identifier
LEDGER|Transaction|Stores accounting entries for posted payments.|LEDGER-ID:Unique accounting entry;DEBIT-AMOUNT:Amount debited;CREDIT-AMOUNT:Amount credited;POST-DATE:Accounting posting date;SETTLE-STATUS:Settlement status
PIN_AUDIT|Card|Records PIN verification attempts without storing PIN values.|PIN-EVENT-ID:Unique PIN attempt identifier;PIN-RESULT:Outcome of a PIN check;PIN-TIME:Time of a PIN attempt;PIN-CARD:Card reference for a PIN attempt;PIN-CHANNEL:Channel used for a PIN check
AUTH_LOG|Card|Records card authorization decisions.|AUTH-ID:Unique authorization identifier;AUTH-RESULT:Authorization decision;AUTH-AMOUNT:Requested authorization amount;AUTH-CARD:Card reference for an authorization;AUTH-TIME:Time of an authorization
REPORT|Reporting|Stores generated financial and compliance reports.|REPORT-ID:Unique report identifier;REPORT-DATE:Reporting date;REPORT-TYPE:Category of report;TOTAL-AMOUNT:Total amount reported;REPORT-STATUS:Report generation status'''
# copybook | module | table | fields; program field access is derived from its copied records.
COPYBOOKS = '''CUSTREC|Customer|CUSTOMER|CUST-ID,CUST-NAME,CUST-STATUS,CUST-KYC,CUST-EMAIL
CUSTKEY|Customer|CUSTOMER|CUST-ID,CUST-STATUS
ACCTREC|Account|ACCOUNT|ACCT-ID,CUST-BALANCE,AVAIL-BALANCE,ACCT-STATUS
ACCTLMT|Account|ACCOUNT|ACCT-ID,AVAIL-BALANCE,CREDIT-LIMIT
CARDREC|Card|CARD|CARD-NUMBER,CARD-EXPIRY,CARD-STATUS,CARD-ACCT,PIN-FAIL-COUNT
PINREC|Card|PIN_AUDIT|PIN-EVENT-ID,PIN-RESULT,PIN-TIME,PIN-CARD,PIN-CHANNEL
AUTHREC|Card|AUTH_LOG|AUTH-ID,AUTH-RESULT,AUTH-AMOUNT,AUTH-CARD,AUTH-TIME
TXNREC|Transaction|TXN|TXN-ID,TXN-AMOUNT,TXN-DATE,TXN-STATUS,MERCHANT-ID
LEDGREC|Transaction|LEDGER|LEDGER-ID,DEBIT-AMOUNT,CREDIT-AMOUNT,POST-DATE,SETTLE-STATUS
RPTREC|Reporting|REPORT|REPORT-ID,REPORT-DATE,REPORT-TYPE,TOTAL-AMOUNT,REPORT-STATUS'''
# program | module | summary | copies | reads | writes | calls | additional fields
PROGRAMS = '''CUSTUPD|Customer|Updates customer contact and identity information.|CUSTREC|CUSTOMER|CUSTOMER|CUSTVAL,CUSTKYC|-
CUSTVAL|Customer|Checks whether customer information is valid.|CUSTREC|CUSTOMER|-|-|-
CUSTINQ|Customer|Retrieves customer profile and account information.|CUSTREC,ACCTREC|CUSTOMER,ACCOUNT|-|ACCTINQ|-
CUSTADD|Customer|Registers a new customer after identity checks.|CUSTREC|CUSTOMER|CUSTOMER|CUSTVAL,CUSTKYC,ACCTOPEN|-
CUSTKYC|Customer|Checks whether customer identity verification is complete.|CUSTREC|CUSTOMER|-|-|-
CUSTMERG|Customer|Consolidates duplicate customer records.|CUSTREC|CUSTOMER,ACCOUNT|CUSTOMER|CUSTVAL,ACCTUPD|-
CUSTSTAT|Customer|Updates customer status based on account activity.|CUSTKEY,ACCTREC|CUSTOMER,ACCOUNT|CUSTOMER|ACCTINQ|-
ACCTINQ|Account|Retrieves account status and current available funds.|ACCTREC|ACCOUNT|-|BALCHECK|-
ACCTOPEN|Account|Opens a new account for an eligible customer.|ACCTREC,CUSTKEY|CUSTOMER|ACCOUNT|CUSTVAL,ACCTLIM|-
ACCTUPD|Account|Updates account details and refreshes spending limits.|ACCTREC|ACCOUNT|ACCOUNT|ACCTLIM|-
BALCHECK|Account|Checks account funds and available spending capacity.|ACCTREC,ACCTLMT|ACCOUNT|-|-|-
BALUPD|Account|Updates account balances after a payment or reversal.|ACCTREC,LEDGREC|ACCOUNT,LEDGER|ACCOUNT|ACCTINQ|-
ACCTLIM|Account|Calculates and checks account credit limits.|ACCTLMT|ACCOUNT|ACCOUNT|BALCHECK|-
ACCTCLOS|Account|Closes eligible accounts and blocks linked cards.|ACCTREC,CARDREC|ACCOUNT,CARD|ACCOUNT|ACCTINQ,CARDBLK|-
CARDAUTH|Card|Approves or declines card payments using status and balance checks.|CARDREC,AUTHREC,ACCTREC|CARD,ACCOUNT|AUTH_LOG|CARDPIN,CARDSTAT,ACCTINQ,TXNVAL|-
CARDISS|Card|Issues a new card for an active account.|CARDREC,ACCTREC|ACCOUNT,CARD|CARD|ACCTINQ,CARDSTAT|-
CARDPIN|Card|Verifies PIN results and blocks cards after repeated failures.|CARDREC,PINREC|CARD,PIN_AUDIT|CARD,PIN_AUDIT|CARDBLK|PIN-FAIL-COUNT
CARDBLK|Card|Blocks cards that are no longer permitted to make payments.|CARDREC|CARD|CARD|-|CARD-STATUS
CARDINQ|Card|Retrieves card details and the linked account balance.|CARDREC,ACCTREC|CARD,ACCOUNT|-|ACCTINQ|-
CARDRNW|Card|Renews an eligible card before expiration.|CARDREC|CARD|CARD|CARDSTAT,ACCTINQ|-
CARDSTAT|Card|Checks card status and expiration before use.|CARDREC|CARD|-|-|-
TXNPOST|Transaction|Posts approved payments and updates account balances.|TXNREC,LEDGREC,ACCTREC|TXN,ACCOUNT,AUTH_LOG|TXN,LEDGER|CARDAUTH,TXNFEE,BALUPD,TXNLOG|-
TXNVAL|Transaction|Validates payment amounts and transaction details.|TXNREC,ACCTLMT|TXN,ACCOUNT|-|BALCHECK|-
TXNREV|Transaction|Reverses eligible payments and restores available funds.|TXNREC,LEDGREC,ACCTREC|TXN,LEDGER,ACCOUNT|TXN,LEDGER|TXNINQ,BALUPD,TXNLOG|-
TXNFEE|Transaction|Calculates fees applicable to card payments.|TXNREC,LEDGREC|TXN|LEDGER|-|-
TXNSET|Transaction|Settles posted transactions into the accounting ledger.|TXNREC,LEDGREC|TXN,LEDGER|LEDGER,TXN|TXNINQ,TXNLOG|-
TXNLOG|Transaction|Records transaction status for later auditing.|TXNREC|TXN|TXN|-|-
TXNINQ|Transaction|Retrieves payment history and posting status.|TXNREC,LEDGREC|TXN,LEDGER|-|-|-
RPTDAY|Reporting|Produces a daily payment and balance report.|RPTREC,TXNREC,ACCTREC|TXN,ACCOUNT|REPORT|RPTBAL,RPTTXN|-
RPTMON|Reporting|Summarizes monthly financial activity.|RPTREC,LEDGREC|LEDGER,REPORT|REPORT|RPTDAY,RPTBAL|-
RPTAUD|Reporting|Produces an audit report of authorizations and PIN attempts.|RPTREC,AUTHREC,PINREC|AUTH_LOG,PIN_AUDIT|REPORT|CARDINQ,TXNINQ|-
RPTBAL|Reporting|Summarizes customer balances and reconciles ledger totals.|RPTREC,ACCTREC,LEDGREC|ACCOUNT,LEDGER|REPORT|ACCTINQ|-
RPTCARD|Reporting|Reports active, expired and blocked card totals.|RPTREC,CARDREC|CARD|REPORT|CARDSTAT|-
RPTTXN|Reporting|Reports transaction volumes and settlement totals.|RPTREC,TXNREC,LEDGREC|TXN,LEDGER|REPORT|TXNINQ|-
RPTREG|Reporting|Generates compliance reports using customer and audit information.|RPTREC,CUSTREC|CUSTOMER,REPORT|REPORT|CUSTKYC,RPTAUD,RPTMON|-'''
# id | module | plain-English rule name | implementing programs | applies-to ids
RULES = '''R01|Card|Block card after 3 failed PIN attempts|CARDPIN,CARDBLK|field:PIN-FAIL-COUNT,table:CARD
R02|Card|Decline expired or blocked cards|CARDAUTH,CARDSTAT|field:CARD-EXPIRY,field:CARD-STATUS
R03|Account|Do not approve spending above available funds|BALCHECK,CARDAUTH,TXNVAL|field:AVAIL-BALANCE,field:CUST-BALANCE
R04|Account|Keep customer balances in sync with ledger postings|BALUPD,TXNPOST,TXNREV,RPTBAL|field:CUST-BALANCE,table:LEDGER
R05|Customer|Verify customer identity before opening an account|CUSTKYC,CUSTADD,ACCTOPEN|field:CUST-KYC,table:CUSTOMER
R06|Account|Open cards only for active accounts|CARDISS,ACCTINQ|field:ACCT-STATUS,table:ACCOUNT
R07|Transaction|Post only approved transactions|TXNPOST,CARDAUTH|field:AUTH-RESULT,field:TXN-STATUS
R08|Transaction|Payment amounts must be positive|TXNVAL|field:TXN-AMOUNT
R09|Transaction|Reverse only previously posted transactions|TXNREV,TXNINQ|field:TXN-STATUS,table:TXN
R10|Account|Do not close accounts with outstanding balances|ACCTCLOS,ACCTINQ|field:CUST-BALANCE,field:ACCT-STATUS
R11|Reporting|Reconcile daily ledger totals against account balances|RPTDAY,RPTBAL|field:CUST-BALANCE,table:LEDGER
R12|Reporting|Retain authorization and PIN audit results|RPTAUD,CARDPIN,TXNLOG|table:AUTH_LOG,table:PIN_AUDIT'''
PREFIX = {'Module':'mod', 'Program':'prog', 'Copybook':'copy', 'Field':'field', 'Table':'table', 'Rule':'rule'}

def build():
    nodes, edges, copied_fields = defaultdict(list), defaultdict(set), {}
    def add(label, name, summary, module=None, key=None):
        row = dict(id=f'{PREFIX[label]}:{key or name}', name=name, kind=label.lower(), summary=summary)
        if module: row['module'] = module
        nodes[label].append(row)
        return row['id']
    def link(a, typ, b): edges[typ].add((a, b))
    def split(s): return [] if s == '-' else s.split(',')
    for name, summary in MODULES.items(): add('Module', name, summary)
    for row in TABLES.splitlines():
        name, module, summary, fields = row.split('|')
        t = add('Table', name, summary, module)
        for field in fields.split(';'):
            name, desc = field.split(':', 1)
            f = add('Field', name, f'Stores the {desc[0].lower()+desc[1:]}.', module)
            link(f, 'BELONGS_TO', t)
    for row in COPYBOOKS.splitlines():
        name, module, table, fields = row.split('|')
        c = add('Copybook', name, f'Defines the shared {table.lower().replace("_", " ")} record layout.', module)
        copied_fields[name] = split(fields)
        for f in copied_fields[name]: link(c, 'DEFINES', 'field:'+f)
    for row in PROGRAMS.splitlines():
        name, module, summary, copies, reads, writes, calls, extra = row.split('|')
        p = add('Program', name, summary, module)
        link('mod:'+module, 'CONTAINS', p)
        for c in split(copies):
            link(p, 'COPIES', 'copy:'+c)
            for f in copied_fields[c]: link(p, 'USES_FIELD', 'field:'+f)
        for f in split(extra): link(p, 'USES_FIELD', 'field:'+f)
        for typ, prefix, values in [('READS','table:',reads), ('WRITES','table:',writes), ('CALLS','prog:',calls)]:
            for value in split(values): link(p, typ, prefix+value)
    for row in RULES.splitlines():
        key, module, name, programs, targets = row.split('|')
        r = add('Rule', name, name+'.', module, key)
        for p in split(programs): link(r, 'IMPLEMENTED_IN', 'prog:'+p)
        for t in split(targets): link(r, 'APPLIES_TO', t)
    ids = {n['id'] for group in nodes.values() for n in group}
    assert len(ids) == sum(map(len, nodes.values()))
    assert all(a in ids and b in ids for group in edges.values() for a,b in group)
    return nodes, edges

def seed():
    nodes, edges = build()
    with GraphDatabase.driver(os.getenv('NEO4J_URI','bolt://localhost:7687'), auth=(os.getenv('NEO4J_USERNAME','neo4j'), os.getenv('NEO4J_PASSWORD','password123'))) as driver:
        with driver.session(database=os.getenv('NEO4J_DATABASE','neo4j')) as session:
            session.run('CREATE CONSTRAINT entity_id IF NOT EXISTS FOR (n:Entity) REQUIRE n.id IS UNIQUE').consume()
            session.run('CREATE FULLTEXT INDEX nameIdx IF NOT EXISTS FOR (n:Entity) ON EACH [n.name, n.summary]').consume()
            def replace(tx):
                tx.run('MATCH (n:Entity) WHERE n.workspace IS NULL AND n.id IN $ids DETACH DELETE n', ids=[r['id'] for group in nodes.values() for r in group]).consume()
                for label, rows in nodes.items(): tx.run(f'UNWIND $rows AS row CREATE (n:Entity:{label}) SET n = row', rows=rows).consume()
                for typ, pairs in edges.items():
                    tx.run(f'UNWIND $rows AS row MATCH (a:Entity {{id:row[0]}}), (b:Entity {{id:row[1]}}) CREATE (a)-[:{typ}]->(b)', rows=[list(p) for p in sorted(pairs)]).consume()
            session.execute_write(replace)
            session.run('CALL db.awaitIndex("nameIdx", 60)').consume()
    print(f'Seeded {sum(map(len,nodes.values()))} nodes and {sum(map(len,edges.values()))} relationships.')

if __name__ == '__main__': seed()
