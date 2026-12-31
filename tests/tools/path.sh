python3 - "$1" <<'PY'
import os,json,sys
from pathlib import Path
base=Path(os.getenv('CORPUS','../corpus'))
print(base / next(o['p'] for batch in json.loads((base/'split.json').read_bytes()).values() for o in batch if o['k']==sys.argv[1]))
PY
