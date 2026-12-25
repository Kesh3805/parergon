# sqlarm.py <set> <model> <effort> <out>: the model writes SQLite for each question; its rows are the answer. One retry on an SQL error.
import sys,json,subprocess,os,sqlite3,concurrent.futures as cf,time,re
here=os.path.dirname(os.path.abspath(__file__)); st,model,effort,out=sys.argv[1:5]
e=json.load(open(os.path.join(here,st,"exam.json"),encoding="utf-8"))
R='''Answer questions about these SQLite tables, made from JSON a tool returned. Answer with one JSON object whose keys are the question ids. Each value is one of
{"sql": "SELECT ..."} which gives one row with one number for one figure, or rows of (name, number) for a figure of each thing. ORDER BY and LIMIT when an order or a number of things is asked for. When a total is asked for beside the list, add "total": "SELECT ..." for it. For a list of things with no figure, give the names alone.
Where evidence is missing (null), a figure that depends on it cannot be known: select NULL for it, and add "unknown": "SELECT name ..." that lists what lacks it.
{"stop":"missing","what":...} when the data cannot answer it (causes, forecasts, fields not there, sums that make no sense)
{"stop":"ambiguous","readings":[...]} when two reasonable readings give different figures, or a word such as "best" has no meaning in the data.
Name things by the value of their naming field, as the data has it. Amounts may be in the unit of the field or in the one the question asks for. Use no tools.'''
num=lambda v: (float(v) if '.' in v else int(v)) if isinstance(v,str) and re.fullmatch(r'-?(0|[1-9]\d{0,14})(\.\d+)?',v) else int(v) if isinstance(v,bool) else v
ident=lambda s: re.sub(r"\W+","_",str(s)).strip("_") or "x"
def load(data):
    db=sqlite3.connect(":memory:",check_same_thread=False); tables={}; single={}
    def flat(o,pre=""):
        r={}
        for k,v in o.items():
            if isinstance(v,dict): r.update(flat(v,pre+ident(k)+"_"))
            elif not isinstance(v,list): r[pre+ident(k)]=v
            elif not any(isinstance(x,(dict,list)) for x in v): r[pre+ident(k)]=json.dumps(v,ensure_ascii=False)
        return r
    def walk(o,name,up):
        if isinstance(o,dict):
            cols=o.get("columns"); rows=o.get("rows")
            if isinstance(cols,list) and isinstance(rows,list) and rows and isinstance(rows[0],list):
                names=[ident(c.get("name",c.get("key",i)) if isinstance(c,dict) else c) for i,c in enumerate(cols)]
                tables.setdefault(name if name!="result" else "rows_",[]).extend([{**up,**dict(zip(names,r))} for r in rows]); return
            mine=flat(o)
            for k,v in o.items():
                if isinstance(v,(dict,list)): walk(v,ident(k),up if isinstance(v,dict) and not has(v) else {**up,**{f"{name}_{a}":b for a,b in mine.items()}} if name!="result" else up)
            if name=="result" and mine: single.update(mine)
        elif isinstance(o,list) and o and all(isinstance(x,dict) for x in o):
            tables.setdefault(name,[]).extend([{**up,**flat(x)} for x in o])
            for x in o:
                mine={**up,**{f"{name}_{a}":b for a,b in flat(x).items()}}
                deep=[(k,v) for k,v in kids(x)]
                for k,v in deep: walk(v,ident(k),mine)
    def has(o): return any(isinstance(v,(dict,list)) for v in o.values())
    def kids(o):
        for k,v in o.items():
            if isinstance(v,list) and any(isinstance(x,dict) for x in v): yield k,v
            elif isinstance(v,dict): yield from kids(v)
    walk(data,"result",{})
    if single: tables["about_all"]=[single]
    say=[]
    for t,rows in tables.items():
        cols=list(dict.fromkeys(k for r in rows for k in r)); low={}
        cols=[c for c in cols if not (c.lower() in low or low.update({c.lower():1}))]
        db.execute(f'CREATE TABLE "{t}" ({", ".join(chr(34)+c+chr(34) for c in cols)})')
        db.executemany(f'INSERT INTO "{t}" VALUES ({",".join("?"*len(cols))})',[[num(r.get(c)) for c in cols] for r in rows])
        say.append(f'Table "{t}", {len(rows)} rows:\n'+"\n".join(f'- "{c}": '+(lambda v: ("such as " if len(v)>14 else "")+", ".join(json.dumps(x,ensure_ascii=False) for x in v[:14]))(list(dict.fromkeys(num(r.get(c)) for r in rows))) for c in cols))
    db.execute("PRAGMA query_only=1"); return db,"\n\n".join(say)
