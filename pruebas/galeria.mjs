import {chromium} from 'playwright';import fs from 'fs';
const mock=fs.readFileSync('/home/claude/tools/mock-supabase.js','utf8');const errs=[];const out={};
const b=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
const ROLES=['superadmin','admin_empresa','gerente_empresa','admin','gerente','bascula','patio','laboratorio','contabilidad'];
for(const r of ROLES){
 const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:1.5,reducedMotion:'reduce'});
 p.on('pageerror',e=>errs.push(r+': '+e.message));
 await p.route(/supabase-js/,x=>x.fulfill({body:mock,contentType:'text/javascript'}));await p.route(/qrcode/,x=>x.fulfill({body:'',contentType:'text/javascript'}));
 await p.goto('file:///home/claude/acopio-carbon/index.html?rol='+r);await p.waitForTimeout(2800);
 const hs=await p.$$eval('#tabs a',x=>x.map(a=>[a.getAttribute('href'),a.textContent.trim()]));
 const shots=[];
 for(const [h,n] of hs){await p.evaluate(h=>{location.hash=h},h);await p.waitForTimeout(1600);
   const f=`${r}-${h.slice(1)}.jpg`,v=`v-${r}-${h.slice(1)}.jpg`;await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:'/home/claude/galeria/'+v,type:'jpeg',quality:70});
   const st=await p.addStyleTag({content:'#tabs{display:none!important}.dock,.cta{position:static!important}'});
   await p.screenshot({path:'/home/claude/galeria/'+f,fullPage:true,type:'jpeg',quality:55});await st.evaluate(e=>e.remove());
   shots.push({h,n,f,v,titulo:(await p.textContent('h1').catch(()=>''))?.trim()})}
 const prohibida=['#usuarios','#bascula','#pagos','#acopios'].find(h=>!hs.some(x=>x[0]===h));let cae=null;
 if(prohibida){await p.evaluate(h=>{location.hash=h},prohibida);await p.waitForTimeout(1200);cae=(await p.textContent('h1'))?.trim()}
 out[r]={menu:hs.map(x=>x[1]),shots,prohibida,cae};console.log(r,hs.map(x=>x[1]).join(','),'| prueba',prohibida,'→',cae);await p.close()}
fs.writeFileSync('/home/claude/galeria/datos.json',JSON.stringify({out,errs},null,1));await b.close();console.log('ERRORES:',errs.length?errs.join('\n'):'ninguno');
