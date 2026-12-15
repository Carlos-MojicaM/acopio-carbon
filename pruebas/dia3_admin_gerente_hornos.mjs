// Día 3 del plan de pruebas: A) rol Administrador, B) rol Gerente, C) Hornos (admin y patio) con el simulador.
// Uso: cd /home/claude/tools && node dia3_admin_gerente_hornos.mjs   (capturas en /home/claude/shots/dia3)
// Cada cifra de la pantalla se compara con la suma "a mano" hecha sobre los datos del simulador (window.__D).
import {chromium} from 'playwright';import fs from 'fs';
const EXE=process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',APP='file:///home/claude/acopio-carbon/index.html',OUT='/home/claude/shots/dia3/';fs.mkdirSync(OUT,{recursive:true});
let mock=fs.readFileSync('/home/claude/tools/mock-supabase.js','utf8');
mock=mock.replace("const sesion=","window.__D=D;if(window.__D0){seed=1+Date.now()%2147483000;/* ids nuevos distintos a los de la base copiada */for(const k in window.__D0)D[k]=window.__D0[k];D.perfiles[0].rol=ROL;D.viajes.forEach(v=>{const k=v.id.slice(0,-4);cons[k]=Math.max(cons[k]||0,+v.id.slice(-3))})}const sesion=");
const qr=fs.readFileSync('/home/claude/tools/node_modules/qrcode-generator/dist/qrcode.js','utf8');
const b=await chromium.launch({executablePath:EXE});const errs=[],R=[],fallas=[];
const ok=(c,t)=>{R.push((c?'OK   ':'FALLA')+' '+t);if(!c)fallas.push(t)};
const info=t=>R.push('     '+t);
async function page(w,q,snap){const p=await b.newPage({viewport:{width:w,height:w<500?844:860},deviceScaleFactor:w<500?2:1});
  p.on('pageerror',e=>errs.push(q+' '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/fonts|ERR_|net::/.test(m.text()))errs.push(q+' console '+m.text())});
  if(snap)await p.addInitScript(s=>{window.__D0=JSON.parse(s)},snap);
  await p.addInitScript(()=>{const pad=n=>String(n).padStart(2,'0'),ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());const BOG=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    window.enBog=d=>{const p={};BOG.formatToParts(new Date(d)).forEach(x=>p[x.type]=x.value);return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute};window.tsLocal=window.enBog;window.hoy=()=>enBog(new Date()).slice(0,10);
    window.addDays=(s,n)=>{const [y,m,d]=s.split('-').map(Number);return ymd(new Date(y,m-1,d+n))}});
  await p.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());
  await p.route(/supabase-js/,r=>r.fulfill({body:mock,contentType:'text/javascript'}));await p.route(/qrcode/,r=>r.fulfill({body:qr,contentType:'text/javascript'}));
  await p.goto(APP+'?'+q);await p.waitForTimeout(2500);return p}
const hash=async(p,h)=>{await p.evaluate(h=>location.hash=h,h);await p.waitForTimeout(900)};
const shot=async(p,n,full=false)=>{await p.evaluate(()=>document.querySelectorAll('.toast').forEach(t=>t.remove()));return p.screenshot({path:OUT+n+'.png',fullPage:full})};
const toastTxt=p=>p.$$eval('.toast',x=>x.map(t=>t.textContent).join(' | ')).catch(()=>'');
const num=s=>parseFloat(String(s).replace(/[^\d,.-]/g,'').replace(/\./g,'').replace(',','.'));   // "1.234,5 t" -> 1234.5
const pesos=t=>+String(t).replace(/[^\d-]/g,'');
const snap=p=>p.evaluate(()=>JSON.stringify(__D));
const cerrarHoja=async p=>{if(await p.$('#mbox [data-close]'))await p.click('#mbox [data-close]');await p.waitForTimeout(300)};
process.on('uncaughtException',e=>{console.log(R.join('\n'));console.log('EXCEPCIÓN',e);process.exit(1)});process.on('unhandledRejection',e=>{console.log(R.join('\n'));console.log('EXCEPCIÓN',e);process.exit(1)});

