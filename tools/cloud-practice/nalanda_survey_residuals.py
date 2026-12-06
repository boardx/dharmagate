"""Report horizontal residuals at withheld points from a locally authorised planar survey.

Usage: python tools/cloud-practice/nalanda_survey_residuals.py [survey.json]
Omit the file to see the current project status. The input contains datasetVersion,
analysisRightsRef, horizontalDatum, units ("m"), and points. Each point has a unique
id, definition, role ("fit" or "check"), scene [x,z] and surveyed [east,north] in metres.
Pass toleranceMetres only when supplied by the survey owner. This tool does not
certify the data, modify the campus, publish coordinates or assess elevation.
"""
import argparse
import json
import math
from pathlib import Path


def text(value):
    return isinstance(value,str) and bool(value.strip())


def finite(value):
    return type(value) in (int,float) and math.isfinite(value)


def residuals(data):
    if not isinstance(data,dict):raise ValueError('Expected a JSON object')
    for key in ['datasetVersion','analysisRightsRef','horizontalDatum']:
        if not text(data.get(key)):raise ValueError('Missing '+key)
    if data.get('units')!='m':raise ValueError('Expected a projected/local horizontal datum in metres (units=m)')
    tolerance=data.get('toleranceMetres')
    if tolerance is not None and (not finite(tolerance) or tolerance<=0):
        raise ValueError('toleranceMetres must be a positive finite number')
    pts=data.get('points')
    if not isinstance(pts,list):raise ValueError('Expected a points array')
    seen_id=set();seen_scene=set();seen_survey=set()
    for point in pts:
        if not isinstance(point,dict) or not text(point.get('id')) or not text(point.get('definition')):
            raise ValueError('Each point needs an ID and a point definition')
        if point.get('role') not in ('fit','check'):raise ValueError('Expected fit or check')
        for key in ['scene','surveyed']:
            v=point.get(key)
            if not isinstance(v,list) or len(v)!=2 or not all(finite(n) for n in v):
                raise ValueError('Expected two finite coordinates for '+key)
        for value,seen in [(point['id'],seen_id),(tuple(point['scene']),seen_scene),(tuple(point['surveyed']),seen_survey)]:
            if value in seen:raise ValueError('Repeated ID or point location: '+point['id'])
            seen.add(value)
    fit=[p for p in pts if p['role']=='fit'];check=[p for p in pts if p['role']=='check']
    if len(fit)<3 or not check:raise ValueError('Need three non-collinear fit points and at least one withheld check')
    def mean(key,i):return math.fsum(p[key][i] for p in fit)/len(fit)
    centre=[mean('scene',i) for i in range(2)]
    origin=[mean('surveyed',i) for i in range(2)]
    uv=[(p['scene'][0]-centre[0],p['scene'][1]-centre[1]) for p in fit]
    xx=math.fsum(x*x for x,z in uv);xz=math.fsum(x*z for x,z in uv);zz=math.fsum(z*z for x,z in uv)
    det=xx*zz-xz*xz
    if det<=1e-12*(xx+zz)**2:raise ValueError('Fit points are collinear or poorly conditioned')
    # Centred least-squares affine fit, with independent coefficients for E and N.
    coeff=[]
    for i in range(2):
        dx=math.fsum(x*(p['surveyed'][i]-origin[i]) for (x,z),p in zip(uv,fit))
        dz=math.fsum(z*(p['surveyed'][i]-origin[i]) for (x,z),p in zip(uv,fit))
        coeff.append(((zz*dx-xz*dz)/det,(xx*dz-xz*dx)/det))
    rows=[]
    for p in check:
        x,z=(n-c for n,c in zip(p['scene'],centre))
        east,north=(v-(o+a*x+b*z) for v,o,(a,b) in zip(p['surveyed'],origin,coeff))
        rows.append({'id':p['id'],'definition':p['definition'],'eastMetres':east,'northMetres':north,'horizontalMetres':math.hypot(east,north)})
    return {'status':'independent horizontal residuals calculated; certification pending',
            **{k:data[k] for k in ['datasetVersion','analysisRightsRef','horizontalDatum','units']},
            'residualConvention':'surveyed minus predicted','fitPointIds':[p['id'] for p in fit],
            'independentChecks':rows,'horizontalRmseMetres':math.sqrt(math.fsum(p['horizontalMetres']**2 for p in rows)/len(rows)),
            'maximumHorizontalMetres':max(p['horizontalMetres'] for p in rows),'toleranceMetres':tolerance}


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('survey',nargs='?',type=Path)
    args=parser.parse_args()
    try:
        report=residuals(json.loads(args.survey.read_text())) if args.survey else {
            'status':'certification pending','reason':'No authorised original survey with independent check points is registered.',
            'independentChecks':None,'horizontalRmseMetres':None}
        print(json.dumps(report,ensure_ascii=False,allow_nan=False,indent=2))
    except (OSError,ValueError,OverflowError) as error:parser.exit(2,str(error)+'\n')
