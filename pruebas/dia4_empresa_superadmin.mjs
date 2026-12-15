// Día 4 del plan de pruebas: A) roles de EMPRESA (admin_empresa y gerente_empresa) y B) SUPERADMIN, con el simulador.
// Uso: cd /home/claude/tools && node dia4_empresa_superadmin.mjs   (capturas en /home/claude/shots/dia4)
// Necesita logo_prueba.png en /home/claude/tools (cualquier PNG sirve).
import {chromium} from 'playwright';import fs from 'fs';
const EXE=process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',SRC=process.env.APPDIR||'/home/claude/acopio-carbon',OUT='/home/claude/shots/dia4/';fs.mkdirSync(OUT,{recursive:true});
// Copia de la App con una "ventana" de solo lectura a sus variables internas (app.js las guarda dentro de un bloque { }).
const TMP='/home/claude/tools/app_dia4/';fs.mkdirSync(TMP,{recursive:true});fs.copyFileSync(SRC+'/index.html',TMP+'index.html');
fs.writeFileSync(TMP+'app.js',fs.readFileSync(SRC+'/app.js','utf8').replace(/iniciarSesion\(\);\s*\}\s*$/,"window.__app={get AC(){return AC},get DB(){return DB},get demo(){return demoCorriendo},vistaActual,enRango,cerrar};iniciarSesion();\n}"));
const APP='file://'+TMP+'index.html';
const mock=fs.readFileSync('/home/claude/tools/mock-supabase.js','utf8').replace("const sesion=","window.__D=D;const sesion=");
const qr=fs.readFileSync('/home/claude/tools/node_modules/qrcode-generator/dist/qrcode.js','utf8');
// Logo de prueba: el archivo si existe; si no, un PNG pequeño hecho aquí (antes la prueba fallaba en una sesión nueva sin el archivo)
const LOGO=fs.existsSync('/home/claude/tools/logo_prueba.png')?fs.readFileSync('/home/claude/tools/logo_prueba.png'):Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64');
const b=await chromium.launch({executablePath:EXE});const errs=[],R=[],fallas=[];
const ok=(c,t)=>{R.push((c?'OK   ':'FALLA')+' '+t);if(!c)fallas.push(t)};const info=t=>R.push('     '+t);
async function page(w,q){const p=await b.newPage({viewport:{width:w,height:w<500?844:860},deviceScaleFactor:w<500?2:1});
  p.on('pageerror',e=>errs.push(q+' '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/fonts|ERR_|net::/.test(m.text()))errs.push(q+' console '+m.text())});
  await p.addInitScript(()=>{const pad=n=>String(n).padStart(2,'0'),ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());const BOG=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit'});
    window.hoy=()=>BOG.format(new Date());window.addDays=(s,n)=>{const [y,m,d]=s.split('-').map(Number);return ymd(new Date(y,m-1,d+n))}});
  await p.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());
  await p.route(/supabase-js/,r=>r.fulfill({body:mock,contentType:'text/javascript'}));await p.route(/qrcode/,r=>r.fulfill({body:qr,contentType:'text/javascript'}));
  await p.goto(APP+'?'+q);await p.waitForTimeout(2500);await esperaDemo(p);return p}