/* ================= A) ADMINISTRADOR ================= */
R.push('--- A) Administrador ---');
const pa=await page(1280,'rol=admin');
// 1. Cambiar el precio de MV: los viajes ya analizados conservan el precio anterior
const antes=await pa.evaluate(()=>({esp:__D.especificaciones.find(e=>e.acopio_id==='A1'&&e.tipo_id==='MV').precio_ton,lab:__D.analisis_lab.map(a=>[a.id,a.precio_ton,a.tipo_real])}));
await hash(pa,'#inicio');await pa.click('[data-r="30"]');await pa.waitForTimeout(900);
const val30a=Math.round(+(await pa.getAttribute('.hero .ln b .cnt','data-to')));
await hash(pa,'#maestros');
const inp=await pa.$('[data-tp="MV"][data-k="precio_ton"]');ok(!!inp,'Datos: el administrador ve el precio de MV ($'+antes.esp.toLocaleString('es-CO')+')');
if(inp){await pa.evaluate(()=>{const d=document.querySelector('#fx-esp');if(d)d.open=true});await inp.fill('600000');await inp.dispatchEvent('change');await pa.waitForTimeout(900)}
const desp=await pa.evaluate(()=>({esp:__D.especificaciones.find(e=>e.acopio_id==='A1'&&e.tipo_id==='MV').precio_ton,lab:__D.analisis_lab.map(a=>[a.id,a.precio_ton,a.tipo_real])}));
ok(+desp.esp===600000,'Precio de MV guardado: $'+(+desp.esp).toLocaleString('es-CO'));
const cambiaron=desp.lab.filter(([id,pr])=>antes.lab.find(x=>x[0]===id)[1]!==pr).length,nMV=antes.lab.filter(x=>x[2]==='MV').length;
ok(cambiaron===0,`Los ${antes.lab.length} análisis anteriores (${nMV} de MV a $490.000) conservan su precio: ${cambiaron} cambiaron`);
await hash(pa,'#inicio');await pa.click('[data-r="30"]');await pa.waitForTimeout(900);
const val30b=Math.round(+(await pa.getAttribute('.hero .ln b .cnt','data-to')));
ok(val30a===val30b,`Gerente, valor de compra 30 días igual antes y después del cambio: $${val30a.toLocaleString('es-CO')} / $${val30b.toLocaleString('es-CO')}`);
// Un análisis nuevo de MV toma el precio nuevo
const nuevoPr=await pa.evaluate(async()=>{const c=window.supabase.createClient();const v=__D.viajes.find(v=>!__D.analisis_lab.some(a=>a.viaje_id===v.id));if(!v)return null;await c.from('analisis_lab').insert({viaje_id:v.id,humedad:6,cenizas:8,volatiles:26,azufre:.7,fsi:7,poder_calorifico:7500});return __D.analisis_lab.find(a=>a.viaje_id===v.id).precio_ton});
ok(nuevoPr===600000,'Un análisis nuevo de MV toma el precio nuevo: $'+(nuevoPr||0).toLocaleString('es-CO'));

// 2. Meta 450 t y el anillo
await hash(pa,'#maestros');await pa.evaluate(()=>{const d=document.querySelector('#fx-meta');if(d)d.open=true});
await pa.fill('#inMeta','450');await pa.dispatchEvent('#inMeta','change');await pa.waitForTimeout(800);
const metaG=await pa.evaluate(()=>__D.configuracion.find(c=>c.acopio_id==='A1'&&c.clave==='meta_diaria_t').valor);ok(+metaG===450,'Meta guardada en la base: '+metaG+' t');
await hash(pa,'#inicio');
for(const r of ['hoy','7','30']){await pa.click(`[data-r="${r}"]`);await pa.waitForTimeout(1600);
  const m=await pa.evaluate(r=>{const t=hoy(),n=r==='hoy'?0:r==='7'?6:29,des=addDays(t,-n);const vs=__D.viajes.filter(v=>v.acopio_id==='A1'&&v.fecha>=des&&v.fecha<=t);
    const dias=r==='hoy'?1:new Set(vs.map(v=>v.fecha)).size,kg=vs.filter(v=>v.peso_salida_kg!=null).reduce((s,v)=>s+v.peso_entrada_kg-v.peso_salida_kg,0);
    const txt=Math.round(+document.querySelector('.hero .arc span .cnt').dataset.to)+' % '+document.querySelector('.hero .arc span').innerText.replace(/\n/g,' ').replace(/^\S+\s*%?\s*/,''),da=document.querySelector('.hero .arc circle.va').getAttribute('stroke-dasharray').split(' ').map(Number);
    return{dias,kg,txt,da}},r);
  const meta=450*m.dias,pct=m.kg/1000/meta,C=2*Math.PI*50;
  ok(m.txt.replace(/\s/g,'')===(Math.round(pct*100)+'%de'+meta.toLocaleString('es-CO')+'t').replace(/\s/g,'')&&Math.abs(m.da[0]-Math.min(1,pct)*C)<0.11,
    `Anillo ${r}: ${(m.kg/1000).toFixed(1)} t / (450 × ${m.dias} días = ${meta} t) = ${Math.round(pct*100)} %; pantalla "${m.txt}", arco ${m.da[0]} de ${C.toFixed(1)}${pct>1?' (lleno: pasa la meta)':''}`)}
await pa.click('[data-r="hoy"]');await pa.waitForTimeout(1500);await shot(pa,'A1_meta450_1280');

