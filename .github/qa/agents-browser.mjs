import { chromium, webkit } from "playwright";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import assert from "node:assert/strict";
const html=await readFile("agents/index.html","utf8");
const manifest=JSON.parse(await readFile("agents/manifest.webmanifest","utf8"));
const release=JSON.parse(await readFile("agents/version.json","utf8")).version;
assert.equal(release,"0.1.3");
const metrics=JSON.parse(await readFile("agents/metrics.json","utf8"));
assert.equal(manifest.scope,"./");assert.equal(manifest.start_url,"./");
assert.ok(html.includes('name="g-agents-version" content="'+release+'"'));
const next="0.1.4",nextHtml=html.replaceAll(release,next);
let data={version:release,html,invalid:false,githubError:false,metricInvalid:false,stale:false,runFailed:false};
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
    data={version:release,html,invalid:false,githubError:false,metricInvalid:false,stale:false,runFailed:false};
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const page=await context.newPage(),errors=[];
    page.on("pageerror",error=>errors.push(String(error)));
    await page.clock.install();
    await context.route("https://api.github.com/**",async route=>{
     const u=route.request().url();
     const payload=u.endsWith("/g-agents/pulls/1")?{head:{sha:data.stale?"e".repeat(40):metrics.candidateSha}}:/\/g-agents\/actions\/runs\/\d+$/.test(u)?{id:Number(u.split("/").at(-1)),head_sha:metrics.candidateSha,status:"completed",conclusion:data.runFailed?"failure":"success"}:u.includes("/actions/runs?")?{workflow_runs:[{id:123,name:"<img src=x onerror=alert(1)>",status:"completed",conclusion:"success",head_sha:"a".repeat(40),created_at:"2026-12-09T12:00:00Z"}]}:{visibility:"public",default_branch:"main"};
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
    assert.deepEqual(errors,[]);await context.close();console.log(name+" cycle "+cycle+" PASS: compact dashboard, measured progress, stale/invalid metrics, CI, rate limit, escaped data, invalid version, downgrade, inconsistent release, upgrade, loop guard");
   }
  }finally{await browser.close()}
 }
}finally{await new Promise(resolve=>server.close(resolve))}
