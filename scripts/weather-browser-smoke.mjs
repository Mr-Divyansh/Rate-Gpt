import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseUrl=(process.env.RATE_GPT_BASE_URL||"http://127.0.0.1:4173").replace(/\/+$/,"");
const viewports=[{name:"mobile",width:390,height:844},{name:"tablet",width:768,height:1024},{name:"desktop",width:1440,height:900}];
const browser=await chromium.launch({headless:true});
let passed=0;
const pass=(name)=>{passed++;console.log("PASS "+name);};

try{
 for(const viewport of viewports){
  const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height}});
  await context.addInitScript(()=>{
   window.__weatherGeoOptions = null;
   Object.defineProperty(navigator,"geolocation",{configurable:true,value:{
    getCurrentPosition(success,error,options){
     window.__weatherGeoOptions = options;
     queueMicrotask(()=>success({coords:{latitude:31.708,longitude:76.932,accuracy:42},timestamp:Date.now()}));
    }
   }});
  });
  const page=await context.newPage();
  const errors=[],searchQueries=[],weatherQueries=[],forecastDayParams=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("https://geocoding-api.open-meteo.com/v1/search**",async route=>{
   const q=new URL(route.request().url()).searchParams.get("name")||"";
   searchQueries.push(q);
   await new Promise(resolve=>setTimeout(resolve,100));
   const results=q.toLowerCase().includes("no-such")?[]:[
    {id:1,name:"Mandi",admin1:"Himachal Pradesh",country:"India",latitude:31.708,longitude:76.932},
    {id:2,name:"Mandi Dabwali",admin1:"Haryana",country:"India",latitude:29.98,longitude:74.7}
   ];
   await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({results})});
  });
  await page.route("https://api.open-meteo.com/v1/forecast**",async route=>{
   const requestUrl=new URL(route.request().url());
   const q=`${requestUrl.searchParams.get("latitude")},${requestUrl.searchParams.get("longitude")}`;
   weatherQueries.push(q);
   forecastDayParams.push(requestUrl.searchParams.get("forecast_days"));
   await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({
    current:{time:"2026-11-21T17:00",temperature_2m:21,apparent_temperature:22,relative_humidity_2m:45,wind_speed_10m:6,surface_pressure:1012,uv_index:3,weather_code:2},
    daily:{
     time:["2026-11-23","2026-11-24","2026-11-25"],
     temperature_2m_max:[23,22,20],
     temperature_2m_min:[12,11,10],
     weather_code:[2,0,61],
     precipitation_probability_max:[10,0,65]
    }
   })});
  });
  const response=await page.goto(baseUrl+"/weather.html",{waitUntil:"domcontentloaded"});
  assert.equal(response?.status(),200,viewport.name+": weather page returns HTTP 200");
  assert.equal(weatherQueries.length,0,viewport.name+": no automatic weather request");
  assert.equal(searchQueries.length,0,viewport.name+": no automatic location search");
  pass(viewport.name+": no silent location request on page load");

  await page.locator("#locationInput").fill("Mandi");
  await page.waitForTimeout(290);
  await page.getByRole("button",{name:"Search weather"}).click();
  await page.waitForFunction(()=>document.querySelectorAll("#weatherSuggestions [role=option]").length===2);
  await page.waitForTimeout(300);
  assert.equal(searchQueries.filter(query=>query==="Mandi").length,1,
    viewport.name+": debounced suggestions and form submit share one location request");
  pass(viewport.name+": form submit reuses the active location search instead of duplicating it");
  await page.locator("#weatherSuggestions [role=option]").first().click();
  await page.waitForFunction(()=>document.querySelector("#weatherResult")?.hidden===false);
  assert.equal(weatherQueries.at(-1),"31.708,76.932");
  assert.equal(forecastDayParams.at(-1),"3");
  assert.equal(await page.locator("#weatherForecast .weather-forecast-day").count(),3);
  assert.match(await page.locator("#weatherForecast").innerText(),/65%/);
  assert.match(await page.locator("#weatherCity").innerText(),/Mandi, Himachal Pradesh, India/);
  pass(viewport.name+": search suggestions load exact selected coordinates");

  await page.locator("#locationInput").fill("no-such-place");
  await page.waitForFunction(()=>document.querySelector("#weatherStatus")?.textContent?.includes("No matching places"));
  pass(viewport.name+": unmatched search shows clear feedback");

  await page.locator("#useMyLocationBtn").click();
  await page.waitForFunction(()=>document.querySelector("#weatherSourceLabel")?.textContent==="DEVICE LOCATION");
  assert.equal(weatherQueries.at(-1),"31.708,76.932");
  assert.match(await page.locator("#weatherStatus").innerText(),/accuracy.*42/i);
  const geoOptions=await page.evaluate(()=>window.__weatherGeoOptions);
  assert.deepEqual(geoOptions,{enableHighAccuracy:true,timeout:15000,maximumAge:0},
    viewport.name+": device location requests a fresh high-accuracy position with a bounded timeout");
  pass(viewport.name+": device location prefers precise coordinates and reports measured accuracy");

  await page.locator("#useApproxLocationBtn").click();
  await page.waitForFunction(()=>document.querySelector("#weatherSourceLabel")?.textContent==="APPROXIMATE LOCATION");
  assert.equal(weatherQueries.at(-1),"31.708,76.932");
  const approximateOptions=await page.evaluate(()=>window.__weatherGeoOptions);
  assert.deepEqual(approximateOptions,{enableHighAccuracy:false,timeout:15000,maximumAge:600000});
  pass(viewport.name+": approximate low-accuracy location is opt-in and labelled");

  await page.locator('[data-lang="hi"]').click();
  await page.waitForFunction(()=>document.documentElement.lang==="hi"&&document.querySelector("#weatherPageTitle")?.textContent?.trim()==="आपके आस-पास का मौसम");
  assert.match(await page.locator("#weatherForecast").innerText(),/बारिश की संभावना/);
  await page.locator('[data-lang="en"]').click();
  await page.waitForFunction(()=>document.documentElement.lang==="en");
  assert.match(await page.locator("#weatherForecast").innerText(),/Rain chance/);
  pass(viewport.name+": Hindi and English translations switch");

  const size=await page.evaluate(()=>({
   viewport:document.documentElement.clientWidth,
   document: document.documentElement.scrollWidth,
   offenders: [...document.querySelectorAll("body *")].map(el => ({tag: el.tagName.toLowerCase(), id: el.id, className: typeof el.className === "string" ? el.className : "", left: Math.round(el.getBoundingClientRect().left), right: Math.round(el.getBoundingClientRect().right), width: Math.round(el.getBoundingClientRect().width), visibility: getComputedStyle(el).visibility})).filter(el => el.visibility !== "hidden" && el.width > 0 && (el.left < -2 || el.right > document.documentElement.clientWidth + 2)).slice(0, 12)
  }));
  assert.ok(size.document<=size.viewport+2,viewport.name+": no horizontal overflow; offenders: "+JSON.stringify(size.offenders));
  assert.deepEqual(errors,[],viewport.name+": no uncaught browser errors");
  pass(viewport.name+": responsive layout and browser runtime are clean");
  await context.close();
 }
 console.log("\\nWeather browser checks: "+passed+" passed, 0 failed");
}finally{await browser.close();}