// 3. Crear y desactivar un usuario del acopio
await hash(pa,'#usuarios');await pa.waitForTimeout(600);
const nU0=await pa.evaluate(()=>__D.perfiles.length);
await pa.fill('#fU [name=nombre]','Operario Prueba Día3');await pa.fill('#fU [name=email]','operario.dia3@demo.co');
await pa.fill('#fU [name=clave]','Clave-Prueba-123');   // contraseña de juguete del simulador, no es real
await pa.selectOption('#fU [name=rol]','patio').catch(()=>{});await pa.click('#fU button');await pa.waitForTimeout(1200);
const nu=await pa.evaluate(()=>__D.perfiles.find(p=>p.email==='operario.dia3@demo.co'));
ok(nu&&nu.rol==='patio'&&nu.acopio_id==='A1'&&nu.activo!==false,'Usuario creado en el acopio con rol Patio ('+(nu?nu.rol+', acopio '+nu.acopio_id:'no')+'); total perfiles '+nU0+'→'+(nu?nU0+1:nU0));
const cortaClave=await pa.evaluate(async()=>{const f=document.querySelector('#fU');f.nombre.value='X';f.email.value='x@demo.co';f.clave.value='123';f.querySelector('button').click();await new Promise(r=>setTimeout(r,700));return{t:[...document.querySelectorAll('.toast')].map(t=>t.textContent).join('|'),existe:__D.perfiles.some(p=>p.email==='x@demo.co')}});
ok(!cortaClave.existe,'Contraseña de 3 letras rechazada: "'+cortaClave.t.slice(-60)+'"');
if(nu){await hash(pa,'#maestros');await hash(pa,'#usuarios');await pa.waitForTimeout(500);info('Botones Desactivar: '+(await pa.$$eval('[data-uact]',x=>x.map(b=>b.dataset.uact+':'+b.textContent))).join(',')+' · nuevo id '+nu.id);if(await pa.isVisible('#mbox [data-close]'))await pa.click('#mbox [data-close]');/* v2.11: Enviar acceso */await pa.click(`[data-uact="${nu.id}"]`);await pa.waitForTimeout(1200);info('Aviso: '+await toastTxt(pa));
  const st=await pa.evaluate(id=>({db:__D.perfiles.find(p=>p.id===id).activo,chip:[...document.querySelectorAll('.per')].find(e=>e.innerText.includes('Operario Prueba Día3'))?.querySelector('.st3').innerText}),nu.id);
  ok(st.db===false&&/Inactivo/.test(st.chip),'Usuario desactivado: en la base activo='+st.db+', en pantalla "'+st.chip+'"');
  ok(!(await pa.$('[data-uact="U1"]')),'El administrador no puede desactivarse a sí mismo (no hay botón en su fila)');
  await shot(pa,'A3_usuarios_1280')}

// 4. Datos: todas las secciones, incluida Hornos
await hash(pa,'#maestros');
const secs=await pa.$$eval('#view details > summary',x=>x.map(s=>s.textContent.trim().replace(/\s+/g,' ')));
info('Secciones de Datos (admin): '+secs.join(' · '));
const esperadas=['Proveedores','Minas','Vehículos','Tipos de carbón','Reglas','Pilas','Meta','Hornos'];
const faltan=esperadas.filter(e=>!secs.some(s=>s.toLowerCase().includes(e.toLowerCase())));
ok(!faltan.length,'Datos del administrador tiene las '+secs.length+' secciones, incluida Hornos'+(faltan.length?' — FALTAN: '+faltan.join(', '):''));
await pa.evaluate(()=>document.querySelectorAll('#view details').forEach(d=>d.open=false));await shot(pa,'A4_datos_admin_1280',true);
let S=await snap(pa);await pa.close();
{const pm=await page(390,'rol=admin',S);await hash(pm,'#maestros');await pm.evaluate(()=>document.querySelectorAll('#view details').forEach(d=>d.open=false));await shot(pm,'A4_datos_admin_390',true);await hash(pm,'#inicio');await shot(pm,'A2_meta450_390');await pm.close()}