const esperaDemo=async p=>{for(let i=0;i<60;i++){if(!(await p.evaluate(()=>window.__app&&__app.demo)))break;await p.waitForTimeout(500)}await p.waitForTimeout(300)};
const hash=async(p,h)=>{await p.evaluate(h=>location.hash=h,h);await p.waitForTimeout(900)};
const shot=async(p,n,full=false)=>{await p.evaluate(()=>document.querySelectorAll('.toast').forEach(t=>t.remove()));return p.screenshot({path:OUT+n+'.png',fullPage:full})};
const toastTxt=p=>p.$$eval('.toast',x=>x.map(t=>t.textContent).join(' | ')).catch(()=>'');
const num=s=>parseFloat(String(s).replace(/[^\d,.-]/g,'').replace(/\./g,'').replace(',','.'));
const pesos=t=>+String(t).replace(/[^\d-]/g,'');
const menu=p=>p.$$eval('#tabs a',x=>x.map(a=>a.textContent.trim()));
const cambiarAcopio=async(p,id)=>{await p.selectOption('#selAcopio',id);await p.waitForTimeout(1500);await esperaDemo(p)};
process.on('uncaughtException',e=>{console.log(R.join('\n'));console.log('EXCEPCIÓN',e);process.exit(1)});process.on('unhandledRejection',e=>{console.log(R.join('\n'));console.log('EXCEPCIÓN',e);process.exit(1)});
// Suma "a mano" con los datos crudos del simulador (igual que lo haría alguien con la base en Excel)
const aMano=(p,ac,r)=>p.evaluate(([ac,r])=>{const t=hoy(),des=r==='hoy'?t:addDays(t,r==='7'?-6:-29);const vs=__D.viajes.filter(v=>v.acopio_id===ac&&v.fecha>=des&&v.fecha<=t);
  let kg=0,val=0,rech=0;vs.forEach(v=>{const l=__D.analisis_lab.find(a=>a.viaje_id===v.id),n=v.peso_salida_kg!=null?v.peso_entrada_kg-v.peso_salida_kg:0;kg+=n;if(l&&l.semaforo==='R')rech++;
    if(l&&n){const pr=l.precio_ton!=null?+l.precio_ton:+__D.especificaciones.find(e=>e.acopio_id===ac&&e.tipo_id===l.tipo_real).precio_ton;val+=n/1000*pr*(1-Math.min(100,+l.castigo_pct)/100)}});
  return{n:vs.length,kg,val:Math.round(val),rech}},[ac,r]);

/* ================= A) ADMINISTRADOR DE LA EMPRESA ================= */
R.push('--- A) Administrador de la empresa ---');
const pe=await page(1280,'rol=admin_empresa&tasco=1');
ok((await menu(pe)).join(',')==='Empresa,Datos,Gerente,Pagos,Báscula,Laboratorio,Patio,Hornos,Usuarios','Menú admin_empresa: '+(await menu(pe)).join(', '));
const ops=await pe.$$eval('#selAcopio option',x=>x.map(o=>o.value+':'+o.textContent));ok(ops.length===2,'Selector de acopio con 2 acopios: '+ops.map(o=>o.split(':')[1]).join(' | '));
// Cambiar de acopio: Tasco (A2). La demo llena sus 30 días al entrar.
await cambiarAcopio(pe,'A2');
const enA2=await pe.evaluate(()=>({ac:__app.AC&&__app.AC.id,sel:document.querySelector('#selAcopio').value,ls:localStorage.getItem('acopio_sel_U1'),n:__app.DB.viajes.length,prov:__app.DB.proveedores.length}));
ok(enA2.ac==='A2'&&enA2.sel==='A2'&&enA2.ls==='A2','Cambiar de acopio: queda en Tasco (pantalla, selector y recordado para la próxima vez)');
ok(enA2.n>0,'Tasco tiene sus propios datos ('+enA2.n+' viajes en 30 días, '+enA2.prov+' proveedores); no muestra los de Samacá');
const cruce=await pe.evaluate(()=>__app.DB.viajes.filter(v=>!v.id.startsWith('TAS01')).length);ok(cruce===0,'Estando en Tasco no aparece ningún viaje de Samacá ('+cruce+')');
// Consolidado = suma de cada acopio en Gerente
const G={};
for(const ac of ['A1','A2']){await cambiarAcopio(pe,ac);await hash(pe,'#inicio');G[ac]={};
  for(const r of ['hoy','7','30']){await pe.click(`[data-r="${r}"]`);await pe.waitForTimeout(700);
    G[ac][r]=await pe.evaluate(()=>{const g=k=>{const e=document.querySelector('.hero .cnt[data-f="'+k+'"]');return e?+e.dataset.to:0};return{kg:g('t1'),val:Math.round(g('cop')),n:__app.DB.viajes.filter(__app.enRango).length,rech:__app.DB.viajes.filter(__app.enRango).filter(v=>v.lab&&v.lab.sem==='R').length}})}}
