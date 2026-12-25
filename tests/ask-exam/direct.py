# direct.py <set> <model> <effort> <out>: the model answers with figures itself, seeing the whole result
import sys,json,subprocess,os,concurrent.futures as cf,time
here=os.path.dirname(os.path.abspath(__file__)); st,model,effort,out=sys.argv[1:5]
e=json.load(open(os.path.join(here,st,"exam.json"),encoding="utf-8"))
R='''Answer questions about this JSON a tool returned. Answer with one JSON object whose keys are the question ids. Each value is one of
{"value": number} | {"items":[{"name":..., "value": number}]} (both together when both are asked for; items in order when an order is asked for; a figure that cannot be known because evidence is missing is null, and "unknown": [names] lists them)
{"stop":"missing","what":...} when the data cannot answer it (causes, forecasts, fields not there, sums that make no sense)
{"stop":"ambiguous","readings":[...]} when two reasonable readings give different figures, or a word such as "best" has no meaning in the data.
Name things by the value of their naming field, as the data has it. Use no tools: work it out yourself.'''
def one(d):
    w=os.path.join(here,"calls",f"direct-{st}-{model}-{d['id']}"); os.makedirs(w,exist_ok=True); last=os.path.join(w,"last.txt")
    qs="\n".join(f"{q['id']}: {q['question']}" for q in e["questions"] if q["dataset"]==d["id"])
    p=f"{R}\n\nToday is {d['today']}.\n\n{json.dumps(d['data'],ensure_ascii=False)}\n\nWhat the fields mean: {json.dumps(d.get("notes",{}),ensure_ascii=False)}\n\n{qs}"
    for _ in range(2):
      if os.path.exists(last): os.remove(last)
      subprocess.run(["codex.cmd","exec","--skip-git-repo-check","-s","read-only","-m",model,"-c",f'model_reasoning_effort="{effort}"',"-o",last,"-"],input=p,capture_output=True,text=True,encoding="utf-8",cwd=w,timeout=900)
      try: t=open(last,encoding="utf-8").read(); return json.loads(t[t.index("{"):t.rindex("}")+1])
      except Exception as x: print("FAILED CALL",d["id"],x)
    return {}
t=time.time(); res={}
with cf.ThreadPoolExecutor(6) as ex:
    for r in ex.map(one,e["datasets"]): res.update(r)
json.dump(res,open(out,"w",encoding="utf-8"),ensure_ascii=False,indent=1); print(len(res),"answers",round(time.time()-t),"s")
