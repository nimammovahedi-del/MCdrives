import json, math, heapq, sys
import networkx as nx
from collections import defaultdict
g=json.load(open('irv/roads.json')); N=g['nodes']; E=g['edges']; names=g['names']
P=json.load(open('irv/places.json'))
MPH=[65,55,45,40,35,30,25,15]
ARENAS=[('balboa',21360,38266),('woodbridge',29700,30490),('costamesa',21389,28926),('laguna',31400,45300),('spectrum',35217,33666),('turtlerock',29226,35389)]
R=2300; HALF=2560
def build(name,cx,cz,carf=1.0,unitf=1.4,nst=4):
    ids={}; nodes=[]
    def nid(i):
        if i not in ids: ids[i]=len(nodes); nodes.append(N[i])
        return ids[i]
    edges=[]
    for e in E:
        a,b=e[0],e[1]
        if all(abs(N[k][0]-cx)<HALF and abs(N[k][1]-cz)<HALF for k in (a,b)):
            edges.append([nid(a),nid(b),e[3],e[2],e[4],e[6]])
    adj=defaultdict(list)
    for a,b,c,*_ in edges:
        d=math.hypot(nodes[a][0]-nodes[b][0],nodes[a][1]-nodes[b][1]); t=d/(MPH[c]*0.447)
        adj[a].append((b,t)); adj[b].append((a,t))
    # largest component
    seen=set(); best=[]
    for s in list(adj):
        if s in seen: continue
        st=[s]; comp=[s]; seen.add(s)
        while st:
            u=st.pop()
            for v,_ in adj[u]:
                if v not in seen: seen.add(v); st.append(v); comp.append(v)
        if len(comp)>len(best): best=comp
    comp=set(best)
    dist=lambda n,x,z: math.hypot(nodes[n][0]-x,nodes[n][1]-z)
    deg=lambda n: len(adj[n])
    # start: junction on a residential/tertiary road nearest the centre
    start=min((n for n in comp if deg(n)>=3), key=lambda n: dist(n,cx,cz))
    exits=[n for n in comp if dist(n,cx,cz)>R]
    def dij(srcs,f=1.0,block=()):
        D={s:0 for s in srcs}; h=[(0,s) for s in srcs]
        while h:
            d,u=heapq.heappop(h)
            if d>D[u]: continue
            for v,t in adj[u]:
                if v in block: continue
                nd=d+t/f
                if nd<D.get(v,9e9): D[v]=nd; heapq.heappush(h,(nd,v))
        return D
    Dc=dij([start],carf)
    # stations: police / fire / civic places inside radius 1800, spread out
    cand=[r for r in P if abs(r[2]-cx)<1900 and abs(r[3]-cz)<1900 and r[1]=='civic']
    pref=[r for r in cand if any(w in r[0] for w in ('Police','Fire','Sheriff'))]
    pool=pref+[r for r in cand if r not in pref]
    st=[]
    for r in pool:
        n=min(comp,key=lambda n: dist(n,r[2],r[3]))
        if dist(n,r[2],r[3])>150: continue
        if all(dist(n,nodes[s[1]][0],nodes[s[1]][1])>900 for s in st) and dist(n,cx,cz)>500: st.append((r[0],n))
        if len(st)==nst: break
    Du=dij([s[1] for s in st],unitf)
    texit=min(Dc[n] for n in exits if n in Dc)
    # defendable node cut
    G=nx.DiGraph(); INF=10**6
    for n in comp:
        ok=Du.get(n,9e9)+3<=Dc.get(n,9e9) and n!=start
        G.add_edge((n,'i'),(n,'o'),capacity=1 if ok else INF)
        for v,_ in adj[n]: G.add_edge((n,'o'),(v,'i'),capacity=INF)
    for n in exits: G.add_edge((n,'o'),'T',capacity=INF)
    par=nx.maximum_flow_value(G,(start,'o'),'T')
    fuel=[]
    for r in P:
        if r[1]=='fuel' and abs(r[2]-cx)<HALF and abs(r[3]-cz)<HALF:
            n=min(comp,key=lambda n: dist(n,r[2],r[3]))
            if dist(n,r[2],r[3])<120: fuel.append(n)
    print(name,'nodes',len(nodes),'edges',len(edges),'start deg',deg(start),'exit time %.0f'%texit,'stations',[s[0] for s in st],'par',par if par<INF else 'IMPOSSIBLE','cams',len(set(fuel)),'carf',carf,'unitf',unitf)
    used=sorted({e[3] for e in edges}); nm={u:i for i,u in enumerate(used)}
    return {'name':name,'cx':cx,'cz':cz,'x0':cx-HALF,'z0':cz-HALF,'R':R,'nodes':[[round(x-cx+HALF),round(z-cz+HALF)] for x,z in nodes],
            'edges':[[a,b,c,nm[k],ow,dk] for a,b,c,k,ow,dk in edges],'names':[names[u] for u in used],'start':start,'stations':[[s[0],s[1]] for s in st],'cams':sorted(set(fuel)),'par':par if par<INF else None}
if __name__=='__main__':
    out={}
    for a in ARENAS:
        for cf,uf in ((1.0,1.4),(0.8,1.6),(0.7,1.8)):
            d=build(*a,carf=cf,unitf=uf)
        out[a[0]]=d
def export():
    out=[]
    for (a,units,label) in zip(ARENAS,(6,9,13,8,8,8),('Newport Harbor','Woodbridge, Irvine','Costa Mesa','Laguna Beach','Irvine Spectrum','Turtle Rock, Irvine')):
        d=build(*a,carf=0.8,unitf=1.6); d['units']=units; d['label']=label; out.append(d)
    json.dump(out,open('arenas.json','w'),separators=(',',':'))