/* ================= B) GERENTE ================= */
R.push('--- B) Gerente ---');
const pg=await page(1280,'rol=gerente',S);
const menuG=await pg.$$eval('#tabs a',x=>x.map(a=>a.textContent.trim()));info('Menú del gerente: '+menuG.join(','));
const FIL={pila:v=>!v.pila_id,lab:v=>!v.al,salida:v=>v.peso_salida_kg==null,rech:v=>v.al&&v.al.semaforo==='R',ok:v=>!(v.al&&v.al.semaforo==='R')&&v.pila_id&&v.al&&v.peso_salida_kg!=null};
for(const r of ['hoy','7','30']){
  await hash(pg,'#inicio');await pg.click(`[data-r="${r}"]`);await pg.waitForTimeout(1700);
  // Suma a mano en los datos crudos
  const M=await pg.evaluate(r=>{const t=hoy(),n=r==='hoy'?0:r==='7'?6:29,des=addDays(t,-n);
    const vs=__D.viajes.filter(v=>v.acopio_id==='A1'&&v.fecha>=des&&v.fecha<=t).map(v=>({...v,al:__D.analisis_lab.find(a=>a.viaje_id===v.id)}));
    const done=vs.filter(v=>v.peso_salida_kg!=null),neto=v=>v.peso_entrada_kg-v.peso_salida_kg;
    const val=done.filter(v=>v.al).reduce((s,v)=>{const b=neto(v)/1000*v.al.precio_ton;return s+b-b*Math.min(100,v.al.castigo_pct)/100},0);
    const rech=vs.filter(v=>v.al&&v.al.semaforo==='R');
    return{n:vs.length,kg:done.reduce((s,v)=>s+neto(v),0),val,nr:rech.length,kgr:rech.filter(v=>v.peso_salida_kg!=null).reduce((s,v)=>s+neto(v),0),vs}},r);
  const hero={t:Math.round(+(await pg.getAttribute('.hero .big .cnt','data-to')))/1000,v:Math.round(+(await pg.getAttribute('.hero .ln b .cnt','data-to')))};
  const kp=await pg.$$eval('.kp .k',x=>x.map(k=>{const c=k.querySelector('.cnt');return (c?Math.round(+c.dataset.to):'')+' '+k.querySelector('.t').innerText}));
  ok(Math.abs(hero.t-M.kg/1000)<0.0011,`${r}: toneladas netas pantalla ${hero.t} t = suma a mano ${(M.kg/1000).toFixed(1)} t`);
  ok(Math.abs(hero.v-M.val)<=1,`${r}: valor de compra pantalla $${hero.v.toLocaleString('es-CO')} = suma a mano $${Math.round(M.val).toLocaleString('es-CO')}`);
  ok(parseInt(kp[0])===M.n,`${r}: viajes pantalla "${kp[0]}" = ${M.n}`);
  ok(parseInt(kp[2])===M.nr&&kp[2].includes((M.kgr/1000).toLocaleString('es-CO',{minimumFractionDigits:1,maximumFractionDigits:1})),`${r}: rechazados "${kp[2]}" = ${M.nr} viajes, ${(M.kgr/1000).toFixed(1)} t`);
  // Recorrido por etapas: en cada etapa, los que pasaron + los que faltan = total de viajes
  const et=await pg.$$eval('.rec .st',x=>x.map(e=>e.getAttribute('aria-label')));
  const malas=et.slice(0,4).filter(a=>{const m=a.match(/: (\d+) de (\d+)(?:, faltan (\d+))?/);return!m||+m[1]+(+m[3]||0)!==+m[2]||+m[2]!==M.n});
  ok(et.length===6&&!malas.length,`${r}: recorrido, etapas 1 a 4 suman el total (${M.n}): ${et.slice(0,4).map(a=>a.replace(/^(.*?): /,'')).join(' · ')}`);
  info(`${r}: etapas 5 y 6: ${et.slice(4).join(' · ')}`);
  // Ficha ampliable "Viajes" con totales y filtros
  await pg.click('.kp .k[data-amp="viajes:todos"]');await pg.waitForTimeout(800);
  const sum=await pg.$$eval('#mbox .sum b',x=>x.map(b=>b.textContent));
  ok(num(sum[0])===M.n&&Math.abs(num(sum[1])-M.kg/1000)<0.051&&Math.abs(pesos(sum[2])-M.val)<=1,`${r}: ficha ampliada "Viajes": ${sum.join(' · ')}`);
  ok(!!(await pg.$('#mbox .volver')),`${r}: la ficha abre a pantalla completa con "Volver"`);
  if(r==='30'){await shot(pg,'B2_ficha_viajes_30_1280')}
  const btns=await pg.$$eval('#mbox [data-lf]',x=>x.map(b=>[b.dataset.lf,b.textContent.trim()]));
  for(const [k,t] of btns){if(k==='todos')continue;const esp=M.vs.filter(FIL[k]).length;
    await pg.click(`#mbox [data-lf="${k}"]`);await pg.waitForTimeout(400);const filas=await pg.$$eval('#mbox .lista > *',x=>x.length);
    ok(num(t)===esp&&filas===esp,`${r}: filtro "${t}" → ${filas} viajes en la lista, a mano ${esp}`)}
  const faltF=Object.keys(FIL).filter(k=>!btns.some(b=>b[0]===k)).map(k=>k+'='+M.vs.filter(FIL[k]).length);
  if(faltF.length)info(`${r}: filtros que no aparecen (la App los oculta si dan 0 o todos): ${faltF.join(', ')}`);
  await cerrarHoja(pg);
}
// Inventario del patio = saldo de Patio
await hash(pg,'#inicio');await pg.click('[data-r="hoy"]');await pg.waitForTimeout(1500);
const invG=await pg.$$eval('.pl > div',x=>x.map(d=>[d.querySelector('span').textContent,d.querySelector('b').textContent]));
const saldo=await pg.evaluate(()=>__D.pilas.filter(p=>p.acopio_id==='A1').map(p=>{const e=__D.viajes.filter(v=>v.pila_id===p.id&&v.peso_salida_kg!=null).reduce((s,v)=>s+v.peso_entrada_kg-v.peso_salida_kg,0),s=__D.salidas_pila.filter(x=>x.pila_id===p.id).reduce((a,x)=>a+x.kg,0);return[p.nombre,e-s,e,s]}));
const invOk=saldo.every(([n,kg])=>{const g=invG.find(x=>x[0]===n);return g&&Math.abs(num(g[1].split('/')[0])-kg/1000)<0.051});
ok(invOk,'Inventario del gerente = saldo (entradas − salidas): '+saldo.map(([n,kg,e,s])=>`${n} ${(kg/1000).toFixed(1)} t (${(e/1000).toFixed(1)} − ${(s/1000).toFixed(1)})`).join(' · '));
let patioTxt=null;if(menuG.includes('Patio')||true){await hash(pg,'#patio');if((await pg.textContent('h1'))==='Patio'){patioTxt=await pg.evaluate(()=>[...document.querySelectorAll('[data-tpila]')].map(b=>b.closest('.card,div')?.innerText.slice(0,80).replace(/\n/g,' ')));}}
info('El gerente '+(patioTxt?'entra a Patio':'no entra a Patio')+'; Patio usa el mismo saldo (vista pilas_saldo).');
await hash(pg,'#inicio');await pg.click('[data-amp="pilas"]');await pg.waitForTimeout(800);
const ampP=await pg.$$eval('#mbox .grow',x=>x.map(g=>[g.querySelector('.g1 b').textContent,g.querySelector('.g2').innerText.replace(/\n/g,' ')]));
const ampOk=saldo.every(([n,kg])=>{const g=ampP.find(x=>x[0]===n);const m=g&&g[1].match(/Saldo ([\d.,]+) t/);return m&&Math.abs(num(m[1])-kg/1000)<0.051});
ok(ampOk,'Ficha ampliada "Inventario por pila" = saldo: '+ampP.map(x=>x.join(': ')).join(' · '));
await shot(pg,'B3_inventario_ampliado_1280');await cerrarHoja(pg);
// Conciliación: liquidados + por liquidar
await pg.click('[data-r="30"]');await pg.waitForTimeout(1500);await shot(pg,'B1_gerente_30_1280',true);
const porLiqG=await pg.evaluate(()=>{const t=hoy(),des=addDays(t,-29),vs=__D.viajes.filter(v=>v.acopio_id==='A1'&&v.fecha>=des&&v.fecha<=t),al=v=>__D.analisis_lab.find(a=>a.viaje_id===v.id);
  const lbl=[...document.querySelectorAll('.rec .st')][4].getAttribute('aria-label'),falta=+((lbl.match(/faltan (\d+)/)||[0,0])[1]);
  const pl=vs.filter(v=>v.peso_salida_kg!=null&&al(v)&&!v.liquidacion_id&&(v.pila_id||al(v).semaforo==='R')).length;return{falta,pl,sinPila:falta-pl}});
