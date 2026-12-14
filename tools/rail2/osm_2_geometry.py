import osmium, json, sys
PBF=sys.argv[1]
rels=json.load(open(os.path.join(os.environ.get("RAIL_RAW","tools/rail2/raw"),"relations.json")))
mw=set(); mn=set()
for r in rels:
    for m in r["members"]:
        if m["type"]=="w": mw.add(m["ref"])
        elif m["type"]=="n": mn.add(m["ref"])
RW={"rail","subway","light_rail","monorail","narrow_gauge","construction","abandoned","disused","proposed","preserved","funicular","tram"}
ways=[]; nodes=[]
fp=osmium.FileProcessor(PBF).with_locations().with_filter(osmium.filter.KeyFilter("railway","public_transport","train","subway"))
for o in fp:
    if o.is_node():
        t=dict(o.tags); rw=t.get("railway"); pt=t.get("public_transport")
        st = rw in ("station","halt","stop","tram_stop") or (pt in ("station","stop_position") and any(t.get(k)=="yes" for k in ("train","subway","light_rail","monorail","tram")))
        if o.id in mn or st:
            nodes.append({"id":o.id,"lat":round(o.location.lat,6),"lon":round(o.location.lon,6),"tags":t,"member":o.id in mn})
    elif o.is_way():
        t=dict(o.tags)
        if o.id in mw or t.get("railway") in RW:
            g=[[round(nd.lat,6),round(nd.lon,6)] for nd in o.nodes if nd.location.valid()]
            ways.append({"id":o.id,"tags":t,"geom":g,"member":o.id in mw})
json.dump({"ways":ways,"nodes":nodes},open(os.path.join(os.environ.get("RAIL_RAW","tools/rail2/raw"),"geom_b.json"),"w"),ensure_ascii=False)
print(len(ways), len(nodes), "missing member ways", len(mw-{w['id'] for w in ways}))
