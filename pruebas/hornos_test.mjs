import {chromium} from 'playwright';import fs from 'fs';
const mock=fs.readFileSync('/home/claude/tools/mock-supabase.js','utf8');const errs=[];const log=(...a)=>console.log(...a);
const b=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
async function abrir(q,w=390){const p=await b.newPage({viewport:{width:w,height:844},deviceScaleFactor:1.5});p.on('pageerror',e=>errs.push(q+' '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/fonts|ERR_|net::/.test(m.text()))errs.push(q+' console '+m.text())});
 await p.route(/supabase-js/,r=>r.fulfill({body:mock,contentType:'text/javascript'}));await p.route(/qrcode/,r=>r.fulfill({body:'',contentType:'text/javascript'}));
 await p.goto('file:///home/claude/acopio-carbon/index.html?'+q);await p.waitForTimeout(2500);return p}
const toast=async p=>(await p.textContent('.toast').catch(()=>'')||'').trim();
let p=await abrir('rol=admin');
log('menu admin:',await p.$$eval('#tabs a',x=>x.map(a=>a.textContent.trim()).join(',')));
log('salidas demo:',await p.evaluate(()=>window.__D.salidas_pila.length),'cargues',await p.evaluate(()=>window.__D.cargues_horno.length),'abiertos',await p.evaluate(()=>window.__D.cargues_horno.filter(c=>!c.fin).length));
await p.evaluate(()=>location.hash='#patio');await p.waitForTimeout(1200);
log('patio sub:',await p.textContent('.cab .mut'));log('kp:',await p.$$eval('.kp .k',x=>x.map(k=>k.innerText.replace(/\n/g,' ')).join(' | ')));
await p.screenshot({path:'/home/claude/shots/h-patio-390.png',fullPage:true});
// origen pila
await p.click('[data-tpila]');await p.waitForTimeout(800);log('origen pila:',(await p.textContent('#mbox h2')),'|',(await p.$$eval('#mbox .kp .k',x=>x.map(k=>k.innerText.replace(/\n/g,' ')).join(' | '))));
await p.screenshot({path:'/home/claude/shots/h-origen-390.png',fullPage:false});await p.click('#mbox [data-close]');
// venta from TE pile
const te=await p.evaluate(()=>window.__D.pilas.find(x=>x.acopio_id==='A1'&&x.tipo_id==='TE').id);
log('TE con botón:',!!(await p.$(`[data-sal="${te}"]`)));await p.click((await p.$(`[data-sal="${te}"]`))?`[data-sal="${te}"]`:'[data-sal]');await p.waitForTimeout(300);if(await p.$('#fSal input[value=venta]'))await p.check('#fSal input[value=venta]');await p.waitForTimeout(300);log('form venta destino:',await p.$eval('#fSal input[name=destino]:checked',e=>e.value),'cliente visible',await p.$eval('#sCl',e=>!e.closest('[hidden]')));
await p.fill('#sT','12.5');await p.fill('#sCl','Termoeléctrica Prueba');await p.fill('#sR','R-77');await p.click('#fSal button.pri');await p.waitForTimeout(800);log('venta toast:',await toast(p));
log('salida en lista:',await p.$$eval('.card table tbody tr',x=>x.length));
// try too much
const mv=await p.evaluate(()=>window.__D.pilas.find(x=>x.acopio_id==='A1'&&x.tipo_id==='MV').id);
await p.click(`[data-sal="${mv}"]`);await p.waitForTimeout(300);log('MV destino default:',await p.$eval('#fSal input[name=destino]:checked',e=>e.value),'opciones cargue:',await p.$$eval('#sC option',x=>x.length));
await p.fill('#sT','999999');await p.click('#fSal button.pri');await p.waitForTimeout(400);log('validación max:',await p.$eval('#sT',e=>e.validity.valid));await p.click('#mbox [data-close]');
// hornos
await p.evaluate(()=>location.hash='#hornos');await p.waitForTimeout(1200);
log('hornos sub:',await p.textContent('.cab .mut'));log('kp:',await p.$$eval('.kp .k',x=>x.map(k=>k.innerText.replace(/\n/g,' ')).join(' | ')));
log('tiles:',await p.$$eval('.hn',x=>x.map(h=>h.querySelector('b').textContent+':'+h.querySelector('.chip').textContent).join(', ')));
await p.screenshot({path:'/home/claude/shots/h-hornos-390.png',fullPage:true});
const libre=await p.$('[data-cargar]');
if(libre){await libre.click();await p.waitForTimeout(300);const ins=await p.$$('#fCargue .mx input');log('pilas en mezcla:',ins.length);
 await ins[0].fill('30');if(ins[1])await ins[1].fill('25');await p.waitForTimeout(100);log('total:',await p.textContent('#cgTot'));
 await p.screenshot({path:'/home/claude/shots/h-cargue-390.png'});
 await p.click('#fCargue button.pri');await p.waitForTimeout(800);log('cargue toast:',await toast(p))}
