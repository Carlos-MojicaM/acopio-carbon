import {chromium} from 'playwright';import fs from 'fs';
const APP=process.env.APPDIR||'/home/claude/acopio-carbon',S='/home/claude/shots/';
const mock=fs.readFileSync('/home/claude/tools/mock-supabase.js','utf8');let mal=0;const ok=(c,t)=>{console.log(c?'OK ':'MAL',t);if(!c)mal++};
const b=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
const abrir=async(w,h,qs)=>{const c=await b.newContext({viewport:{width:w,height:h}}),p=await c.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
 await p.route(/supabase-js/,x=>x.fulfill({body:mock,contentType:'text/javascript'}));await p.route(/qrcode/,x=>x.fulfill({body:'',contentType:'text/javascript'}));
 await p.goto(`file://${APP}/index.html?${qs}`);await p.waitForTimeout(2800);return p};
const ir=async(p,h)=>{await p.evaluate(h=>{location.hash=h},h);await p.waitForTimeout(900)};
const pega=async(p,t)=>{await p.waitForTimeout(450);ok(await p.evaluate(()=>{const a=document.querySelector('#lat .lat-i.on'),t=document.querySelector('#latTab');const x=a.getBoundingClientRect(),y=t.getBoundingClientRect();return Math.abs(x.top-y.top)<2&&Math.abs(x.left-y.left)<2&&t.style.opacity==='1'}),'Pestaña sobre la opción activa: '+t)};
// PC
let p=await abrir(1280,800,'rol=superadmin&tema=grafito');await ir(p,'#bascula');await pega(p,'Báscula PC');await p.screenshot({path:S+'n1.png'});for(const h of['inicio','hornos','usuarios','acopios']){await ir(p,'#'+h);await pega(p,h+' PC')}await ir(p,'#bascula');
ok(await p.evaluate(()=>document.documentElement.dataset.vidrio)==='transparente','Transparente es el nivel inicial');
const n0=+(await p.textContent('#lat em').catch(()=>'0')).replace('+','');
await p.click('[data-lat=alertas]');await p.waitForTimeout(400);await p.screenshot({path:S+'n2.png'});
const c=await p.$$eval('.lat-al',x=>x.length);ok(c>0,'Panel con '+c+' alertas (globo '+n0+')');
await p.click('.lat-al');await p.waitForTimeout(500);ok(await p.$eval('#lat',e=>e.querySelectorAll('.lat-al.ya').length)===1,'Un aviso queda leído');
await p.keyboard.press('Escape');await p.waitForTimeout(200);if(await p.$('.lat-ph'))await p.click('[data-lat=volver]');
await ir(p,'#inicio');for(const v of['firme','medio','transparente']){await p.click(`[data-vidrio=${v}]`);await p.waitForTimeout(250);await p.screenshot({path:S+'v-'+v+'.png',clip:{x:0,y:0,width:420,height:800}})}
await ir(p,'#maestros');ok(await p.$$eval('.lat-sub button',x=>x.length>2&&x.every(b=>/[a-z]{3}/i.test(b.textContent))),'Árbol de Datos con nombres');await pega(p,'Datos PC');await p.screenshot({path:S+'n3.png'});
await p.click('[data-lat=noche]');await p.click('[data-lat=contraer]');await pega(p,'contraído');ok(await p.evaluate(()=>document.documentElement.dataset.theme)==='oscura','Modo noche');await p.screenshot({path:S+'n4.png'});
await p.reload();await p.waitForTimeout(2600);ok(await p.evaluate(()=>document.body.classList.contains('lat-min')&&document.documentElement.dataset.theme==='oscura'),'Recuerda noche y contraído');
ok(!p.errs.length,'Sin errores PC '+p.errs);
// Celular
p=await abrir(390,844,'rol=superadmin&tema=grafito');await ir(p,'#bascula');await p.screenshot({path:S+'c1.png'});
await p.click('#btnMas');await pega(p,'Báscula celular');await p.screenshot({path:S+'c2.png'});
const chico=await p.$$eval('#lat button,#lat a',x=>x.filter(e=>e.offsetHeight&&e.offsetHeight<44).map(e=>e.textContent.trim()));ok(!chico.length,'Todo mide 44 px o más '+chico);
await p.click('[data-lat=alertas]');await p.waitForTimeout(400);await p.screenshot({path:S+'c3.png'});await p.keyboard.press('Escape');await p.waitForTimeout(350);
await p.click('#lat a[href="#patio"]');await p.waitForTimeout(900);ok(await p.evaluate(()=>location.hash==='#patio'&&!document.body.classList.contains('lat-on')&&!document.querySelector('#view').inert),'Navega y cierra el menú');
await p.click('#btnMas');await p.click('[data-lat=noche]');await p.waitForTimeout(600);await p.screenshot({path:S+'c4.png'});await p.mouse.click(375,400);await p.waitForTimeout(400);ok(!await p.evaluate(()=>document.body.classList.contains('lat-on')),'Tocar afuera cierra');
ok(await p.evaluate(()=>document.documentElement.scrollWidth<=390),'Sin desborde');ok(!p.errs.length,'Sin errores celular '+p.errs);
// Roles: mismas secciones que los permisos
for(const r of['admin_empresa','gerente_empresa','admin','gerente','bascula','laboratorio','patio','contabilidad','minero']){for(const w of[1280,390]){p=await abrir(w,800,'rol='+r+(r==='minero'?'&prov=P2':''));
 const a=await p.$$eval('#tabs a',x=>x.map(a=>a.getAttribute('href')).sort().join()),l=await p.$$eval('#lat a',x=>x.map(a=>a.getAttribute('href')).sort().join()),al=!!await p.$('[data-lat=alertas]');
 ok(a===l&&!p.errs.length&&al===a.includes('#inicio'),`${r} ${w}: ${l||'sin menú'}${al?' + alertas':''} ${p.errs}`);await p.context().close()}}
await b.close();console.log(mal?mal+' FALLAS':'TODO BIEN');process.exit(mal?1:0);