ok(porLiqG.sinPila===0,`Recorrido "Liquidados: faltan ${porLiqG.falta}" = viajes que Pagos puede liquidar (${porLiqG.pl}); diferencia ${porLiqG.sinPila} (con salida y análisis pero sin pila)`);
await pg.close();
{const pm=await page(390,'rol=gerente',S);await pm.click('[data-r="7"]');await pm.waitForTimeout(1500);await shot(pm,'B1_gerente_7_390',true);await pm.click('.kp .k[data-amp="viajes:rechazados"]');await pm.waitForTimeout(800);await shot(pm,'B2_rechazados_390');await pm.close()}

/* ================= C) HORNOS ================= */
R.push('--- C) Hornos ---');
const ph=await page(1280,'rol=admin',S);await hash(ph,'#hornos');
const c0=await ph.evaluate(()=>__D.cargues_horno.map(c=>c.id));
let libres=await ph.$$eval('[data-cargar]',x=>x.map(b=>b.dataset.cargar));
// Si la demo dejó menos de 3 hornos libres, el administrador registra hornos nuevos en Datos (también es parte de la prueba)
for(let k=9;libres.length<3;k++){await hash(ph,'#maestros');await ph.evaluate(()=>{const d=document.querySelector('#fx-hornos');if(d)d.open=true});await ph.fill('#fHorno [name=nombre]','Batería '+k);await ph.fill('#fHorno [name=cap]','120');await ph.click('#fHorno button');await ph.waitForTimeout(900);
  info('Horno nuevo en Datos: '+await toastTxt(ph));await hash(ph,'#hornos');libres=await ph.$$eval('[data-cargar]',x=>x.map(b=>b.dataset.cargar))}info('Hornos libres: '+libres.length+' de 8; cargues que ya había (demo): '+c0.length);
const pilas=await ph.evaluate(()=>Object.fromEntries(__D.pilas.filter(p=>p.acopio_id==='A1').map(p=>[p.tipo_id,p.id])));
const MEZ=[{MV:40,AV:30},{MV:25,AV:35},{AV:20,MV:45}],INI=[54,53,52];
const nuevos=[];
for(let i=0;i<3;i++){const h=libres[i];await ph.click(`[data-cargar="${h}"]`);await ph.waitForTimeout(400);
  await ph.evaluate(h=>{document.getElementById('cgF').value=tsLocal(new Date(Date.now()-h*36e5))},INI[i]);await ph.fill('#cgH','8.5');
  for(const[t,v]of Object.entries(MEZ[i]))await ph.fill(`#fCargue [name="p_${pilas[t]}"]`,String(v));
  await ph.dispatchEvent('#fCargue .mx input','input');await ph.waitForTimeout(150);const tot=await ph.textContent('#cgTot');
  if(i===0)await shot(ph,'C1_cargue_mezcla_1280');
  await ph.click('#fCargue button.pri');await ph.waitForTimeout(900);const tc=await toastTxt(ph);
  const c=await ph.evaluate(([h,c0])=>__D.cargues_horno.find(c=>c.horno_id===h&&!c0.includes(c.id)),[h,c0]);nuevos.push(c);
  const esp=Object.values(MEZ[i]).reduce((a,b)=>a+b,0)*1000;info('Saldos antes del cargue '+(i+1)+': '+JSON.stringify(await ph.evaluate(()=>__D.pilas.filter(p=>p.acopio_id==='A1').map(p=>p.tipo_id+' '+((__D.viajes.filter(v=>v.pila_id===p.id&&v.peso_salida_kg!=null).reduce((s,v)=>s+v.peso_entrada_kg-v.peso_salida_kg,0)-__D.salidas_pila.filter(x=>x.pila_id===p.id).reduce((a,x)=>a+x.kg,0))/1000).toFixed(1)))));
  ok(c&&c.carbon_kg===esp,`Cargue ${i+1} (${c?c.numero:'?'}): mezcla ${Object.entries(MEZ[i]).map(([t,v])=>t+' '+v+' t').join(' + ')} = ${esp/1000} t; pantalla "${tot.trim()}", carbón guardado ${c?c.carbon_kg/1000:'-'} t`);if(!c){info('Aviso: '+tc);await cerrarHoja(ph)}}