// deshornar one open
const dss=await p.$$('[data-deshornar]');const ds=dss[1]||dss[0];if(ds){await ds.click();await p.waitForTimeout(800);log('deshorne modal:',await p.textContent('#mbox h2'),'|',(await p.textContent('#mbox .kv').catch(()=>'')).trim().slice(0,90));
 // set fin to now+1min to be after inicio
 await p.evaluate(()=>{const d=new Date(Date.now()+864e5);document.getElementById('dF').value=d.toISOString().slice(0,10)+'T23:00'});await p.fill('#dQ','40');await p.fill('#dq_csr','61');await p.click('#fDesh button.pri');await p.waitForTimeout(800);log('deshorne toast:',await toast(p),'modal abierto:',await p.evaluate(()=>document.getElementById('modal').classList.contains('on')))}
await p.evaluate(()=>location.hash='#hornos');await p.waitForTimeout(800);
log('deshornes filas:',await p.$$eval('.card table tbody tr',x=>x.length));
await p.click('.card table [data-tcar]');await p.waitForTimeout(800);log('origen cargue:',await p.textContent('#mbox h2'),'|',await p.$$eval('#mbox .kp .k',x=>x.map(k=>k.innerText.replace(/\n/g,' ')).join(' | ')));
await p.screenshot({path:'/home/claude/shots/h-origen-cargue-390.png',fullPage:false});await p.click('#mbox [data-close]');
// anular venta
await p.evaluate(()=>location.hash='#patio');await p.waitForTimeout(800);const an=await p.$('[data-anular]');if(an){await an.click();await p.waitForTimeout(200);await p.click('[data-anularok]');await p.waitForTimeout(800);log('anular toast:',await toast(p))}
// datos hornos section
await p.evaluate(()=>location.hash='#maestros');await p.waitForTimeout(800);log('datos hornos:',await p.$eval('#fx-hornos summary',e=>e.textContent).catch(()=>'NO'));
// inicio inventory
await p.evaluate(()=>location.hash='#inicio');await p.waitForTimeout(1200);log('inventario gerente:',await p.$$eval('[data-amp="pilas"] .pl > div',x=>x.map(d=>d.innerText.replace(/\n/g,' ')).join(' | ')).catch(()=>'?'));
await p.close();
// desktop shot
p=await abrir('rol=admin',1280);await p.evaluate(()=>location.hash='#hornos');await p.waitForTimeout(1500);await p.screenshot({path:'/home/claude/shots/h-hornos-1280.png',fullPage:true});
await p.evaluate(()=>location.hash='#patio');await p.waitForTimeout(1200);await p.screenshot({path:'/home/claude/shots/h-patio-1280.png',fullPage:true});await p.close();
for(const r of ['patio','gerente','gerente_empresa','contabilidad','bascula','laboratorio','admin_empresa','superadmin']){const q=await abrir('rol='+r);log(r,'menu:',await q.$$eval('#tabs a',x=>x.map(a=>a.textContent.trim()).join(',')));
  if(r==='patio'){await q.evaluate(()=>location.hash='#hornos');await q.waitForTimeout(900);log('  patio puede cargar:',!!(await q.$('[data-cargar]')),'deshornar:',!!(await q.$('[data-deshornar]')));await q.evaluate(()=>location.hash='#patio');await q.waitForTimeout(800);log('  patio anular visible:',!!(await q.$('[data-anular]')),'registrar:',!!(await q.$('[data-sal]')))}
  if(r==='gerente'){await q.evaluate(()=>location.hash='#hornos');await q.waitForTimeout(900);log('  gerente h1:',await q.textContent('h1'))}
  if(r==='superadmin'){await q.evaluate(()=>location.hash='#acopios');await q.waitForTimeout(900);const t=await q.$('[data-hmod]');log('  toggle:',t?await t.textContent():'NO');if(t){await t.click();await q.waitForTimeout(900);log('  tras apagar menu:',await q.$$eval('#tabs a',x=>x.map(a=>a.textContent.trim()).join(',')),'|',await toast(q))}}
  await q.close()}
const o=await abrir('rol=admin&hornos=0');log('modulo off menu:',await o.$$eval('#tabs a',x=>x.map(a=>a.textContent.trim()).join(',')));await o.evaluate(()=>location.hash='#patio');await o.waitForTimeout(800);log('off patio registrar:',!!(await o.$('[data-sal]')),'salidas',await o.evaluate(()=>window.__D.salidas_pila.length));
await o.click('[data-sal]');await o.waitForTimeout(300);log('off destino opciones:',await o.$$eval('#fSal input[name=destino]',x=>x.map(e=>e.value).join(',')));await o.close();
await b.close();console.log('ERRORES:',errs.length?errs.join('\n'):'ninguno');
