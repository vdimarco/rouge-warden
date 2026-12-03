import json, subprocess, sys, time, urllib.request
model, name, prompt = sys.argv[1], sys.argv[2], sys.argv[3]
size = sys.argv[4] if len(sys.argv) > 4 else "landscape_16_9"
def curl(args):
    return subprocess.run(["curl","-sS","-m","60"]+args,capture_output=True,text=True).stdout
body = json.dumps({"prompt":prompt,"image_size":size,"num_images":1,"safety_tolerance":"5"})
r = json.loads(curl(["-X","POST","https://queue.fal.run/"+model,"-H","Content-Type: application/json","-d",body]))
sid, rurl = r["status_url"], r["response_url"]
for _ in range(80):
    s = json.loads(curl([sid]))
    if s.get("status") == "COMPLETED": break
    time.sleep(3)
out = json.loads(curl([rurl]))
url = out["images"][0]["url"]
subprocess.run(["curl","-sS","-m","60","-o",name+".jpg",url])
print(name, r["request_id"], model, "ok")