await hash(pe,'#empresa');
for(const r of ['hoy','7','30']){await pe.click(`[data-er="${r}"]`);await pe.waitForTimeout(1200);
  const E=await pe.evaluate(()=>{const rows=[...document.querySelectorAll('#view table tbody tr')].map(tr=>[...tr.children].map(td=>td.innerText.trim()));return{rows,h1:document.querySelector('#view h1').innerText,tot:+document.querySelector('.kpi.hero .cnt').dataset.to}});
  const fila=ac=>E.rows.find(x=>x[1]===(ac==='A1'?'SAM01':'TAS01'));
  let sumKg=0,sumN=0;
  for(const ac of ['A1','A2']){const f=fila(ac),m=await aMano(pe,ac,r),g=G[ac][r];const kgE=Math.round(num(f[3])*1000)/1000,n=+f[2],val=pesos(f[6]),rech=+f[5];sumKg+=num(f[3]);sumN+=n;
    ok(n===g.n&&n===m.n,`Empresa ${r}: ${f[0]} viajes ${n} = Gerente ${g.n} = a mano ${m.n}`);
    ok(Math.abs(kgE-Math.round(g.kg/100)/10)<0.051&&Math.abs(g.kg-m.kg)<1,`Empresa ${r}: ${f[0]} toneladas ${f[3]} = Gerente ${(g.kg/1000).toFixed(1)} t = a mano ${(m.kg/1000).toFixed(1)} t`);
    ok(Math.abs(val-g.val)<=1&&Math.abs(val-m.val)<=1,`Empresa ${r}: ${f[0]} valor ${f[6]} = Gerente $${g.val.toLocaleString('es-CO')} = a mano $${m.val.toLocaleString('es-CO')}`);
    ok(rech===m.rech&&rech===g.rech,`Empresa ${r}: ${f[0]} rechazos ${rech} = Gerente ${g.rech} = a mano ${m.rech}`)}
  const totG=G.A1[r].kg+G.A2[r].kg;ok(Math.abs(E.tot-totG)<1,`Empresa ${r}: total ${(E.tot/1000).toFixed(1)} t = Samacá + Tasco en Gerente ${(totG/1000).toFixed(1)} t (encabezado: "${E.h1}")`);
  if(r==='30'){await shot(pe,'A_empresa_30d_1280');}}
// "Abrir" un acopio desde la tabla
await pe.click('[data-entrar="A2"]');await pe.waitForTimeout(1500);await esperaDemo(pe);
ok(await pe.evaluate(()=>__app.AC.id==='A2'&&location.hash==='#inicio'),'Botón "Abrir" de la tabla entra al Gerente de Tasco');
// Marca: logo y las 3 plantillas
await hash(pe,'#maestros');
ok(!!(await pe.$('#inLogo')),'Datos muestra la sección Marca al administrador de la empresa');
if(LOGO){await pe.setInputFiles('#inLogo',{name:'logo.png',mimeType:'image/png',buffer:LOGO});await pe.waitForTimeout(800)}
for(const t of ['oscura','gris','clara']){await pe.check(`input[name=tema][value=${t}]`);await pe.waitForTimeout(200);await pe.click('#guardarMarca');await pe.waitForTimeout(700);
  const s=await pe.evaluate(()=>({tema:__D.empresas[0].tema,logo:(__D.empresas[0].logo||'').slice(0,22),theme:document.documentElement.dataset.theme,img:!!document.querySelector('#logoBox img'),toast:[...document.querySelectorAll('.toast')].map(x=>x.textContent).join()}));
  ok(s.tema===t&&s.theme===t&&s.img&&/^data:image/.test(s.logo),`Plantilla ${t}: guardada en la base (${s.tema}), aplicada en pantalla y logo en la cabecera (${s.toast})`)}