// Cargar un horno ocupado: no hay botón; y la base lo rechaza
ok(!(await ph.$(`[data-cargar="${libres[0]}"]`)),'Un horno ocupado no muestra "Cargar horno"');
const dup=await ph.evaluate(async h=>{const r=await window.supabase.createClient().from('cargues_horno').insert({acopio_id:'A1',horno_id:h,inicio:new Date().toISOString()});return r.error&&r.error.message},libres[0]);
ok(!!dup,'Cargar un horno ocupado por la API: rechazado ("'+(dup||'').slice(0,70)+'")');
// Agregar carbón con hora ANTERIOR a la hora de cargue: no se permite (v2.9)
await ph.click(`[data-agregar="${nuevos[0].id}"]`);await ph.waitForTimeout(400);
await ph.evaluate(()=>{document.getElementById('cgF').value=tsLocal(new Date(Date.now()-60*36e5))});
await ph.fill(`#fCargue [name="p_${pilas.AV}"]`,'5');await ph.click('#fCargue button.pri');await ph.waitForTimeout(700);
{const t=await toastTxt(ph),kg=await ph.evaluate(id=>__D.cargues_horno.find(c=>c.id===id).carbon_kg,nuevos[0].id);ok(kg===70000&&/antes de la hora de cargue/.test(t),'Agregar carbón con hora anterior al cargue: rechazado ("'+t.slice(-60)+'"), sigue en '+kg/1000+' t')}
await cerrarHoja(ph);
// Agregar carbón al cargue 1: +10 t de AV
await ph.click(`[data-agregar="${nuevos[0].id}"]`);await ph.waitForTimeout(400);
await ph.evaluate(()=>{document.getElementById('cgF').value=tsLocal(new Date(Date.now()-53.5*36e5))});
await ph.fill(`#fCargue [name="p_${pilas.AV}"]`,'10');await ph.dispatchEvent('#fCargue .mx input','input');
await ph.click('#fCargue button.pri');await ph.waitForTimeout(900);
nuevos[0]=await ph.evaluate(id=>__D.cargues_horno.find(c=>c.id===id),nuevos[0].id);
ok(nuevos[0].carbon_kg===80000,'Agregar carbón: cargue 1 pasa de 70 a '+nuevos[0].carbon_kg/1000+' t');
// Exceso de capacidad: 120 t de horno, intento de llegar a 130 t
await ph.click(`[data-agregar="${nuevos[0].id}"]`);await ph.waitForTimeout(400);await ph.fill(`#fCargue [name="p_${pilas.MV}"]`,'50');await ph.dispatchEvent('#fCargue .mx input','input');await ph.waitForTimeout(150);
const avisoCap=await ph.textContent('#cgTot');await ph.click('#fCargue button.pri');await ph.waitForTimeout(700);
const kgTras=await ph.evaluate(id=>__D.cargues_horno.find(c=>c.id===id).carbon_kg,nuevos[0].id);
ok(/No cabe/.test(avisoCap)&&kgTras===80000,`Pasar la capacidad (80 + 50 > 120 t): aviso "${avisoCap.trim()}" y no se guarda (${kgTras/1000} t)`);await cerrarHoja(ph);
// Deshornar ANTES del cargue: no se permite
await ph.click(`[data-deshornar="${nuevos[2].id}"]`);await ph.waitForTimeout(800);
await ph.evaluate(()=>{document.getElementById('dF').value=tsLocal(new Date(Date.now()-60*36e5))});await ph.fill('#dQ','40');await ph.click('#fDesh button.pri');await ph.waitForTimeout(600);
const tAntes=await toastTxt(ph),finAntes=await ph.evaluate(id=>__D.cargues_horno.find(c=>c.id===id).fin,nuevos[2].id);
ok(!finAntes&&/después del cargue/.test(tAntes),'Deshornar antes de la hora de cargue: rechazado ("'+tAntes.slice(-45)+'")');await cerrarHoja(ph);
// Deshornar el cargue 1 ANTES del último carbón agregado (cargado a las -54 h, agregado a las -53,5 h): no se permite (v2.9)
await ph.click(`[data-deshornar="${nuevos[0].id}"]`);await ph.waitForTimeout(800);
await ph.evaluate(()=>{document.getElementById('dF').value=tsLocal(new Date(Date.now()-53.75*36e5))});await ph.fill('#dQ','40');await ph.click('#fDesh button.pri');await ph.waitForTimeout(600);
{const t=await toastTxt(ph),fin=await ph.evaluate(id=>__D.cargues_horno.find(c=>c.id===id).fin,nuevos[0].id);ok(!fin&&/último carbón/.test(t),'Deshornar antes del último carbón agregado: rechazado ("'+t.slice(-70)+'")')}
await cerrarHoja(ph);
// Deshornar cargues 1 y 2 como ADMIN, con coque y calidad
const DES=[{h:5,coque:57.6,cen:12.1,mv:1.1,az:.71,hum:3.2,csr:62.5,cri:27.1},{h:4,coque:42,cen:11.4,mv:.9,az:.66,hum:2.8,csr:60,cri:29}];
for(let i=0;i<2;i++){const d=DES[i];await ph.click(`[data-deshornar="${nuevos[i].id}"]`);await ph.waitForTimeout(800);
  if(i===0){await ph.evaluate(()=>{});const kv=await ph.textContent('#mbox .kv').catch(()=>'');info('Deshorne 1, mezcla cargada: '+kv.replace(/\s+/g,' ').trim())}
  await ph.evaluate(h=>{document.getElementById('dF').value=tsLocal(new Date(Date.now()-h*36e5))},d.h);await ph.fill('#dQ',String(d.coque));
  for(const k of ['cen','mv','az','hum','csr','cri'])await ph.fill('#dq_'+k,String(d[k]));if(i===0)await shot(ph,'C2_deshorne_1280');
  await ph.click('#fDesh button.pri');await ph.waitForTimeout(900);
  const c=await ph.evaluate(id=>__D.cargues_horno.find(c=>c.id===id),nuevos[i].id);
  ok(c.fin&&c.coque_kg===Math.round(d.coque*1000)&&+c.coque_csr===d.csr&&+c.coque_cenizas===d.cen,`Deshorne ${i+1} (admin): coque ${c.coque_kg/1000} t de ${c.carbon_kg/1000} t = ${(c.coque_kg/c.carbon_kg*100).toFixed(1)} %, CSR ${c.coque_csr}, cenizas ${c.coque_cenizas} %`)}
