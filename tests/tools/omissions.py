from pathlib import Path
import re, json, xml.etree.ElementTree as ET
import os
base=Path(os.getenv('CORPUS','../corpus'))
matches={'m-funding':r'\bfund(?:ing|ed|er|s)\b|financial|supported by|grant|sponsor|no support|financ|award|scholarship','m-conflicts':r'competing|conflict|disclos|declaration of|interests|nothing to declare','m-ethics':r'ethics|approv|oversight|consent|committee|animal care|welfare|permit','m-size':r'power|sample size|planned to|calculated|determined|feasibility|pilot','m-registration':r'NCT\d|register|registration|clinicaltrials|ISRCTN|IRCT|UMIN|ChiCTR|ACTRN|registry|NL\d{4}','m-data':r'data availab|data sharing|data access|ava[i]lable on|available upon|data are|data can|repository|online supplement|supplementary (materials|data)|data statement|data set|datasets|request|data availability|accession (code|number)'}
for name in ['dev','held','june','regression','known']:
 for r in map(json.loads,(base/(name+'.jsonl')).read_text().splitlines()):
  for f in r['flags']:
   if f[0] not in matches:continue
   k=r['id'];root=ET.parse(base/(k+'.xml'))
   for node in root.findall('.//ref-list'): node.clear()
   text=' '.join(' '.join(root.getroot().itertext()).split())
   found=list(re.finditer(matches[f[0]],text,re.I))
   if found:
    print(f[0],k,len(found))