// La marca es de la empresa: al volver a Samacá se conserva
await pe.check('input[name=tema][value=oscura]');await pe.click('#guardarMarca');await pe.waitForTimeout(600);
await cambiarAcopio(pe,'A1');ok(await pe.evaluate(()=>document.documentElement.dataset.theme==='oscura'&&!!document.querySelector('#logoBox img')),'Al cambiar a Samacá sigue la plantilla Oscura y el logo (la marca es de toda la empresa)');
await pe.check('input[name=tema][value=gris]').catch(()=>{});
// Vista previa sin guardar: al salir de Datos, ¿vuelve a la guardada?
await hash(pe,'#maestros');await pe.check('input[name=tema][value=clara]');await pe.waitForTimeout(200);await hash(pe,'#inicio');
const prev=await pe.evaluate(()=>({pantalla:document.documentElement.dataset.theme,base:__D.empresas[0].tema}));
ok(prev.pantalla===prev.base,`Vista previa sin guardar: al salir de Datos la pantalla vuelve a la plantilla guardada (pantalla ${prev.pantalla}, base ${prev.base})`);
// Usuarios: uno de empresa y uno de acopio
await hash(pe,'#usuarios');
const opRol=await pe.$$eval('#fU select[name=rol] option',x=>x.map(o=>o.value));ok(opRol.includes('gerente_empresa')&&opRol.includes('admin_empresa')&&opRol.includes('laboratorio'),'Agregar usuario ofrece roles de acopio y de empresa: '+opRol.join(', '));
const nU0=await pe.evaluate(()=>__D.perfiles.length);
await pe.fill('#fU [name=nombre]','Gerente Empresa Día4');await pe.fill('#fU [name=email]','gerente.emp@prueba.co');await pe.fill('#fU [name=clave]','Clave-Dia4-1');await pe.selectOption('#fU [name=rol]','gerente_empresa');await pe.click('#fU button');await pe.waitForTimeout(1200);if(await pe.isVisible('#mbox [data-close]'))await pe.click('#mbox [data-close]');/* v2.11: al crear se abre "Enviar acceso" */
await pe.fill('#fU [name=nombre]','Laboratorista Día4');await pe.fill('#fU [name=email]','lab.dia4@prueba.co');await pe.fill('#fU [name=clave]','Clave-Dia4-2');await pe.selectOption('#fU [name=rol]','laboratorio');await pe.click('#fU button');await pe.waitForTimeout(1200);if(await pe.isVisible('#mbox [data-close]'))await pe.click('#mbox [data-close]');/* v2.11: al crear se abre "Enviar acceso" */
const nus=await pe.evaluate(()=>__D.perfiles.slice(-2).map(u=>({n:u.nombre,rol:u.rol,ac:u.acopio_id,emp:u.empresa_id,act:u.activo})));
ok(nus.length===2&&nus[0].rol==='gerente_empresa'&&nus[0].emp==='E1'&&!nus[0].ac,'Usuario de empresa creado: '+JSON.stringify(nus[0]));
ok(nus[1].rol==='laboratorio'&&nus[1].ac==='A1'&&!nus[1].emp,'Usuario de acopio creado en Samacá: '+JSON.stringify(nus[1]));
const enPant=await pe.evaluate(()=>document.querySelector('#view').innerText);ok(/Gerente Empresa Día4/.test(enPant)&&/Laboratorista Día4/.test(enPant),'Los 2 usuarios nuevos aparecen en la lista (empresa y acopio)');
await shot(pe,'A_usuarios_admin_empresa_1280',true);
// 390 px de Empresa en las 3 plantillas
for(const t of ['oscura','gris','clara']){const m=await page(390,'rol=admin_empresa&tema='+t);await hash(m,'#empresa');await m.click('[data-er="30"]');await m.waitForTimeout(1200);await shot(m,'A_empresa_390_'+t,true);
  const ov=await m.evaluate(()=>document.documentElement.scrollWidth-innerWidth);ok(ov<=0,`Empresa a 390 px (${t}): sin desborde horizontal (${ov} px de más)`);await m.close()}

/* ================= A2) GERENTE DE LA EMPRESA ================= */
R.push('--- A2) Gerente de la empresa ---');
const pg=await page(1280,'rol=gerente_empresa');const mg=await menu(pg);
ok(!mg.some(x=>['Báscula','Laboratorio','Patio'].includes(x)),'Menú gerente_empresa sin Báscula, Laboratorio ni Patio: '+mg.join(', '));
for(const h of ['bascula','laboratorio','patio']){await hash(pg,'#'+h);const v=await pg.evaluate(()=>({k:__app.vistaActual(),h1:(document.querySelector('#view h1')||{}).innerText||'',bas:!!document.querySelector('#peso'),lab:!!document.querySelector('#fL'),pat:!!document.querySelector('[data-sal]')}));
  ok(v.k!==h&&!v.bas&&!v.lab&&!v.pat,`Escribiendo #${h} a mano: no abre esa pantalla (muestra "${v.k}")`)}
