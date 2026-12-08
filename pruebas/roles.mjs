import {chromium} from 'playwright';import fs from 'fs';
const mock=fs.readFileSync('/home/claude/tools/mock-supabase.js','utf8');const errs=[];
const b=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
async function abrir(q,w=390){const p=await b.newPage({viewport:{width:w,height:844},deviceScaleFactor:2});p.on('pageerror',e=>errs.push(q+' '+e.message));
 await p.route(/supabase-js/,r=>r.fulfill({body:mock,contentType:'text/javascript'}));await p.route(/qrcode/,r=>r.fulfill({body:'',contentType:'text/javascript'}));
 await p.goto('file:///home/claude/acopio-carbon/index.html?'+q);await p.waitForTimeout(700);return p}
for(const r of ['admin','gerente','bascula','laboratorio','patio','contabilidad','gerente_empresa']){const p=await abrir('rol='+r);
 const menu=await p.$$eval('#tabs a,#tabs button',x=>x.map(a=>a.textContent.trim()).join(','));await p.goto(p.url().split('#')[0]+'#maestros');await p.waitForTimeout(500);
 const h=await p.textContent('h1'),sec=await p.$$eval('details.card summary',x=>x.map(s=>s.textContent.trim().replace(/\s*\(\d+\)/,'')).join(' | ')),pas=await p.$$eval('.paso',x=>x.length);
 console.log(`${r}\n  menú: ${menu}\n  ${h} · pasos ${pas}\n  secciones: ${sec}`);
 if(r==='bascula'||r==='patio'||r==='laboratorio')await p.screenshot({path:`/home/claude/shots/datos-${r}-390.png`,fullPage:true});await p.close()}
for(const r of ['bascula','patio','admin']){const p=await abrir('rol='+r+'&vacio=1');await p.waitForTimeout(400);console.log(`vacío ${r}: entra a "${await p.textContent('h1')}", falta: ${await p.$$eval('.paso:not(.ok) span',x=>x.map(s=>s.textContent).join(' / '))}`);
 if(r==='patio'){await p.fill('#fPila input[name=nombre]','Pila MV-9');await p.fill('#fPila input[name=cap]','2500');await p.click('#fPila button');await p.waitForTimeout(500);console.log('  pila creada: '+await p.$$eval('[data-pcap]',x=>x.length)+', faltan '+await p.$$eval('.paso:not(.ok)',x=>x.length));
  await p.fill('[data-pcap]','3000');await p.dispatchEvent('[data-pcap]','change');await p.waitForTimeout(300);console.log('  toast: '+await p.textContent('.toast'))}
 if(r==='admin')await p.screenshot({path:'/home/claude/shots/datos-admin-vacio-1280.png'});await p.close()}
const p=await abrir('rol=admin&tema=oscura',1280);await p.goto(p.url().split('#')[0]+'#maestros');await p.waitForTimeout(2500);await p.screenshot({path:'/home/claude/shots/datos-admin-oscura-1280.png',fullPage:true});
await b.close();console.log('ERRORES:',errs.length?errs.join('\n'):'ninguno');
