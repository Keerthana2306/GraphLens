"""Generate synthetic COBOL fixtures for static GraphLens analysis.
Not a runnable banking application; no real data, database or transaction execution.
Run from any directory: python examples/generate_banking_demo.py
"""
from pathlib import Path
OUT=Path(__file__).with_name('banking_demo')
COPYBOOKS={
 'ACCTREC':[('ACCOUNT-ID','X(12)'),('ACCOUNT-BALANCE','9(8)V99'),('ACCOUNT-STATUS','X'),('DAILY-LIMIT','9(8)V99')],
 'PAYREC':[('PAYMENT-ID','X(12)'),('PAY-AMOUNT','9(8)V99'),('PAY-STATUS','X'),('MERCHANT-ID','X(10)')],
 'CUSTREC':[('CUSTOMER-ID','X(12)'),('KYC-STATUS','X'),('CUSTOMER-STATUS','X')],
 'CARDREC':[('CARD-ID','X(16)'),('CARD-STATUS','X'),('PIN-FAILURES','9(2)')],
 'LEDGREC':[('LEDGER-AMOUNT','9(8)V99'),('SETTLEMENT-STATUS','X'),('POSTING-DATE','9(8)')],
}
# name, copies, procedure statements. Deliberately straightforward parser-supported syntax.
PROGRAMS={
 'PAYMENT':(['ACCTREC','PAYREC'],['CALL "CHECKFUNDS"','CALL "CHECKLIMIT"','CALL "FRAUDCHK"','CALL "PAYPOST"','DISPLAY PAY-AMOUNT']),
 'CHECKFUNDS':(['ACCTREC','PAYREC'],['EXEC SQL SELECT BALANCE FROM ACCOUNT END-EXEC','IF ACCOUNT-BALANCE >= PAY-AMOUNT','    DISPLAY "FUNDS AVAILABLE"','END-IF']),
 'CHECKLIMIT':(['ACCTREC','PAYREC'],['IF PAY-AMOUNT <= DAILY-LIMIT','    DISPLAY "WITHIN LIMIT"','END-IF']),
 'FRAUDCHK':(['PAYREC','CARDREC'],['EXEC SQL SELECT STATUS FROM FRAUD_ALERT END-EXEC','IF PAY-AMOUNT > 50000','    DISPLAY "REVIEW REQUIRED"','END-IF','CALL "CARDVALID"']),
 'PAYPOST':(['ACCTREC','PAYREC','LEDGREC'],['IF PAY-STATUS = "A"','    DISPLAY "READY TO POST"','END-IF','EXEC SQL INSERT INTO TRANSACTION_LOG VALUES (:PAYMENT-ID) END-EXEC','CALL "BALUPDATE"','CALL "LEDGERPOST"']),
 'BALUPDATE':(['ACCTREC','PAYREC'],['SUBTRACT PAY-AMOUNT FROM ACCOUNT-BALANCE','EXEC SQL UPDATE ACCOUNT SET BALANCE = :ACCOUNT-BALANCE END-EXEC']),
 'LEDGERPOST':(['PAYREC','LEDGREC'],['MOVE PAY-AMOUNT TO LEDGER-AMOUNT','EXEC SQL INSERT INTO LEDGER VALUES (:LEDGER-AMOUNT) END-EXEC']),
 'ACCTOPEN':(['ACCTREC','CUSTREC'],['CALL "KYCHECK"','IF KYC-STATUS = "Y"','    DISPLAY "IDENTITY VERIFIED"','END-IF','EXEC SQL INSERT INTO ACCOUNT VALUES (:ACCOUNT-ID) END-EXEC']),
 'KYCHECK':(['CUSTREC'],['EXEC SQL SELECT STATUS FROM CUSTOMER END-EXEC','IF CUSTOMER-STATUS = "A"','    DISPLAY "ACTIVE CUSTOMER"','END-IF']),
 'CARDISSUE':(['ACCTREC','CARDREC'],['EXEC SQL SELECT STATUS FROM ACCOUNT END-EXEC','IF ACCOUNT-STATUS = "A"','    DISPLAY "ACCOUNT ACTIVE"','END-IF','CALL "CARDVALID"']),
 'CARDVALID':(['CARDREC'],['EXEC SQL SELECT STATUS FROM CARD END-EXEC','IF CARD-STATUS = "A"','    DISPLAY "CARD ACTIVE"','END-IF','IF PIN-FAILURES >= 3','    DISPLAY "BLOCK CARD"','END-IF']),
 'DAYREPORT':(['ACCTREC','LEDGREC'],['CALL "RECONCILE"','EXEC SQL INSERT INTO REPORT VALUES (:POSTING-DATE) END-EXEC']),
 'RECONCILE':(['ACCTREC','LEDGREC'],['EXEC SQL SELECT BALANCE FROM ACCOUNT END-EXEC','EXEC SQL SELECT AMOUNT FROM LEDGER END-EXEC','IF SETTLEMENT-STATUS = "P"','    DISPLAY "PENDING SETTLEMENT"','END-IF','DISPLAY ACCOUNT-BALANCE']),
}
def generate():
    OUT.mkdir(exist_ok=True)
    for name,fields in COPYBOOKS.items():
        lines=['       01 '+name+'-DATA.']+['           05 '+field+' PIC '+pic+'.' for field,pic in fields]
        (OUT/(name+'.cpy')).write_text('\n'.join(lines)+'\n',encoding='utf-8')
    for name,(copies,body) in PROGRAMS.items():
        lines=['       IDENTIFICATION DIVISION.','       PROGRAM-ID. '+name+'.','       DATA DIVISION.','       WORKING-STORAGE SECTION.']+['       COPY '+c+'.' for c in copies]+['       PROCEDURE DIVISION.']+['           '+s for s in body]+['           GOBACK.']
        # Static fixtures use one source statement per line; wrap SQL to stay in fixed-format columns.
        fixed=[]
        for line in lines:
            if len(line)>72 and ' END-EXEC' in line:
                line=line.replace(' END-EXEC','\n           END-EXEC')
            if any(len(part)>72 for part in line.splitlines()):
                raise ValueError('Line exceeds fixed-format limit: '+line)
            fixed.extend(line.splitlines())
        (OUT/(name+'.cbl')).write_text('\n'.join(fixed)+'\n',encoding='utf-8')
    print(f'Generated {len(PROGRAMS)} programs and {len(COPYBOOKS)} copybooks in {OUT}')
if __name__=='__main__': generate()