S=await snap(ph);await ph.close();
// Como PATIO: deshornar el cargue 3 y ver que no puede anular
const pp=await page(390,'rol=patio',S);await hash(pp,'#hornos');
ok((await pp.textContent('h1'))==='Hornos','Patio entra a Hornos');
const d3=await pp.$(`[data-deshornar="${nuevos[2].id}"]`);ok(!!d3,'Patio ve "Deshornar" en el cargue 3');
if(d3){await d3.click();await pp.waitForTimeout(800);await pp.evaluate(()=>{document.getElementById('dF').value=tsLocal(new Date(Date.now()-3*36e5))});await pp.fill('#dQ','48.1');await pp.fill('#dq_csr','63');await pp.fill('#dq_cen','11.9');
  await pp.click('#fDesh button.pri');await pp.waitForTimeout(900)}
const c3=await pp.evaluate(id=>__D.cargues_horno.find(c=>c.id===id),nuevos[2].id);
ok(c3.fin&&c3.coque_kg===48100,`Deshorne 3 (patio): coque ${c3.coque_kg/1000} t de ${c3.carbon_kg/1000} t = ${(c3.coque_kg/c3.carbon_kg*100).toFixed(1)} %`);
await hash(pp,'#hornos');await pp.waitForTimeout(500);await shot(pp,'C3_hornos_patio_390',true);
// Rendimiento y tiempo medio = cálculo a mano con todos los cargues deshornados de 30 días
const kpi=await pp.$$eval('.kp .k .v',x=>x.map(v=>{const c=v.querySelector('.cnt');return c?(c.dataset.f==='pct'?Math.round(+c.dataset.to)+' %':(+c.dataset.to/1000).toLocaleString('es-CO',{minimumFractionDigits:1,maximumFractionDigits:1})+' t'):v.textContent.trim()}));
const man=await pp.evaluate(()=>{const des=addDays(hoy(),-30),cs=__D.cargues_horno.filter(c=>c.acopio_id==='A1'&&(enBog(c.inicio).slice(0,10)>=des||!c.fin));const cer=cs.filter(c=>c.fin&&c.coque_kg);
  const kc=cer.reduce((s,c)=>s+c.carbon_kg,0),kq=cer.reduce((s,c)=>s+c.coque_kg,0),hrs=cer.reduce((s,c)=>s+(new Date(c.fin)-new Date(c.inicio))/36e5,0)/cer.length;
  return{n:cer.length,carg:cs.reduce((s,c)=>s+c.carbon_kg,0),kq,ren:kq/kc*100,hrs}});