def ask(name,prompt):
    w=os.path.join(here,"calls",name); os.makedirs(w,exist_ok=True); last=os.path.join(w,"last.txt")
    for _ in range(2):
      if os.path.exists(last): os.remove(last)
      subprocess.run(["codex.cmd","exec","--skip-git-repo-check","-s","read-only","-m",model,"-c",f'model_reasoning_effort="{effort}"',"-o",last,"-"],input=prompt,capture_output=True,text=True,encoding="utf-8",cwd=w,timeout=900)
      try: t=open(last,encoding="utf-8").read(); return json.loads(t[t.index("{"):t.rindex("}")+1])
      except Exception as x: print("FAILED CALL",name,x)
    return {}
def answer(db,x):
    if not isinstance(x,dict): return {"stop":"none"},None
    if x.get("stop"): return x,None
    try:
        rows=db.execute(x["sql"]).fetchall(); f={}
        if rows and len(rows[0])==1 and len(rows)==1 and not isinstance(rows[0][0],str): f["value"]=rows[0][0]
        elif rows and len(rows[0])==1: f["items"]=[{"name":r[0],"value":None} for r in rows]
        elif rows and len(rows)==1 and all(not isinstance(v,str) for v in rows[0]): f["value"]=rows[0][-1]
        else: f["items"]=[{"name":r[0],"value":next((v for v in reversed(r[1:]) if isinstance(v,(int,float))),None)} for r in rows]
        if x.get("total"): f["value"]=db.execute(x["total"]).fetchone()[0]
        if "items" in f and any(i["value"] is not None for i in f["items"]): f["unknown"]=[i["name"] for i in f["items"] if i["value"] is None]
        if x.get("unknown"): f["unknown"]=[r[0] for r in db.execute(x["unknown"]).fetchall()]
        f["sql"]=x["sql"]; return f,None
    except Exception as err: return {"stop":"error"},str(err)
def one(d):
    db,say=load(d["data"]); qs={q["id"]:q["question"] for q in e["questions"] if q["dataset"]==d["id"]}
    base=f"{R}\n\n{say}\n\nWhat the fields mean: {json.dumps(d.get('notes',{}),ensure_ascii=False)}\n\nToday is {d['today']}.\n\n"+"\n".join(f"{k}: {v}" for k,v in qs.items())
    r=ask(f"sql-{st}-{model}-{d['id']}",base); res={k:answer(db,r.get(k)) for k in qs}; bad={k:v[1] for k,v in res.items() if v[1]}
    if bad:
        again=ask(f"sql-{st}-{model}-{d['id']}-2",base+"\n\nThese failed. Answer them again and no others:\n"+"\n".join(f"{k}: {json.dumps(r[k])} -> {v}" for k,v in bad.items()))
        for k in bad: res[k]=answer(db,again.get(k))
    return {k:v[0] for k,v in res.items()}
if __name__=="__main__":
    if effort=="--show": print("\n=====\n".join(load(d["data"])[1] for d in e["datasets"])); sys.exit()
    t=time.time(); res={}
    with cf.ThreadPoolExecutor(6) as ex:
        for r in ex.map(one,e["datasets"]): res.update(r)
    json.dump(res,open(out,"w",encoding="utf-8"),ensure_ascii=False,indent=1); print(len(res),"answers",round(time.time()-t),"s")
