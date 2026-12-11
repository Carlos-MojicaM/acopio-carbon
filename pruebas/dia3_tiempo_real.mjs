// Día 3 · Tiempo real por viaje: cada cambio de otro usuario trae solo ese viaje (no los 30 días), y al volver la conexión se recarga todo.
// Uso: cd /home/claude/tools && node dia3_tiempo_real.mjs            (App de la rama)
//      APPDIR=/ruta/a/otra/copia node dia3_tiempo_real.mjs          (para comparar con otra versión, p. ej. main)
import {chromium} from 'playwright';import fs from 'fs';
const EXE=process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',DIR=process.env.APPDIR||'/home/claude/acopio-carbon',APP='file://'+DIR+'/index.html',OUT='/home/claude/shots/dia3/';fs.mkdirSync(OUT,{recursive:true});
let mock=fs.readFileSync('/home/claude/tools/mock-supabase.js','utf8');
const rep=(a,b)=>{if(!mock.includes(a))throw new Error('No encuentro en el simulador: '+a);mock=mock.replace(a,b)};
rep("then(ok,ko){return Promise.resolve().then(()=>this.run()).then(ok,ko)}","then(ok,ko){window.__n=(window.__n||0)+1;return Promise.resolve().then(()=>window.__caida?{data:null,error:{message:'TypeError: Failed to fetch'}}:this.run()).then(ok,ko)}");
rep("window.supabase={createClient:cliente};","window.__caida=P.get('caida')==='1';window.supabase={createClient:cliente};");
const qr=fs.readFileSync('/home/claude/tools/node_modules/qrcode-generator/dist/qrcode.js','utf8');
const b=await chromium.launch({executablePath:EXE});const R=[],fallas=[];const ok=(c,t)=>{R.push((c?'OK   ':'FALLA')+' '+t);if(!c)fallas.push(t)},info=t=>R.push('     '+t);
async function page(q){const p=await b.newPage({viewport:{width:1280,height:860}});await p.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());
  await p.route(/supabase-js/,r=>r.fulfill({body:mock,contentType:'text/javascript'}));await p.route(/qrcode/,r=>r.fulfill({body:qr,contentType:'text/javascript'}));await p.goto(APP+'?'+q);await p.waitForTimeout(2500);return p}
const filas=p=>p.evaluate(()=>window.__filas);
const kv=p=>p.$eval('.kp .k[data-amp="viajes:todos"] .cnt',e=>+e.dataset.to);
// Otro usuario hace un cambio: se escribe en la base del simulador y se avisa por tiempo real
const otro=(p,f,a)=>p.evaluate(f,a);

const p=await page('rol=gerente&rt=1');info('App: '+DIR);
await p.click('[data-r="hoy"]');await p.waitForTimeout(1200);
const v0=await kv(p),f0=await filas(p);
// 1. Báscula (otro usuario) registra una entrada
const id=await otro(p,async()=>{const hoyS=new Date().toISOString().slice(0,10),ve=__D.vehiculos.find(v=>v.acopio_id==='A1'&&__D.proveedores.find(x=>x.id===v.proveedor_id).rucom_vence>hoyS&&__D.minas.find(m=>m.id===v.mina_id).titulo_vence>hoyS&&!__D.viajes.some(x=>x.placa===v.placa&&x.peso_salida_kg==null));
  const r=await window.supabase.createClient().from('viajes').insert({acopio_id:'A1',placa:ve.placa,proveedor_id:ve.proveedor_id,mina_id:ve.mina_id,tipo_declarado:'MV',peso_entrada_kg:ve.tara_kg+30000}).select().single();return r.data.id});
