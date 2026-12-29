import assert from "node:assert/strict";
import axe from "axe-core";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const accounts = readFileSync("TEST_ACCOUNTS.local.md", "utf8");
const brokerRow = accounts.split("\n").find((line) => line.includes("broker.alpha@mapviu.test"));
const adminPassword = accounts.match(/- Password: `([^`]+)`/);
if (!brokerRow || !adminPassword) throw new Error("Seed local test accounts first.");
const brokerPassword = brokerRow.split("|")[3].trim().replaceAll("`", "");
const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
const origin = "http://localhost:3000";
const phase = process.argv[2] === "before" ? "before" : "after";
const widths = [390,1280,320,375,430,768,1024,1440,1920];
const errors = new Set();
const failures = [];
let checked = 0;
try {
  const context = await browser.newContext({viewport:{width:390,height:844}});
  const lang = value => context.addCookies([{ name:"mapviu_locale", value, url:origin }]);
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.sample = { lcpMs: null, shiftSum: 0 };
    new PerformanceObserver(list => {
      window.sample.lcpMs = Math.round(list.getEntries().at(-1).startTime);
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.sample.shiftSum += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  page.on("response",response=>{
    if(response.status()>=400) errors.add(name+" "+response.status()+" "+new URL(response.url()).pathname.split("/").slice(0,3).join("/"));
  });
  page.setDefaultTimeout(12000);
  let name;
  page.on("pageerror", e => errors.add(name + " " + e.name));
  page.on("console", m => { if (m.type()==="error") errors.add(name+" "+m.text().slice(0,55).split("http")[0]); });
  async function login(admin) {
    await context.clearCookies();
    await lang("en");
    await page.goto(origin+"/sign-in");
    await page.getByLabel("Email").fill(admin ? "admin@mapviu.test" : "broker.alpha@mapviu.test");
    await page.getByLabel("Password").fill(admin ? adminPassword[1] : brokerPassword);
    await page.getByRole("button",{name:"Sign in"}).last().click();
    await page.waitForURL(origin+(admin ? "/admin" : "/broker"));
  }
  async function inspect(label,path) {
    if (!path) return console.log("No fixture:",label);
    for(const locale of ["en","ar"]) {
      name=label+"-"+locale;
      await lang(locale);
      await page.setViewportSize(locale==="en"?{width:1280,height:900}:{width:390,height:844});
      const response=await page.goto(origin+path);
      if(response.status()!==200 || new URL(page.url()).pathname!==path.split("?")[0]) console.log(name,response.status(),"redirect or non-200");
      if(label==="map") await page.getByRole("searchbox").first().waitFor();
      await page.evaluate(()=>document.fonts.ready);
      if(label==="landing"){
        await page.locator(".landing-hero-media img").evaluate(img=>img.decode());
        await page.waitForTimeout(500);
        console.log(name,await page.evaluate(()=>window.sample));
      }
      await page.addScriptTag({content:axe.source});
      const violations=await page.evaluate(async ()=>(await window.axe.run(document,{
        runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]},
      })).violations.map(v=>[v.id,v.nodes.length,v.nodes[0].target.join(" ")]));
      if(violations.length) console.log(name,JSON.stringify(violations));
      for(const width of widths) {
        await page.setViewportSize({width,height:width<768?844:900});
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
        const extra=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
        if(extra>1) failures.push([name,width,extra]);
        if(await page.evaluate(()=>[...document.images].some(img=>img.offsetWidth && img.complete && !img.naturalWidth))) errors.add(name+" broken image");
        checked++;
        if((locale==="en" && [390,1280].includes(width)) || (locale==="ar" && width===320)){
          if(label==="landing" || label==="welcome") await page.locator(".landing-hero-media img").evaluate(img=>img.decode());
          await page.screenshot({path:"data/ui-audit/"+phase+"/"+name+"-"+width+".png",animations:"disabled"});
        }
      }
    }
    console.log(label,checked);
  }
  for(const [label,path] of Object.entries({landing:"/",signin:"/sign-in",register:"/sign-in?mode=register",reset:"/reset-password",welcome:"/welcome",missing:"/missing-route",link:"/s/invalid",collectionLink:"/c/invalid"})) await inspect(label,path);
  await login(false);
  const items=(await (await page.request.get(origin+"/api/broker/listings")).json()).items;
  const item=items.find(i=>i.publicationState==="published" && i.coverImageId);
  assert(item);
  const editor="/broker/listings/"+item.id;
  const draft={title:"",orderId:null,items:[{listingId:item.id,overrides:{}}],visibility:{showContact:true,showPrice:true,showLocation:true}};
  for(const [label,path] of Object.entries({broker:"/broker",listings:"/broker/listings",editor,newListing:"/broker/listings/new",client:editor+"/preview?showContact=1&showPrice=1&showLocation=1",collections:"/broker/listings/collections",selection:"/broker/listings/collections/preview?data="+encodeURIComponent(JSON.stringify(draft)),profile:"/broker/profile",newOrder:"/broker/orders/new",map:"/",orders:"/broker/orders"})) await inspect(label,path);
  const first = async selector=>page.locator(selector).first().getAttribute("href",{timeout:1500}).catch(()=>null);
  await inspect("order",await first('main a[href^="/broker/orders/"]:not([href*="new"])'));
  await login(true);
  await inspect("admin","/admin");
  await inspect("reports","/admin/reports");
  await inspect("brokers","/admin/brokers");
  const org=await first('main li:has-text("Alpha Realty") a[href^="/admin/brokers/"]') || await first('main a[href^="/admin/brokers/"]');
  await inspect("organization",org);
  await inspect("inspection",await first('main a[href*="/listings/"]'));
  console.log({checked,failures,errors:[...errors]});
  process.exitCode = failures.length ? 1 : 0;
} finally {
  await browser.close();
}