await hash(pg,'#empresa');await pg.click('[data-er="30"]');await pg.waitForTimeout(1200);
const eg=await pg.evaluate(()=>+document.querySelector('.kpi.hero .cnt').dataset.to);info('Consolidado de 30 días visto por gerente_empresa: '+(eg/1000).toFixed(1)+' t');
await hash(pg,'#maestros');ok(!(await pg.$('#inLogo')),'Gerente de la empresa no ve la sección Marca (no cambia logo ni plantilla)');
await hash(pg,'#usuarios');ok(!(await pg.$('#fU'))&&(await pg.$$eval('[data-urol]',x=>x.every(s=>s.disabled))),'Gerente de la empresa ve los usuarios pero no puede crear ni cambiar roles');
ok(!(await pg.$('[data-uact]')),'Gerente de la empresa no puede activar ni desactivar usuarios');
await hash(pg,'#hornos');const hg=await pg.evaluate(()=>({k:__app.vistaActual(),btn:[...document.querySelectorAll('#view button')].map(b=>b.textContent.trim()).filter(t=>/Cargar|Deshornar|Agregar/.test(t)).length}));ok(hg.k==='hornos'&&hg.btn===0,'Gerente de la empresa ve Hornos solo para consultar: '+hg.btn+' botones de cargar/agregar/deshornar (decisión de Carlos, v2.10)');
await shot(pg,'A2_gerente_empresa_hornos_1280');
await pg.close();

