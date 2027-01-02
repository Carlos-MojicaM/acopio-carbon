import {chromium} from 'playwright';import fs from 'fs';
const EXE=process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',APP='file:///home/claude/acopio-carbon/index.html',OUT='/home/claude/shots/';fs.mkdirSync(OUT,{recursive:true});
const mock=fs.readFileSync('/home/claude/tools/mock-supabase.js','utf8'),qr=fs.readFileSync('/home/claude/tools/node_modules/qrcode-generator/dist/qrcode.js','utf8');
const b=await chromium.launch({executablePath:EXE});const errs=[];
async function page(w,q){const p=await b.newPage({viewport:{width:w,height:w<500?844:860},deviceScaleFactor:w<500?2:1});
  p.on('pageerror',e=>errs.push(q+' '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/fonts|ERR_|net::/.test(m.text()))errs.push(q+' console '+m.text())});
  await p.route(/supabase-js/,r=>r.fulfill({body:mock,contentType:'text/javascript'}));await p.route(/qrcode/,r=>r.fulfill({body:qr,contentType:'text/javascript'}));
  return p}
async function go(p,q,hash){await p.goto(APP+'?'+q+'#'+hash);await p.waitForTimeout(2600)}
const shot=(p,n,full=true)=>p.screenshot({path:OUT+n+'.png',fullPage:full});
const modo=process.argv[2]||'shots';
if(modo==='shots'){
 for(const tema of ['clara','gris','oscura'])for(const w of [390,1280]){const q='tema='+tema+'&rol=admin';const p=await page(w,q);
  for(const h of ['inicio','bascula','laboratorio','patio','pagos','maestros','usuarios']){await go(p,q,h);
    if(h==='bascula'){await p.click('#simLl');await p.waitForTimeout(2500)}
    if(h==='laboratorio'){const o=await p.$$eval('#selLab option',x=>x[1]&&x[1].value);if(o){await p.selectOption('#selLab',o);await p.waitForTimeout(200)}}
    await shot(p,`${h}-${tema}-${w}`)}
  await go(p,q,'inicio');await p.click('.k.w');await p.waitForTimeout(900);await shot(p,`hoja-${tema}-${w}`,false);
  await p.close()}
 const p=await page(1280,'rol=superadmin');for(const h of ['acopios','empresa']){await go(p,'rol=superadmin',h);await shot(p,h+'-clara-1280')}
 await p.close();const p2=await page(390,'login=1');await go(p2,'login=1','');await shot(p2,'login-clara-390',false);
}
if(modo==='func'){const q='rol=admin';const p=await page(390,q);const ok=[];
 await go(p,q,'inicio');
 for(const k of ['origen','proveedor','tipo']){await p.click(`[data-mz="${k}"]`);await p.waitForTimeout(100)}ok.push('mezcla tabs');
 await p.click('.st[data-amp="etapa:lab"]');await p.waitForTimeout(200);ok.push('etapa lab: '+await p.textContent('.hoja-h h2'));
 const lf=await p.$$eval('[data-lf]',x=>x.map(b=>b.textContent));ok.push('filtros '+lf.join('|'));
 if(lf.length>1){await p.click('[data-lf]:nth-child(2)');await p.waitForTimeout(150);ok.push('filtrado filas '+await p.$$eval('.lista .vj',x=>x.length))}
 await p.click('.lista .vj');await p.waitForTimeout(200);ok.push('ficha '+await p.textContent('#mbox h2'));
 await p.click('[data-back]');await p.waitForTimeout(150);ok.push('volver a '+await p.textContent('.hoja-h h2'));
 await p.click('.volver');await p.waitForTimeout(150);ok.push('modal cerrado '+!(await p.$('#modal.on')));
 await p.click('section[data-amp="conciliacion"] .ex');await p.waitForTimeout(150);ok.push('conciliación '+await p.textContent('.hoja-h h2'));await p.keyboard.press('Escape');
 await p.click('.hero');await p.waitForTimeout(150);ok.push('hero → '+await p.textContent('.hoja-h h2'));await p.keyboard.press('Escape');
 await p.click('[data-r="7"]');await p.waitForTimeout(300);ok.push('7 días '+await p.textContent('h1'));
 await p.click('#btnWa');await p.waitForTimeout(150);ok.push('whatsapp '+(await p.textContent('#mbox h2')));await p.keyboard.press('Escape');
 // Báscula entrada
 await go(p,q,'bascula');const libre=await p.evaluate(()=>{const D=window.__D,bad=['LNZ812','GHP317'];return(D.vehiculos.find(v=>v.acopio_id==='A1'&&!bad.includes(v.placa)&&!D.viajes.some(x=>x.placa===v.placa&&x.peso_salida_kg==null))||{placa:'TSK412'}).placa});
 const adentro=await p.evaluate(()=>{const D=window.__D;const v=D.viajes.find(x=>x.acopio_id==='A1'&&x.peso_salida_kg==null);return v&&v.placa});
 if(adentro){await p.fill('#inPl',adentro);await p.click('#btnPl');await p.waitForTimeout(2500);ok.push('camión adentro bloqueado: '+(await p.$eval('#capE',b=>b.disabled))+' | '+((await p.$$eval('.block:not(.aviso)',x=>x.map(e=>e.textContent).join(' '))).slice(0,60)))}
 await p.fill('#inPl',libre);await p.click('#btnPl');await p.waitForTimeout(3000);
 const dis=await p.$eval('#capE',b=>b.disabled);ok.push('capE habilitado '+!dis);await p.click('#capE');await p.waitForTimeout(400);ok.push('viaje: '+await p.textContent('#mbox h2'));await p.click('#mbox [data-close]');
 await p.click('[data-m="salida"]');await p.waitForTimeout(200);const sv=await p.$$eval('#selSal option',x=>x[1].value);await p.selectOption('#selSal',sv);await p.waitForTimeout(3000);
 await p.click('#capS');await p.waitForTimeout(400);ok.push('salida toast '+await p.textContent('.toast'));
 // bloqueo El Tunal
 await p.click('[data-m="entrada"]');await p.fill('#inPl','LNZ812');await p.click('#btnPl');await p.waitForTimeout(2500);ok.push('bloqueo '+(await p.$$('.block')).length+' capE dis '+await p.$eval('#capE',b=>b.disabled));
 await p.fill('#inPl','ZZZ999');await p.click('#btnPl');await p.waitForTimeout(200);ok.push('placa nueva: '+await p.textContent('.block.aviso'));
 // Lab
 await go(p,q,'laboratorio');const o=await p.$$eval('#selLab option',x=>x[1].value);await p.selectOption('#selLab',o);await p.click('#simLab');await p.click('#fL button.pri');await p.waitForTimeout(300);ok.push('lab '+await p.textContent('#mbox p'));await p.keyboard.press('Escape');
 // Patio
 await go(p,q,'patio');const n1=await p.$$eval('[data-asig]',x=>x.length);await p.click('[data-asig]');await p.waitForTimeout(300);ok.push('patio '+n1+' → '+await p.$$eval('[data-asig]',x=>x.length));
 // Pagos
 await go(p,q,'pagos');await p.click('[data-cerrar]');await p.waitForTimeout(150);await p.click('[data-cerrarok]');await p.waitForTimeout(600);ok.push('liquidación '+await p.textContent('#mbox h2'));await p.keyboard.press('Escape');
 await p.click('[data-pagar]');await p.waitForTimeout(400);ok.push('pagada '+await p.textContent('.toast'));
 // Más
 await go(p,q,'inicio');const mas=await p.$('#btnMas');if(mas){await mas.click();await p.waitForTimeout(150);ok.push('más: '+await p.$$eval('#lat a',x=>x.map(a=>a.textContent).join(',')));await p.keyboard.press('Escape');await p.waitForTimeout(400)}
 await p.keyboard.press('Escape');await p.click('#btnCuenta');await p.waitForTimeout(150);ok.push('cuenta '+await p.textContent('#mbox h2'));
 // permisos por rol
 for(const r of ['gerente','bascula','laboratorio','patio','contabilidad','gerente_empresa','admin_empresa','superadmin']){const pp=await page(390,'rol='+r);await go(pp,'rol='+r,'');ok.push(r+': '+await pp.$$eval('#tabs a,#tabs button',x=>x.map(a=>a.textContent.trim()).join(',')));await pp.close()}
 console.log(ok.join('\n'));
}
await b.close();console.log('ERRORES:',errs.length?errs.join('\n'):'ninguno');