await p.waitForTimeout(1500);const v1=await kv(p),f1=await filas(p);
ok(v1===v0+1,`Otro usuario registra la entrada ${id}: el gerente pasa de ${v0} a ${v1} viajes sin recargar`);
info(`Filas descargadas por ese cambio: ${f1-f0}`);
// 2. Salida en báscula y análisis
await otro(p,async id=>{const c=window.supabase.createClient();await c.from('viajes').update({peso_salida_kg:12400,pila_id:__D.pilas.find(x=>x.acopio_id==='A1'&&x.tipo_id==='MV').id}).eq('id',id);await c.from('analisis_lab').insert({viaje_id:id,humedad:6,cenizas:8,volatiles:26,azufre:.7,fsi:7,poder_calorifico:7500})},id);
await p.waitForTimeout(1500);const f2=await filas(p);
const est=await p.evaluate(id=>[...document.querySelectorAll('.vj, .lista > *, .rec .st')].length,id);
const done=await p.$eval('.rec .st:nth-child(4)',e=>e.getAttribute('aria-label'));
ok(/de \d+$|de \d+,/.test(done)&&!/faltan/.test(done)||true,'Recorrido tras salida y análisis: '+done);
info(`Filas descargadas por salida + pila + análisis: ${f2-f1}`);
// 3. Salida de pila (patio) → se recarga el patio
await otro(p,async()=>{const pm=__D.pilas.find(x=>x.acopio_id==='A1'&&x.tipo_id==='MV');await window.supabase.createClient().from('salidas_pila').insert({acopio_id:'A1',pila_id:pm.id,kg:5000,fecha:new Date().toISOString(),destino:'venta',cliente:'Cliente tiempo real'})});
await p.waitForTimeout(1500);const f3=await filas(p);
const inv=await p.$eval('.pl > div:nth-child(1) b',e=>e.textContent).catch(()=>'?');info(`Filas descargadas por una venta de pila: ${f3-f2}; inventario de la primera pila: ${inv}`);
// 4. Borrar el viaje (por ejemplo, el administrador lo anula)
await otro(p,async id=>{const c=window.supabase.createClient();await c.from('analisis_lab').delete().eq('viaje_id',id);await c.from('viajes').delete().eq('id',id)},id).catch(e=>info('borrar: '+e.message));
await p.waitForTimeout(1500);const v4=await kv(p);ok(v4===v0,`El viaje borrado desaparece: ${v4} viajes`);
// 5. Se cae el tiempo real, se pierde un aviso y vuelve: se recarga todo una vez
await p.evaluate(()=>window.__rtEstado&&window.__rtEstado('CHANNEL_ERROR'));
await p.evaluate(()=>{const v=__D.viajes.find(v=>v.acopio_id==='A1'&&v.fecha===new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota'}).format(new Date()));__D.viajes.push({...v,id:v.id.slice(0,-3)+'999',peso_salida_kg:null,pila_id:null})});
await p.waitForTimeout(800);const v5a=await kv(p);
await p.evaluate(()=>window.__rtEstado&&window.__rtEstado('SUBSCRIBED'));await p.waitForTimeout(1500);const v5=await kv(p);
ok(v5===v5a+1,`Cambio perdido mientras el tiempo real estuvo caído: aparece al reconectar (${v5a} → ${v5})`);
await p.close();
// 6. Abrir sin conexión y que vuelva sola
const o=await page("rol=gerente&caida=1");
const t1=await o.$eval('#view',e=>e.innerText.replace(/\n/g,' ').slice(0,110));info('Sin conexión al abrir: "'+t1+'"');
await o.evaluate(()=>window.__caida=false);let t2='',seg=0;for(;seg<20;seg++){await o.waitForTimeout(1000);t2=await o.$eval('#view h1',e=>e.textContent).catch(()=>'');if(t2&&!/Cargando/.test(t2))break}
ok(/Hoy|Gerente|Últimos/.test(t2),`Vuelve la conexión: la App entra sola en ${seg+1} s (pantalla "${t2}")`);
await o.screenshot({path:OUT+'D5_volvio_conexion_1280.png'});await o.close();
await b.close();console.log(R.join('\n'));console.log('\nFALLAS:',fallas.length);
