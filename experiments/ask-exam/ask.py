# ask.py <set> <model> <effort> <out>: a model writes the asks, one call for each dataset
import sys,json,subprocess,os,concurrent.futures as cf,time
here=os.path.dirname(os.path.abspath(__file__)); st,model,effort,out=sys.argv[1:5]
prompts=json.loads(subprocess.run(["node",os.path.join(here,"prompts.mjs"),st],capture_output=True,text=True,encoding="utf-8",check=True).stdout)
def call(p,name,prompt):
    w=os.path.join(here,"calls",f"{st}-{model}-{p['id']}-{name}"); os.makedirs(w,exist_ok=True); last=os.path.join(w,"last.txt")
    for _ in range(2):
      if os.path.exists(last): os.remove(last)
      subprocess.run(["codex.cmd","exec","--skip-git-repo-check","-s","read-only","-m",model,"-c",f'model_reasoning_effort="{effort}"',"-o",last,"-"],input=prompt,capture_output=True,text=True,encoding="utf-8",cwd=w,timeout=900)
      try: t=open(last,encoding="utf-8").read(); return json.loads(t[t.index("{"):t.rindex("}")+1])
      except Exception as e: print("FAILED CALL",p["id"],name,e)
    return {}
def one(p):
    r=call(p,"first",p["prompt"])
    bad=json.loads(subprocess.run(["node",os.path.join(here,"prompts.mjs"),st,"--check",p["id"]],input=json.dumps(r),capture_output=True,text=True,encoding="utf-8",check=True).stdout)
    if bad:
        said="\n".join(f"{k}: {json.dumps(r.get(k),ensure_ascii=False)}\n   {v}" for k,v in bad.items())
        r.update({k:v for k,v in call(p,"again",p["prompt"]+"\n\nYou answered these before, and something was wrong with each. Answer these again and no others. When what is said to be wrong was meant, give the same again.\n"+said).items() if k in bad})
    return r
t=time.time(); res={}
with cf.ThreadPoolExecutor(6) as ex:
    for r in ex.map(one,prompts): res.update(r)
json.dump(res,open(out,"w",encoding="utf-8"),ensure_ascii=False,indent=1); print(len(res),"asks",round(time.time()-t),"s")
