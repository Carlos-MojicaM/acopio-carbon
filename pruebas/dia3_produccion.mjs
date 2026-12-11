// Día 3 · D) Auditoría de producción con el simulador: muchos datos, conexión lenta o caída, demo en la primera entrada del día.
// Uso: cd /home/claude/tools && node dia3_produccion.mjs
// El simulador se ajusta con parámetros extra (solo en esta prueba):
//   por_dia=N   viajes por día (30 días)            maxfilas=N  tope de filas por consulta, como "Max rows" de Supabase (1.000 por defecto)
//   lento=ms    demora de cada consulta             caida=1     la conexión está caída (window.__caida la cambia)
import {chromium} from 'playwright';import fs from 'fs';
const EXE=process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',APP='file:///home/claude/acopio-carbon/index.html',OUT='/home/claude/shots/dia3/';fs.mkdirSync(OUT,{recursive:true});
let mock=fs.readFileSync('/home/claude/tools/mock-supabase.js','utf8');
const rep=(a,b)=>{if(!mock.includes(a))throw new Error('No encuentro en el simulador: '+a);mock=mock.replace(a,b)};
rep("const n=d===0?18:14+Math.floor(r()*12)","const n=P.get('por_dia')?+P.get('por_dia'):d===0?18:14+Math.floor(r()*12)");
rep("if(this.rng)out=out.slice(this.rng[0],this.rng[1]+1)","if(this.rng)out=out.slice(this.rng[0],this.rng[1]+1);if(P.get('maxfilas'))out=out.slice(0,+P.get('maxfilas'))");
rep("then(ok,ko){return Promise.resolve().then(()=>this.run()).then(ok,ko)}","then(ok,ko){window.__n=(window.__n||0)+1;return new Promise(r=>setTimeout(r,+(P.get('lento')||0))).then(()=>window.__caida?{data:null,error:{message:'TypeError: Failed to fetch'}}:this.run()).then(ok,ko)}");
rep("return Promise.resolve({data,error:null})};","window.__n=(window.__n||0)+1;return new Promise(r=>setTimeout(r,+(P.get('lento')||0))).then(()=>window.__caida?{data:null,error:{message:'TypeError: Failed to fetch'}}:{data,error:null})};");
rep("window.supabase={createClient:cliente};","window.__caida=P.get('caida')==='1';window.supabase={createClient:cliente};");
const qr=fs.readFileSync('/home/claude/tools/node_modules/qrcode-generator/dist/qrcode.js','utf8');
const b=await chromium.launch({executablePath:EXE});const R=[];const log=t=>{R.push(t);console.log(t)};
async function page(q,w=1280,esperar=true){const p=await b.newPage({viewport:{width:w,height:w<500?844:860},deviceScaleFactor:w<500?2:1});
  await p.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());
  await p.route(/supabase-js/,r=>r.fulfill({body:mock,contentType:'text/javascript'}));await p.route(/qrcode/,r=>r.fulfill({body:qr,contentType:'text/javascript'}));
  const t0=Date.now();await p.goto(APP+'?'+q);
  let t=null;if(esperar){for(let i=0;i<1200;i++){const h=await p.$eval('#view h1',e=>e.textContent).catch(()=>null);if(h&&!/Cargando/.test(h)){t=Date.now()-t0;break}await p.waitForTimeout(100)}}
  return{p,t}}
const real30=p=>p.evaluate(()=>{const bog=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota'}).format(d),h=bog(new Date());const d0=new Date();d0.setDate(d0.getDate()-29);const des=bog(d0);
  const vs=__D.viajes.filter(v=>v.acopio_id==='A1'&&v.fecha>=des);return{n:vs.length,hoy:vs.filter(v=>v.fecha===h).length,total:__D.viajes.length}});
const kpViajes=p=>p.$eval('.kp .k[data-amp="viajes:todos"] .cnt',e=>+e.dataset.to);

