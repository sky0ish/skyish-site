import zipfile, io, csv, collections, statistics, json, sys, time, os
z=zipfile.ZipFile(sys.argv[1])
def dr(n):
    f=z.open('202503_GTFS_DataSet/'+n); return csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig', errors='replace'))
routes={r['route_id']:r for r in dr('routes.txt') if r['route_type'] in ('1','2')}
trips={t['trip_id']:t['route_id'] for t in dr('trips.txt') if t['route_id'] in routes}
def sec(s):
    h,m,x=s.split(':'); return int(h)*3600+int(m)*60+int(x)
edges=collections.defaultdict(list); tripcount=collections.Counter(); used=set(); tripstops={}
cur=None; prev=None; seq=[]
with z.open('202503_GTFS_DataSet/stop_times.txt') as f:
    for line in io.TextIOWrapper(f, encoding='utf-8-sig', errors='replace'):
        tid=line[:line.find(',')]
        if tid not in trips: prev=None; continue
        p=line.rstrip('\n').split(',')
        if tid!=cur:
            cur=tid; prev=None; tripcount[trips[tid]]+=1
        try: a=sec(p[1]); d=sec(p[2])
        except Exception: prev=None; continue
        used.add(p[3])
        if prev and prev[0]==tid: edges[(prev[1],p[3],trips[tid])].append(a-prev[2])
        prev=(tid,p[3],d)
stops={s['stop_id']:[s['stop_name'],float(s['stop_lat']),float(s['stop_lon'])] for s in dr('stops.txt') if s['stop_id'] in used}
transfers=[r for r in dr('transfers.txt')]
json.dump({'routes':{k:[v['route_short_name'],v['route_long_name'],v['route_type']] for k,v in routes.items()},'stops':stops,'tripcount':tripcount,
           'edges':[[a,b,r,round(statistics.median(v)/60,2),len(v)] for (a,b,r),v in edges.items()],'transfers':transfers},
          open(sys.argv[2],'w'),ensure_ascii=False)
print(len(routes),len(trips),len(edges),len(stops))
