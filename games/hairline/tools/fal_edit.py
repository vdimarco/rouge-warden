import json, subprocess, sys, time, base64
model, name, src, prompt = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
def curl(args):
    return subprocess.run(["curl","-sS","-m","90"]+args,capture_output=True,text=True).stdout
b64 = base64.b64encode(open(src,"rb").read()).decode()
body = json.dumps({"prompt":prompt,"image_url":"data:image/jpeg;base64,"+b64,"safety_tolerance":"5","aspect_ratio":"16:9"})
open(name+".req.json","w").write(body)
r = json.loads(curl(["-X","POST","https://queue.fal.run/"+model,"-H","Content-Type: application/json","-d","@"+name+".req.json"]))
if "status_url" not in r: print(name, "submit fail", str(r)[:300]); sys.exit(1)
for _ in range(90):
    s = json.loads(curl([r["status_url"]]))
    if s.get("status") == "COMPLETED": break
    time.sleep(3)
out = json.loads(curl([r["response_url"]]))
subprocess.run(["curl","-sS","-m","60","-o",name+".jpg",out["images"][0]["url"]])
print(name, r["request_id"], model, "ok")
