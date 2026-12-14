import osmium, json, sys
PBF=sys.argv[1]
ROUTES={"subway","light_rail","train","monorail","tram"}
class H(osmium.SimpleHandler):
    def __init__(s):
        super().__init__(); s.rels=[]
    def relation(s,r):
        t=dict(r.tags)
        if t.get("type")=="route" and t.get("route") in ROUTES or t.get("type")=="route_master" and t.get("route_master") in ROUTES:
            s.rels.append({"id":r.id,"tags":t,"members":[{"type":m.type,"ref":m.ref,"role":m.role} for m in r.members]})
h=H(); h.apply_file(PBF)
json.dump(h.rels,open(os.path.join(os.environ.get("RAIL_RAW","tools/rail2/raw"),"relations.json"),"w"),ensure_ascii=False)
print(len(h.rels))