/* ================= B) SUPERADMIN ================= */
R.push('--- B) Superadministrador ---');
const ps=await page(1280,'rol=superadmin');
await hash(ps,'#acopios');
// Crear un acopio de una empresa nueva, con su administrador
await ps.fill('#aNit','900.555.111-2');await ps.dispatchEvent('#aNit','input');
const inf=await ps.textContent('#aNitInfo');ok(/Empresa nueva/.test(inf),'NIT nuevo: la App avisa "'+inf+'"');
await ps.fill('#aRazon','Carbones de Prueba SAS');await ps.fill('#fA [name=nombre]','Acopio Sogamoso');await ps.fill('#fA [name=municipio]','Sogamoso');
await ps.selectOption('#fA [name=atipo]','admin');await ps.fill('#fA [name=anombre]','Admin Sogamoso');await ps.fill('#fA [name=aemail]','admin.sog@prueba.co');await ps.fill('#fA [name=aclave]','Clave-Sog-01');
await ps.click('#fA button.pri');await ps.waitForTimeout(1500);const tA=await toastTxt(ps);
const nue=await ps.evaluate(()=>{const e=__D.empresas.find(x=>x.nit==='900555111'),a=e&&__D.acopios.find(x=>x.empresa_id===e.id),u=a&&__D.perfiles.find(x=>x.acopio_id===a.id);return{e:e&&e.nombre,a:a&&a.codigo,u:u&&u.rol,specs:a?__D.especificaciones.filter(s=>s.acopio_id===a.id).length:0,pilas:a?__D.pilas.filter(s=>s.acopio_id===a.id).length:0}});
ok(nue.e==='Carbones de Prueba SAS'&&nue.a==='SOG01'&&nue.u==='admin','Empresa nueva NIT 900555111 con acopio '+nue.a+' y su administrador ('+tA+')');
info('Precios/especificaciones y pilas iniciales del acopio nuevo en el simulador: '+nue.specs+' / '+nue.pilas+' (en la base real los crea el trigger; ver parte C)');
ok(await ps.evaluate(()=>/Carbones de Prueba SAS/.test(document.querySelector('#view').innerText)&&/SOG01/.test(document.querySelector('#view').innerText)),'La tarjeta de la empresa nueva y su acopio SOG01 aparecen en la lista');
// Mismo NIT otra vez: se agrega a la empresa existente
await ps.fill('#aNit','900555111-2');await ps.dispatchEvent('#aNit','input');const inf2=await ps.textContent('#aNitInfo');ok(/Empresa existente/.test(inf2),'Mismo NIT con otro formato: "'+inf2+'"');
await shot(ps,'B_superadmin_acopios_1280',true);
// Módulo de hornos: apagar y encender
await ps.selectOption('#selAcopio','A1');await ps.waitForTimeout(1500);await esperaDemo(ps);await hash(ps,'#acopios');
const m1=await menu(ps);ok(m1.includes('Hornos'),'Con el módulo encendido el menú tiene Hornos');
await ps.click('[data-hmod="E1"]');await ps.waitForTimeout(1500);
const m2=await menu(ps);ok(!m2.includes('Hornos')&&(await ps.evaluate(()=>__D.empresas[0].modulo_hornos===false)),'Módulo apagado: Hornos desaparece del menú ('+m2.join(', ')+')');
await hash(ps,'#hornos');ok(await ps.evaluate(()=>__app.vistaActual()!=='hornos'),'Con el módulo apagado #hornos no abre');
await hash(ps,'#patio');await ps.click('[data-sal]');await ps.waitForTimeout(400);
const dest=await ps.$$eval('#fSal input[name=destino]',x=>x.map(e=>e.value));ok(dest.join()==='venta','Módulo apagado: la salida de pila solo permite venta ('+dest.join()+')');
await shot(ps,'B_salida_solo_venta_1280');await ps.evaluate(()=>__app.cerrar());
await hash(ps,'#acopios');await ps.click('[data-hmod="E1"]');await ps.waitForTimeout(1500);
ok((await menu(ps)).includes('Hornos'),'Módulo encendido otra vez: vuelve Hornos');
await hash(ps,'#patio');await ps.click('[data-sal]');await ps.waitForTimeout(400);ok((await ps.$$eval('#fSal input[name=destino]',x=>x.map(e=>e.value))).includes('horno'),'Y la salida vuelve a ofrecer horno');await ps.evaluate(()=>__app.cerrar());
// Suspender y reactivar empresa y acopio
await hash(ps,'#acopios');
await ps.click('[data-esusp="E1"]');await ps.waitForTimeout(1000);
ok(await ps.evaluate(()=>__D.empresas[0].activo===false&&/Suspendida/.test(document.querySelector('#view').innerText)),'Empresa suspendida: queda inactiva en la base y la tarjeta dice "Suspendida"');
await shot(ps,'B_empresa_suspendida_1280');
await ps.click('[data-esusp="E1"]');await ps.waitForTimeout(1000);ok(await ps.evaluate(()=>__D.empresas[0].activo===true),'Empresa reactivada');
await ps.click('[data-susp="A2"]');await ps.waitForTimeout(1000);
const sA=await ps.evaluate(()=>({b:__D.acopios.find(a=>a.id==='A2').activo,sel:[...document.querySelectorAll('#selAcopio option')].map(o=>o.textContent).join(' | ')}));
ok(sA.b===false&&/suspendido/.test(sA.sel),'Acopio Tasco suspendido: inactivo en la base y el selector lo marca ('+sA.sel+')');
await ps.click('[data-susp="A2"]');await ps.waitForTimeout(1000);ok(await ps.evaluate(()=>__D.acopios.find(a=>a.id==='A2').activo===true),'Acopio Tasco reactivado');
const m390=await page(390,'rol=superadmin');await hash(m390,'#acopios');await shot(m390,'B_superadmin_acopios_390',true);
const ov=await m390.evaluate(()=>document.documentElement.scrollWidth-innerWidth);ok(ov<=0,'Acopios a 390 px sin desborde horizontal ('+ov+' px de más)');

console.log(R.join('\n'));console.log('\nErrores de la página:',errs.length?errs.join('\n'):'ninguno');
console.log(`\nRESUMEN: ${R.filter(x=>x.startsWith('OK')).length} OK, ${fallas.length} fallas`);await b.close();
