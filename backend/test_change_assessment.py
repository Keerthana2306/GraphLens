import unittest
from change_assessment import assess

class AssessmentTests(unittest.TestCase):
    def setUp(self):
        self.root={'id':'f','name':'PAY-AMOUNT','kind':'field','summary':'Amount'}
        self.program={'id':'p','name':'PAYMENT','kind':'program','summary':'Payment'}
        self.rule={'id':'r','name':'Approval rule','kind':'rule','summary':'Rule'}
        self.other={'id':'x','name':'Other','kind':'program','summary':'Unrelated'}
        self.graph={'nodes':[self.root,self.program,self.rule,self.other],'edges':[
            {'source':'p','target':'f','type':'USES_FIELD','confidence':'inferred','file':'PAYMENT.cbl','line':8},
            {'source':'r','target':'p','type':'IMPLEMENTED_IN','confidence':'inferred'},
            {'source':'f','target':'x','type':'BELONGS_TO','confidence':'explicit'},
        ]}
    def test_downstream_and_evidence(self):
        result=assess(self.root,self.graph,'field_length','Increase width')
        self.assertEqual({n['id'] for n in result['affected']},{'p','r'})
        by_id={n['id']:n for n in result['affected']}
        self.assertEqual(by_id['r']['hops'],2)
        self.assertEqual(by_id['p']['path'][0]['line'],8)
        self.assertEqual(by_id['r']['confidence'],'inferred')
        self.assertEqual(len(result['tests']),3)
    def test_change_type_validation(self):
        with self.assertRaises(ValueError):
            assess(self.root,self.graph,'remove_program','Remove it')
    def test_no_dependents(self):
        r=assess(self.root,{'nodes':[self.root],'edges':[]},'field_length','Increase width')
        self.assertEqual(r['affected'],[])
        self.assertEqual(r['risk'],'low')
        self.assertIn('not a runtime simulation',r['note'])
    def test_read_only(self):
        import copy
        before=copy.deepcopy(self.graph)
        assess(self.root,self.graph,'data_type','Change type')
        self.assertEqual(self.graph,before)
    def test_different_change_types(self):
        a=assess(self.root,self.graph,'field_length','Increase width')
        b=assess(self.root,self.graph,'data_type','Change type')
        self.assertEqual(a['risk'],'medium')
        self.assertEqual(b['risk'],'high')
        self.assertNotEqual(a['tests'][0]['scenario'],b['tests'][0]['scenario'])

if __name__=='__main__':
    unittest.main()
