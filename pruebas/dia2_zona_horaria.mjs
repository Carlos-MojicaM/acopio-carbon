// Día 2 · Revisión de código: con el equipo en hora de Colombia y en UTC (20:30 del 10-12 en Colombia), la hora y el "hoy" de la App deben ser los de Colombia.
// Uso: cd /home/claude/tools && node dia2_zona_horaria.mjs
import {chromium} from 'playwright';import fs from 'fs';
const EXE=process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',APP='file:///home/claude/acopio-carbon/index.html';
let mock=fs.readFileSync('/home/claude/tools/mock-supabase.js','utf8').replace("const sesion=","window.__D=D;const sesion=");
const qr=fs.readFileSync('/home/claude/tools/node_modules/qrcode-generator/dist/qrcode.js','utf8');
const b=await chromium.launch({executablePath:EXE});
for(const tz of ['America/Bogota','UTC']){
 const ctx=await b.newContext({timezoneId:tz,viewport:{width:1280,height:860}});const p=await ctx.newPage();
 await p.clock.install({time:new Date('2026-12-11T01:30:00Z')}); // 20:30 del 10-12 en Colombia
 await p.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());await p.route(/supabase-js/,r=>r.fulfill({body:mock,contentType:'text/javascript'}));await p.route(/qrcode/,r=>r.fulfill({body:qr,contentType:'text/javascript'}));
 await p.goto(APP+'?rol=admin#bascula');await p.clock.runFor(4000);
 const pl=await p.evaluate(()=>{const bad=['LNZ812','GHP317'];return __D.vehiculos.find(v=>v.acopio_id==='A1'&&!bad.includes(v.placa)&&!__D.viajes.some(x=>x.placa===v.placa&&x.peso_salida_kg==null)).placa});// regla v2.8: un camión adentro no vuelve a entrar
 await p.fill('#inPl',pl);await p.click('#btnPl');await p.clock.runFor(4000);await p.click('#capE');await p.clock.runFor(400);
 const id=await p.$eval('#mbox .kv dd',d=>d.textContent);const v=await p.evaluate(id=>__D.viajes.find(v=>v.id===id),id);
 await p.click('#mbox [data-close]');await p.clock.runFor(300);
 await p.evaluate(()=>location.hash='#laboratorio');await p.clock.runFor(800);const enLista=await p.$$eval('[data-lab]',(x,id)=>x.filter(b=>b.dataset.lab===id).map(b=>b.textContent),id);
 const hoyKpi=await p.$$eval('.kp .k',x=>x.map(k=>k.textContent.replace(/\s+/g,' ')).join(' | '));
 const salidaDefault=await p.evaluate(()=>document.querySelector('[data-m="salida"]')?1:0);
 console.log(tz,'| viaje',id,'fecha servidor',v.fecha,'| cola de laboratorio:',enLista.length?enLista[0].replace(/\s+/g,' ').slice(0,90):'no aparece','|',hoyKpi);
 await ctx.close()}
await b.close();