ok(Math.abs(num(kpi[1])-man.kq/1000)<0.051&&num(kpi[2])===Math.round(man.ren),`Rendimiento: ${man.n} deshornes, coque ${(man.kq/1000).toFixed(1)} t; pantalla ${kpi[2]}, a mano ${man.ren.toFixed(2)} %`);
const hh=Math.floor(man.hrs),mm=Math.round((man.hrs-hh)*60);
ok(kpi[3].replace(/\s/g,'')===(hh+'h'+(mm?String(mm).padStart(2,'0')+'min':'')),`Tiempo medio de coquización: pantalla "${kpi[3]}", a mano ${man.hrs.toFixed(2)} h`);
ok(Math.abs(num(kpi[0])-man.carg/1000)<0.051,`Carbón cargado 30 días: pantalla ${kpi[0]}, a mano ${(man.carg/1000).toFixed(1)} t`);
// Anular una salida de un cargue deshornado: ni botón (patio no anula) ni por la API
await hash(pp,'#patio');info('Patio ve botones Anular: '+(await pp.$$('[data-anular]')).length+' (solo admin y gerente anulan)');
const salD=await pp.evaluate(id=>__D.salidas_pila.find(s=>s.cargue_id===id).id,nuevos[0].id);
const an=await pp.evaluate(async id=>{const r=await window.supabase.createClient().from('salidas_pila').delete().eq('id',id);return{e:r.error&&r.error.message,sigue:__D.salidas_pila.some(s=>s.id===id)}},salD);
ok(an.e&&an.sigue,'Anular salida de un cargue deshornado por la API: rechazado ("'+(an.e||'').slice(0,50)+'"), la salida sigue');
S=await snap(pp);await pp.close();
// Admin: sin botón Anular en salidas de cargues deshornados; Origen de cada cargue
const po=await page(1280,'rol=admin',S);await hash(po,'#patio');
const anBtn=await po.evaluate(ids=>ids.map(id=>__D.salidas_pila.filter(s=>s.cargue_id===id).some(s=>document.querySelector(`[data-anular="${s.id}"]`))),nuevos.map(c=>c.id));
ok(anBtn.every(x=>!x),'Admin: las salidas de los 3 cargues deshornados no tienen botón "Anular"');
await hash(po,'#hornos');
for(let i=0;i<3;i++){const c=nuevos[i];
  const raw=await po.evaluate(id=>{const ss=__D.salidas_pila.filter(s=>s.cargue_id===id).map(s=>s.id),o=__D.salidas_origen.filter(x=>ss.includes(x.salida_id)),g=k=>{const m={};o.forEach(x=>{const v=__D.viajes.find(v=>v.id===x.viaje_id);m[v[k]]=(m[v[k]]||0)+x.kg});return m};
    return{kg:o.reduce((s,x)=>s+x.kg,0),car:__D.cargues_horno.find(c=>c.id===id).carbon_kg,viajes:new Set(o.map(x=>x.viaje_id)).size,prov:g('proveedor_id'),mina:g('mina_id')}},c.id);
  const sp=Object.values(raw.prov).reduce((a,b)=>a+b,0),sm=Object.values(raw.mina).reduce((a,b)=>a+b,0);
  ok(raw.kg===raw.car&&sp===raw.car&&sm===raw.car,`Origen cargue ${i+1}: ${raw.viajes} viajes, ${Object.keys(raw.prov).length} proveedores, ${Object.keys(raw.mina).length} minas; suma viajes ${raw.kg} kg = proveedores ${sp} = minas ${sm} = carbón cargado ${raw.car} kg`);
  await po.click(`table [data-tcar="${c.id}"]`);await po.waitForTimeout(900);
  const ui=await po.evaluate(()=>{const k=[...document.querySelectorAll('#mbox .kp .k .v')].map(v=>v.textContent);const cards=[...document.querySelectorAll('#mbox .card')];const sumC=t=>{const cd=cards.find(c=>c.querySelector('h3')?.textContent.startsWith(t));return cd?[...cd.querySelectorAll('.pbars > div > b')].map(b=>b.childNodes[0].textContent):[]};
    const tb=[...document.querySelectorAll('#mbox table tbody tr td:last-child')].map(td=>td.textContent);return{k,prov:sumC('Por proveedor'),mina:sumC('Por mina'),tb}});
  const s=a=>a.reduce((x,y)=>x+num(y),0);
  ok(Math.abs(num(ui.k[0])-raw.car/1000)<0.051&&+ui.k[1]===raw.viajes&&(ui.tb.length<+ui.k[1]||Math.abs(s(ui.tb)-raw.car/1000)<0.05*ui.tb.length+0.05)&&Math.abs(s(ui.prov)-raw.car/1000)<0.2&&Math.abs(s(ui.mina)-raw.car/1000)<0.2,
    `Pantalla Origen cargue ${i+1}: ${ui.k[0]}, ${ui.k[1]} viajes, ${ui.k[2]} proveedores, ${ui.k[3]} minas; suma de filas: viajes ${s(ui.tb).toFixed(1)} t, proveedores ${s(ui.prov).toFixed(1)} t, minas ${s(ui.mina).toFixed(1)} t`);
  if(i===1)await shot(po,'C4_origen_cargue_1280');await cerrarHoja(po)}
await hash(po,'#hornos');await shot(po,'C3_hornos_admin_1280',true);await po.close();

await b.close();console.log(R.join('\n'));console.log('\nREVISIONES:',R.filter(x=>/^(OK|FALLA)/.test(x)).length,'· FALLAS:',fallas.length);console.log('ERRORES:',errs.length?errs.join('\n'):'ninguno');
