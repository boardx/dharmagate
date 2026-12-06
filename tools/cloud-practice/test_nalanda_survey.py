"""Development checks for the survey-register report using an authored non-site fixture."""
from copy import deepcopy
import math
import unittest
from nalanda_survey_residuals import residuals


class SurveyTest(unittest.TestCase):
    def setUp(self):
        points=[]
        for i,(x,z) in enumerate([(0,0),(0,2),(3,0),(2,3),(1,1),(2,1)]):
            e,n=(.3,.4) if i==4 else (0,0)
            points.append({'id':str(i),'definition':'synthetic fixture point '+str(i),'role':'fit' if i<4 else 'check',
                'scene':[x,z],'surveyed':[5000+2*x+z+e,7000-x+3*z+n]})
        self.data={'datasetVersion':'synthetic','analysisRightsRef':'authored local fixture','horizontalDatum':'synthetic plane','units':'m','points':points}

    def test_held_out_errors(self):
        report=residuals(self.data)
        self.assertEqual(report['fitPointIds'],['0','1','2','3'])
        a,b=report['independentChecks']
        self.assertAlmostEqual(a['eastMetres'],.3)
        self.assertAlmostEqual(a['northMetres'],.4)
        self.assertAlmostEqual(a['horizontalMetres'],.5)
        self.assertAlmostEqual(b['horizontalMetres'],0)
        self.assertAlmostEqual(report['horizontalRmseMetres'],math.sqrt(.25/2))
        self.assertIsNone(report['toleranceMetres'])

    def test_requires_rights_and_independence(self):
        for key in ['datasetVersion','horizontalDatum','analysisRightsRef']:
            with self.subTest(key=key),self.assertRaises(ValueError):residuals({**self.data,key:''})
        points=self.data['points']
        with self.assertRaises(ValueError):residuals({**self.data,'points':points[:4]})
        repeated=deepcopy(points);repeated[-1]['scene']=points[0]['scene']
        with self.assertRaises(ValueError):residuals({**self.data,'points':repeated})
        line=deepcopy(points)
        for i,p in enumerate(line[:4]):p['scene']=[i,i]
        with self.assertRaises(ValueError):residuals({**self.data,'points':line})


if __name__=='__main__':unittest.main()
