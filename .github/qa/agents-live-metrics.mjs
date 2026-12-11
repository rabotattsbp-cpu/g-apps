import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import assert from "node:assert/strict";
const apiBase="https://api.github.com/repos/rabotattsbp-cpu/g-agents/";
const get=async path=>{const r=await fetch(apiBase+path,{headers:{Accept:"application/vnd.github+json"},redirect:"error",signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error("public GitHub API HTTP "+r.status);return r.json()};
const pr=await get("pulls/1"),sha=pr.head?.sha;
assert.match(sha,/^[a-f0-9]{40}$/);assert.equal(pr.head.ref,"feature/orchestrator-0.1");
const files=["experience-benchmark.yml","verify.yml"];
let ready=false;
for(let n=0;n<6;n++){
 const runs=await Promise.all(files.map(file=>get("actions/workflows/"+file+"/runs?head_sha="+sha+"&event=pull_request&per_page=5")));
 const newest=runs.map(x=>x.workflow_runs?.[0]);
 if(newest.every(x=>x?.head_sha===sha&&x.status==="completed"&&x.conclusion==="success")){ready=true;break}
 if(newest.some(x=>x?.status==="completed"&&x.conclusion!=="success"))throw Error("kernel source CI failed");
 if(n<5)await new Promise(r=>setTimeout(r,30000));
}
assert.ok(ready,"Current kernel evidence not completed within bounded verification");
assert.equal((await get("pulls/1")).head.sha,sha,"candidate changed during verification");
const allowed=new Map([["/","agents/index.html"],["/index.html","agents/index.html"],["/version.json","agents/version.json"],["/metrics.json","agents/metrics.json"],["/manifest.webmanifest","agents/manifest.webmanifest"],["/icon.svg","agents/icon.svg"]]);
const server=createServer(async(req,res)=>{const path=new URL(req.url,"http://127.0.0.1").pathname,file=allowed.get(path);if(!file){res.writeHead(404);res.end();return}const type=file.endsWith(".html")?"text/html":file.endsWith(".svg")?"image/svg+xml":"application/json";res.writeHead(200,{"Content-Type":type,"Cache-Control":"no-store"});res.end(await readFile(file))});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
let browser;
try{
 browser=await chromium.launch();
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const errors=[];page.on("pageerror",e=>errors.push(String(e)));
 await page.goto("http://127.0.0.1:"+server.address().port+"/");
 // No route mocks, no API key: actual public GitHub responses and browser CORS.
 await page.waitForFunction(()=>document.querySelector("#metric-status")?.textContent.includes("· авто"),{},{timeout:45000}).catch(async e=>{throw Error("Live metric delivery not verified: "+await page.locator("#metric-status").textContent())});
 await page.waitForFunction(s=>document.querySelector("#metric-source")?.textContent.includes(s),sha.slice(0,8));
 assert.equal((await get("pulls/1")).head.sha,sha);
 assert.deepEqual(errors,[]);
 console.log("LIVE_PUBLIC_METRICS PASS "+sha+" "+JSON.stringify(await page.locator(".metric-value").allTextContents()));
}finally{await browser?.close();await new Promise(r=>server.close(r))}
