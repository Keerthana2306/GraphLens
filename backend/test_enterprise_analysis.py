import unittest
from enterprise_analysis import analyze, reachable

class EnterpriseAnalysisTests(unittest.TestCase):
    def setUp(self):
        self.nodes=[{'id':i,'name':i,'kind':k,'summary':i} for i,k in [('A','program'),('B','program'),('F','field'),('R','rule'),('M','module')]]
        self.edges=[{'source':a,'target':b,'type':t} for a,b,t in [('A','B','CALLS'),('A','F','USES_FIELD'),('B','F','USES_FIELD'),('R','B','IMPLEMENTED_IN'),('M','A','CONTAINS')]]
    def test_unique_downstream(self):
        result=analyze(self.nodes,self.edges)
        ranked={r['node']['id']:r for r in result['hotspots']}
        self.assertEqual(ranked['F']['downstream'],3)
        self.assertEqual(ranked['F']['direct'],2)
        self.assertEqual(ranked['F']['affected_programs'],2)
        self.assertNotIn('M',ranked)
    def test_structural_flow(self):
        flow=analyze(self.nodes,self.edges)['flows'][0]
        self.assertEqual(flow['root']['id'],'A')
        self.assertTrue(flow['entry_candidate'])
        self.assertEqual(flow['programs'],2)
        self.assertEqual(flow['rules'],1)
        self.assertEqual({n['id'] for n in flow['graph']['nodes']},{'A','B','F','R'})
    def test_cycle(self):
        edges=self.edges+[{'source':'B','target':'A','type':'CALLS'}]
        flows=analyze(self.nodes,edges)['flows']
        self.assertEqual(len(flows),1)
        self.assertFalse(flows[0]['entry_candidate'])
        self.assertEqual(flows[0]['programs'],2)
    def test_depth_limit(self):
        self.assertEqual(reachable('a',{'a':{'b'},'b':{'c'},'c':{'d'},'d':{'e'},'e':{'f'}},4),{'b','c','d','e'})
    def test_empty(self):
        result=analyze([],[])
        self.assertEqual(result['hotspots'],[])
        self.assertEqual(result['flows'],[])
    def test_unknown_endpoint_and_unresolved(self):
        edges=self.edges+[{'source':'A','target':'unknown','type':'CALLS'},{'source':'B','target':'A','type':'CALLS','confidence':'unresolved'}]
        result=analyze(self.nodes,edges)
        self.assertEqual(result['relationships'],6)
        self.assertEqual(result['unresolved'],1)

if __name__=='__main__':
    unittest.main()
