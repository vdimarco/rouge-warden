# Short summary of an.py output for the base frames: python3 -B sum.py <an.json>
import json, sys
d = json.load(open(sys.argv[1]))
for k, v in d.items():
    if not k.startswith('base'): continue
    hs = next((o for o in v['objects'] if o['id'] == 140), None)
    print(f"{k:18s} warm {v.get('groundWarm')} L {v.get('groundL')} aniso {v['groundAniso'][2]} fit {v['fitA01']} colors {v['colors']} hearth hot {hs and hs['hot']} top {v['objects'][0]['colors'][:3]}")
