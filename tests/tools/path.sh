python3 -c "
import json;d=json.load(open('/home/claude/src/split.json'))
print('/home/claude/src/PeterMR_openVirus/'+[o['p'] for o in sum(d.values(),[]) if o['k']=='$1'][0])"
