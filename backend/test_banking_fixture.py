import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import sys
from cobol_import import parse
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'examples'))
import generate_banking_demo as demo

class BankingFixtureTests(unittest.TestCase):
    def test_import_and_scope(self):
        with TemporaryDirectory() as folder:
            old=demo.OUT
            try:
                demo.OUT=Path(folder)
                demo.generate()
                files=[SimpleNamespace(name=p.name,content=p.read_text(encoding='utf-8')) for p in sorted(demo.OUT.iterdir())]
                ws,nodes,edges,warnings=parse(files,'Banking fixture')
                self.assertEqual(len(files),18)
                self.assertEqual(sum(n['kind']=='program' for n in nodes),13)
                self.assertEqual(sum(n['kind']=='copybook' for n in nodes),5)
                self.assertEqual(sum(n['kind']=='table' for n in nodes),7)
                self.assertEqual(sum(len(n.get('rule_candidates',[])) for n in nodes),10)
                self.assertFalse(any(n.get('stub') for n in nodes))
                self.assertTrue(all(n['workspace']==ws for n in nodes))
                self.assertTrue(all(e['file'] and e['line']>0 for e in edges))
                ws2,nodes2,_,_=parse(files,'Second import')
                self.assertNotEqual(ws,ws2)
                self.assertFalse({n['id'] for n in nodes}&{n['id'] for n in nodes2})
            finally:
                demo.OUT=old

if __name__=='__main__': unittest.main()