/* 1. Muchos datos */
if(!process.env.SOLO3&&!process.env.SOLO2){
log('=== 1. Muchos datos: 200 viajes por día = 6.000 en 30 días');
for(const [q,nota] of [['por_dia=200&maxfilas=1000','con el tope de Supabase (Max rows = 1.000)'],['por_dia=200','sin tope (si se sube Max rows)']]){
  const{p,t}=await page('rol=gerente&'+q);const r=await real30(p);
  await p.click('[data-r="30"]');await p.waitForTimeout(1500);const v30=await kpViajes(p);await p.click('[data-r="hoy"]');await p.waitForTimeout(1500);const vh=await kpViajes(p);
  log(`${nota}: la App abrió en ${(t/1000).toFixed(1)} s; 30 días: muestra ${v30} viajes de ${r.n} reales; HOY: muestra ${vh} de ${r.hoy}`);
  if(q.includes('maxfilas'))await p.screenshot({path:OUT+'D1_tope_1000_hoy_1280.png'});
  await p.close()}

}if(process.env.SOLO1){await b.close();process.exit(0)}
if(!process.env.SOLO3){
/* 2. Primera entrada del día de la demo (admin) */
log('=== 2. Demo: primera entrada del día como administrador (3 días sin abrir)');
async function quieto(p,lento){let n=-1,t=Date.now();while(true){await p.waitForTimeout(Math.max(1500,lento*4));const m=await p.evaluate(()=>window.__n||0);if(m===n)break;n=m;t=Date.now()}return{n,fin:t}}
for(const [q,lento] of [['gap=3',0],['gap=3',150],['gap=3',400],['',400]]){const t0=Date.now();const{p,t}=await page('rol=admin&lento='+lento+(q?'&'+q:''));const r=await quieto(p,lento);
  const s=await p.evaluate(()=>({sal:__D.salidas_pila.length,carg:__D.cargues_horno.length}));
  log(`${q?'primera entrada (3 días sin abrir)':'entrada normal (demo al día)'}, ${lento} ms por consulta: primera pantalla a los ${(t/1000).toFixed(1)} s; ${r.n} consultas en total, la última a los ${((r.fin-t0)/1000).toFixed(1)} s; la demo dejó ${s.carg} cargues y ${s.sal} salidas`);await p.close()}
{const{p}=await page('rol=admin&gap=3&lento=400',390,false);await p.waitForTimeout(4000);log('A los 4 s el administrador ve: "'+(await p.$eval('#view',e=>e.innerText.slice(0,60).replace(/\n/g,' '))).trim()+'"');await p.screenshot({path:OUT+'D2_demo_cargando_390.png'});await p.close()}

}if(process.env.SOLO2){await b.close();process.exit(0)}
/* 3. Conexión caída */
log('=== 3. Conexión caída');
{const{p}=await page('rol=bascula&caida=1',390,false);await p.waitForTimeout(8000);
  log('Abrir la App sin conexión: a los 8 s se ve "'+(await p.$eval('#view',e=>e.innerText.slice(0,80).replace(/\n/g,' '))).trim()+'" · avisos: '+(await p.$$eval('.toast',x=>x.map(t=>t.textContent).join(' | '))));
  await p.screenshot({path:OUT+'D3_sin_conexion_390.png'});
  await p.evaluate(()=>window.__caida=false);await p.waitForTimeout(6000);log('Al volver la conexión (sin recargar), a los 6 s: "'+(await p.$eval('#view',e=>e.innerText.slice(0,50).replace(/\n/g,' '))).trim()+'"');await p.close()}
{const{p}=await page('rol=bascula',390);await p.evaluate(()=>location.hash='#bascula');await p.waitForTimeout(900);
  const n0=await p.evaluate(()=>__D.viajes.length);const pl=await p.evaluate(()=>{const hoyS=new Date().toISOString().slice(0,10);return __D.vehiculos.find(v=>v.acopio_id==='A1'&&__D.proveedores.find(x=>x.id===v.proveedor_id).rucom_vence>hoyS&&__D.minas.find(m=>m.id===v.mina_id).titulo_vence>hoyS&&!__D.viajes.some(x=>x.placa===v.placa&&x.peso_salida_kg==null)).placa});log('Placa usada: '+pl);await p.fill('#inPl',pl);await p.click('#btnPl');await p.waitForTimeout(400);
  for(let i=0;i<60&&await p.$eval('#capE',b=>b.disabled).catch(()=>true);i++)await p.waitForTimeout(150);
  await p.evaluate(()=>window.__caida=true);await p.click('#capE');await p.waitForTimeout(1500);
  const st={toast:await p.$$eval('.toast',x=>x.map(t=>t.textContent).join(' | ')),btn:await p.$eval('#capE',b=>b.disabled?'deshabilitado':'habilitado').catch(()=>'no está'),placa:await p.$eval('#inPl',e=>e.value).catch(()=>'')};
  log(`Entrada en báscula con la conexión caída: aviso "${st.toast}"; botón Capturar ${st.btn}; placa en pantalla "${st.placa}"`);
  await p.screenshot({path:OUT+'D3_bascula_caida_390.png'});
  await p.evaluate(()=>window.__caida=false);if(st.btn==='habilitado'){await p.click('#capE');await p.waitForTimeout(1200)}
  log(`Al volver la conexión y tocar Capturar otra vez: viajes ${n0} → ${await p.evaluate(()=>__D.viajes.length)}`);await p.close()}

/* 4. Tiempo real y plan gratuito: tamaño de una recarga */
log('=== 4. Tiempo real: cuánto se descarga en cada recarga');
{const{p}=await page('rol=patio');
  const kb=await p.evaluate(async()=>{const c=window.supabase.createClient(),bog=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota'}).format(d),d0=new Date();d0.setDate(d0.getDate()-30);
    const a=(await c.from('viajes').select('*, analisis_lab(*)').eq('acopio_id','A1').gte('fecha',bog(d0))).data,s=(await c.from('salidas_pila').select('*').eq('acopio_id','A1')).data,h=(await c.from('cargues_horno').select('*').eq('acopio_id','A1')).data;
    return{v:a.length,kv:JSON.stringify(a).length/1024,ks:JSON.stringify(s).length/1024,kh:JSON.stringify(h).length/1024}});
  log(`Cada cambio en el acopio hace que CADA pantalla abierta vuelva a bajar: ${kb.v} viajes con análisis = ${kb.kv.toFixed(0)} KB + salidas ${kb.ks.toFixed(0)} KB + cargues ${kb.kh.toFixed(0)} KB (sin comprimir)`);
  fs.writeFileSync(OUT+'D4_recarga.json',JSON.stringify(kb));await p.close()}
await b.close();fs.writeFileSync(OUT+'produccion.txt',R.join('\n'));
