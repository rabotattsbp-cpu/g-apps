import { chromium, webkit } from "playwright";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import assert from "node:assert/strict";
const html=await readFile("agents/index.html","utf8");
const manifest=JSON.parse(await readFile("agents/manifest.webmanifest","utf8"));
const release=JSON.parse(await readFile("agents/version.json","utf8")).version;
assert.equal(release,"0.1.4");
const metrics=JSON.parse(await readFile("agents/metrics.json","utf8"));
assert.equal(manifest.scope,"./");assert.equal(manifest.start_url,"./");
assert.ok(html.includes('name="g-agents-version" content="'+release+'"'));
const next="0.1.5",nextHtml=html.replaceAll(release,next);
let data={version:release,html,invalid:false,githubError:false,metricInvalid:false,stale:false,runFailed:false,live:false,duplicate:false,badAnnotation:false,partialJobs:false,changedHead:false};
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,"http://127.0.0.1");
 if(u.pathname.endsWith("/metrics.json")){res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end(data.metricInvalid?JSON.stringify({...metrics,roles:{...metrics.roles,director:{solved:999,total:12}}}):JSON.stringify(metrics));return}
 if(u.pathname.endsWith("/version.json")){res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end(data.invalid?"broken":JSON.stringify({version:data.version}));return}
 if(u.pathname.endsWith("/manifest.webmanifest")){res.writeHead(200,{"Content-Type":"application/manifest+json"});res.end(JSON.stringify(manifest));return}
 if(u.pathname.endsWith("/icon.svg")){res.writeHead(200,{"Content-Type":"image/svg+xml"});res.end(await readFile("agents/icon.svg"));return}
 if(["/g-apps/agents/","/g-apps/agents/index.html"].includes(u.pathname)){res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"});res.end(data.html);return}
 res.writeHead(404);res.end();
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const root="http://127.0.0.1:"+server.address().port+"/g-apps/agents/";
try{
 for(const [name,engine] of [["Chromium",chromium],["WebKit",webkit]]){
  const browser=await engine.launch();
  try{
   for(let cycle=1;cycle<=3;cycle++){
    data={version:release,html,invalid:false,githubError:false,metricInvalid:false,stale:false,runFailed:false,live:false,duplicate:false,badAnnotation:false,partialJobs:false,changedHead:false};
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const page=await context.newPage(),errors=[];
    page.on("pageerror",error=>errors.push(String(error)));
    await page.clock.install();
    await context.route("https://api.github.com/**",async route=>{
     const u=route.request().url();
     const liveSha="f".repeat(40),full="rabotattsbp-cpu/g-agents",branch="feature/orchestrator-0.1";
     const sha=data.stale?"e".repeat(40):data.live?liveSha:metrics.candidateSha;
     const parsed=new URL(u),path=parsed.pathname;
     let payload;
     if(path.endsWith("/g-agents/pulls/1")){
      data.prReads=(data.prReads||0)+1;
      payload={number:1,state:"open",head:{sha:data.changedHead&&data.prReads%2===0?"d".repeat(40):sha,ref:branch,repo:{full_name:full}},base:{ref:"main",repo:{full_name:full}}};
     }else if(path.includes("/actions/workflows/")){
      const file=path.includes("experience-benchmark.yml")?"experience-benchmark.yml":"verify.yml";
      payload={workflow_runs:data.live?[{id:file==="experience-benchmark.yml"?999:998,run_attempt:1,head_sha:liveSha,head_branch:branch,event:"pull_request",path:".github/workflows/"+file,repository:{full_name:full},head_repository:{full_name:full},status:"completed",conclusion:data.runFailed?"failure":"success",pull_requests:[{number:1,head:{sha:liveSha},base:{ref:"main"}}],updated_at:"2026-12-10T12:00:00Z"}]:[]};
     }else if(path.includes("/actions/runs/999/attempts/1/jobs")){
      payload={total_count:data.partialJobs?3:4,jobs:Array.from({length:data.partialJobs?3:4},(_,i)=>({id:9000+i,name:"local-model ("+(i+1)+")",run_id:999,run_attempt:1,status:"completed",conclusion:"success",check_run_url:"https://api.github.com/repos/"+full+"/check-runs/"+(7001+i)}))};
     }else if(path.includes("/check-runs/")){
      const pass=Number(path.split("/").at(-2))-7000;
      const annotation={title:"G_METRICS_V1",path:"scripts/experience-benchmark.mjs",message:JSON.stringify({schema:1,sha:data.badAnnotation?"d".repeat(40):liveSha,pass,model:"qwen2.5-coder:1.5b",director:2,developer:4,inspector:3})};
      payload=data.duplicate?[annotation,annotation]:[annotation];
     }else if(/\/g-agents\/actions\/runs\/\d+$/.test(path)){
      payload={id:Number(path.split("/").at(-1)),head_sha:metrics.candidateSha,status:"completed",conclusion:data.runFailed?"failure":"success"};
     }else if(u.includes("/actions/runs?")){
      payload={workflow_runs:[{id:123,name:"<img src=x onerror=alert(1)>",status:"completed",conclusion:"success",head_sha:"a".repeat(40),created_at:"2026-12-09T12:00:00Z"}]};
     }else payload={visibility:"public",default_branch:"main"};
     await route.fulfill({status:data.githubError?403:200,json:data.githubError?{message:"rate limit"}:payload,headers:{"Access-Control-Allow-Origin":"*"}});
    });
    const text=async(selector,value)=>page.waitForFunction(([s,v])=>document.querySelector(s)?.textContent.includes(v),[selector,value],{timeout:15000});
    const check=async(value)=>{await page.locator("#check-update").click();await text("#update-status",value)};
    await page.goto(root);await text("#summary","5/5");await text("#update-status","обновлений нет");
    assert.equal(await page.locator("#repos .repo").count(),5);
    await text("#metric-status","актуален");assert.equal(await page.locator(".role progress").count(),5);
    assert.deepEqual(await page.locator(".role progress").evaluateAll(nodes=>nodes.map(n=>n.value)),[100,75,100,43,50]);
    assert.deepEqual(await page.locator(".metric-value").allTextContents(),["100%","75%","100%","43%","50%"]);
    assert.equal(await page.locator("button").count(),1);assert.equal(await page.locator(".tag").textContent(),"Версия "+release);assert.equal(await page.locator("#ci-details").getAttribute("open"),null);
    assert.ok(await page.locator("#agent-list").evaluate(n=>n.getBoundingClientRect().bottom<=innerHeight),"all five compact cards fit mobile viewport");
    assert.ok(await page.locator("#check-update").evaluate(n=>n.getBoundingClientRect().height>=44));
    if(cycle===1){await page.setViewportSize({width:320,height:680});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.setViewportSize({width:390,height:844});}
    data.stale=true;await page.locator("#check-update").click();await text("#metric-status","Исторический срез");data.stale=false;
    data.runFailed=true;await page.locator("#check-update").click();await text("#metric-status","Исторический срез");data.runFailed=false;
    data.metricInvalid=true;await page.locator("#check-update").click();await text("#metric-status","актуальность не проверена");assert.equal(await page.locator("[data-agent=director] progress").evaluate(n=>n.value),100);data.metricInvalid=false;
    await page.locator("#check-update").click();await text("#metric-status","актуален");
    const palette=await page.locator(".role[data-agent]").evaluateAll(nodes=>Object.fromEntries(nodes.map(n=>[n.dataset.agent,getComputedStyle(n).getPropertyValue("--agent-color").trim().toUpperCase()])));
    assert.deepEqual(palette,{director:"#A78BFA",developer:"#60A5FA",inspector:"#34D399",orchestrator:"#FBBF24",journal:"#2DD4BF"});
    assert.equal(await page.locator(".role .symbol svg").count(),5);assert.equal(await page.locator("#log img").count(),0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    data.githubError=true;await page.locator("#check-update").click();await text("#summary","0/5");await text("#repos","Лимит API");await text("#metric-status","актуальность не проверена");data.githubError=false;
    data.invalid=true;await check("недоступна");data.invalid=false;
    data.version="0.1.0";await check("обновлений нет");
    data.version=next;await check("недоступна");assert.equal(page.url(),root);
    data.html=nextHtml;await page.clock.fastForward(61000);await page.waitForURL("**/index.html?release="+next);await text(".tag",next);await text("#update-status","обновлений нет");
    data.html=html;await page.goto(root+"index.html?release="+next);await text("#update-status","недоступна");data.html=nextHtml;await check("Новая сборка ещё распространяется");assert.equal(await page.locator(".tag").textContent(),"Версия "+release);
    // New measurements are obtained without a new panel release; old module criteria remain dated.
    data.live=true;data.prReads=0;await page.locator("#check-update").click();await text("#metric-status","· авто");
    assert.deepEqual(await page.locator(".metric-value").allTextContents(),["67%","100%","100%","43%","50%"]);
    await text("#metric-source","ffffffff");await text("#metric-source","Системные критерии");
    for(const key of ["duplicate","badAnnotation","partialJobs","changedHead"]){
     data[key]=true;data.prReads=0;await page.locator("#check-update").click();await text("#metric-status","актуальность не проверена");
     assert.deepEqual(await page.locator(".metric-value").allTextContents(),["67%","100%","100%","43%","50%"]);data[key]=false;
    }
    data.live=false;await page.locator("#check-update").click();await text("#metric-status","Исторический срез");
    data.live=true;await page.clock.fastForward(901000);await text("#metric-status","· авто");
    assert.deepEqual(await page.locator(".metric-value").allTextContents(),["67%","100%","100%","43%","50%"]);
    assert.deepEqual(errors,[]);await context.close();console.log(name+" cycle "+cycle+" PASS: compact dashboard, measured progress, stale/invalid metrics, CI, rate limit, escaped data, invalid version, downgrade, inconsistent release, upgrade, loop guard, automatic verified evidence, invalid evidence and periodic refresh");
   }
  }finally{await browser.close()}
 }
}finally{await new Promise(resolve=>server.close(resolve))}
