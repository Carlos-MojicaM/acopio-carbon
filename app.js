/* Acopio de Carbón · versión conectada a Supabase
   Configuración: URL del proyecto y clave PÚBLICA (publishable). Nunca poner aquí la clave secreta. */
const SUPABASE_URL = 'https://lvqvwzzxshzondlmcvzl.supabase.co';
const SUPABASE_KEY = 'sb_publishable_5U5arkO9kxrmlG6YAcfBfw_KCiwve6R';
{
/* ============ Utilidades ============ */
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
// Fechas y horas en hora de Colombia (igual que el servidor), aunque el equipo tenga otra zona horaria. Colombia no cambia de hora: UTC−5.
const BOG=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const enBog=d=>{const p={};BOG.formatToParts(new Date(d)).forEach(x=>p[x.type]=x.value);return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute};
const deBog=s=>new Date(s+':00-05:00');
const hoy=()=>enBog(new Date()).slice(0,10);
const addDays=(s,n)=>{const [y,m,d]=s.split('-').map(Number);return ymd(new Date(y,m-1,d+n))};
const diasHasta=s=>{const [y,m,d]=s.split('-').map(Number),[a,b,c]=hoy().split('-').map(Number);return Math.round((Date.UTC(y,m-1,d)-Date.UTC(a,b-1,c))/864e5)};
const fT=kg=>(kg/1000).toLocaleString('es-CO',{minimumFractionDigits:1,maximumFractionDigits:1})+' t';
const fKg=kg=>Math.round(kg).toLocaleString('es-CO')+' kg';
const fCOP=v=>'$ '+Math.round(v).toLocaleString('es-CO');
const f1=v=>v==null?'–':Number(v).toLocaleString('es-CO',{maximumFractionDigits:2});
const rnd=Math.random,pick=a=>a[Math.floor(rnd()*a.length)];
function toast(t){document.querySelectorAll('.toast').forEach(x=>x.remove());const d=document.createElement('div');d.className='toast';d.textContent=t;document.body.appendChild(d);setTimeout(()=>d.remove(),3200)}
function modal(html,full){$('#mbox').innerHTML=html;$('#mbox').classList.toggle('full',!!full);$('#mbox').scrollTop=0;$('#modal').classList.add('on')}
function cerrar(){$('#modal').classList.remove('on')}
$('#modal').addEventListener('click',e=>{if(e.target.id==='modal'||e.target.dataset.close!==undefined)cerrar()});
function qrSvg(text){try{const q=qrcode(0,'M');q.addData(text);q.make();return q.createSvgTag({cellSize:4,margin:2})}catch(e){return '<div class="mut">QR: '+esc(text)+'</div>'}}
const cargando=t=>{$('#view').innerHTML='<div class="card"><p class="mut">'+esc(t||'Cargando…')+'</p></div>'};

/* ============ Supabase ============ */
const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
// Supabase entrega como máximo 1.000 filas por consulta (Max rows): estas consultas se piden por páginas hasta traer todas.
async function todas(mk){const out=[];for(let i=0;;i+=1000){const r=await q(mk().range(i,i+999));out.push(...r);if(r.length<1000||i>=200000)break}return out}
const sinRed=m=>/Failed to fetch|NetworkError|Load failed|network/i.test(String(m||''));
async function q(p){const{data,error}=await p;if(error){toast(sinRed(error.message)?'Sin conexión con el servidor: revisa la señal e inténtalo otra vez. Si el dato ya aparece en la lista, no lo repitas.':'Error: '+error.message);throw error}return data}
let DB={tipos:[],proveedores:[],minas:[],vehiculos:[],pilas:[],viajes:[],meta:1400,reglas:{}},YO=null,AC=null,ACOPIOS=[],canal=null;
const ACID=()=>AC&&AC.id;
const T=id=>DB.tipos.find(t=>t.id===id)||{id,nombre:id,precio:0,spec:{mv:[0,0],hum:0,cen:0,az:0,fsi:0}};
const P=id=>DB.proveedores.find(p=>p.id===id)||{id,nombre:'(desconocido)',nit:'',rucomVence:'2999-01-01'};
const M=id=>DB.minas.find(m=>m.id===id)||{id,nombre:'(desconocida)',titulo:'',municipio:'',tipos:[],tituloVence:'2999-01-01'};
const V=pl=>DB.vehiculos.find(v=>v.placa===pl);
const PI=id=>DB.pilas.find(p=>p.id===id)||{id,nombre:id};
const mapTipo=(r,e)=>({id:r.id,nombre:r.nombre,precio:+(e?e.precio_ton:0),spec:{mv:[+r.volatiles_min,+r.volatiles_max],hum:+(e?e.humedad_max:0),cen:+(e?e.cenizas_max:0),az:+(e?e.azufre_max:0),fsi:+(e?e.fsi_min:0)}});
const mapProv=r=>({id:r.id,nombre:r.nombre,nit:r.nit,rucom:r.rucom,rucomVence:r.rucom_vence,tel:r.telefono});
const mapMina=r=>({id:r.id,prov:r.proveedor_id,nombre:r.nombre,titulo:r.titulo,municipio:r.municipio,tituloVence:r.titulo_vence,tipos:r.tipos||[],def:r.tipo_defecto});
const mapVeh=r=>({placa:r.placa,prov:r.proveedor_id,mina:r.mina_id,tara:r.tara_kg,clase:r.clase});
const mapPila=r=>({id:r.id,nombre:r.nombre,tipo:r.tipo_id,cap:+r.capacidad_t});
const mapLab=a=>{a=Array.isArray(a)?a[0]:a;return a?{hum:+a.humedad,cen:+a.cenizas,mv:+a.volatiles,az:+a.azufre,pc:a.poder_calorifico,fsi:+a.fsi,tipoReal:a.tipo_real,castigo:+a.castigo_pct,sem:a.semaforo,precio:a.precio_ton==null?null:+a.precio_ton}:null};
const mapViaje=r=>{return{id:r.id,fecha:r.fecha,hora:enBog(r.hora_entrada).slice(11),placa:r.placa,prov:r.proveedor_id,mina:r.mina_id,tipoDecl:r.tipo_declarado,pe:r.peso_entrada_kg,ps:r.peso_salida_kg,lab:mapLab(r.analisis_lab),pila:r.pila_id,cert:r.certificado_origen||'—',liq:r.liquidacion_id||null}};

async function cargarMaestros(){
  const a=ACID();
  const [t,e,p,m,v,pi,c]=await Promise.all([q(sb.from('tipos_carbon').select('*').order('id')),q(sb.from('especificaciones').select('*').eq('acopio_id',a)),
    q(sb.from('proveedores').select('*').eq('acopio_id',a).order('nombre')),q(sb.from('minas').select('*').eq('acopio_id',a).order('nombre')),
    q(sb.from('vehiculos').select('*').eq('acopio_id',a).order('placa')),q(sb.from('pilas').select('*').eq('acopio_id',a).order('nombre')),q(sb.from('configuracion').select('*').eq('acopio_id',a))]);
  DB.tipos=t.map(r=>mapTipo(r,e.find(x=>x.tipo_id===r.id)));DB.proveedores=p.map(mapProv);DB.minas=m.map(mapMina);DB.vehiculos=v.map(mapVeh);DB.pilas=pi.map(mapPila);
  const meta=c.find(x=>x.clave==='meta_diaria_t');DB.meta=meta?Number(meta.valor):1400;
  const rg=c.find(x=>x.clave==='reglas_calidad');DB.reglas=rg&&typeof rg.valor==='object'?rg.valor:{};
}
async function cargarViajes(){
  const a=ACID();
  const r=await todas(()=>sb.from('viajes').select('*, analisis_lab(*)').eq('acopio_id',a).gte('fecha',addDays(hoy(),-30)).order('hora_entrada').order('id'));
  const abiertos=await q(sb.from('viajes').select('*, analisis_lab(*)').eq('acopio_id',a).lt('fecha',addDays(hoy(),-30)).is('peso_salida_kg',null));
  DB.viajes=abiertos.concat(r).map(mapViaje);
}
// Tiempo real: cada cambio trae SOLO el viaje que cambió (no los 30 días otra vez), para gastar poca descarga.
// Si se perdió la conexión o el celular estuvo dormido, al volver se recarga todo una vez.
let recargaT=null,pendV=new Set(),pendP=false,rtCaido=false,ocultoDesde=0;
const ordenV=(a,b)=>{const x=a.fecha+(a.hora||''),y=b.fecha+(b.hora||'');return x<y?-1:x>y?1:a.id<b.id?-1:1};
async function refrescarViajes(ids){const rows=await q(sb.from('viajes').select('*, analisis_lab(*)').in('id',ids)),lim=addDays(hoy(),-30);
  const nuevos=rows.map(mapViaje).filter(v=>v.fecha>=lim||v.ps==null),set=new Set(ids);
  DB.viajes=DB.viajes.filter(v=>!set.has(v.id)).concat(nuevos).sort(ordenV)}
async function cargarSaldos(){if(!DB.saldos)return;try{const s=await crudo(sb.from('pilas_saldo').select('*').eq('acopio_id',ACID()));s.forEach(x=>DB.saldos[x.pila_id]={ent:+x.entradas_kg,sal:+x.salidas_kg})}catch(e){}}
function pintarCambios(){const k=vistaActual();if(['inicio','patio','hornos','pagos'].includes(k)&&!$('#modal').classList.contains('on'))render();else if(k==='bascula'&&bState.modo==='salida'&&!bState.salidaId)vBascula()}
async function aplicarCambios(todo){const ids=[...pendV],pat=pendP;pendV=new Set();pendP=false;
  try{if(todo||ids.includes('*')||ids.length>200)await Promise.all([cargarViajes(),cargarPatio()]);
    else{if(ids.length)await refrescarViajes(ids);if(pat)await cargarPatio();else if(ids.length)await cargarSaldos()}}catch(e){return}
  pintarCambios()}
const programar=()=>{clearTimeout(recargaT);recargaT=setTimeout(()=>aplicarCambios(false),700)};
function suscribir(){
  if(canal)sb.removeChannel(canal);
  const f={schema:'public',filter:'acopio_id=eq.'+ACID()};
  const fila=p=>p&&(p.new&&Object.keys(p.new).length?p.new:p.old)||{};
  const enViaje=k=>p=>{const id=fila(p)[k];pendV.add(id||'*');programar()},enPatio=()=>{pendP=true;programar()};
  canal=sb.channel('acopio-'+ACID()).on('postgres_changes',{event:'*',table:'viajes',...f},enViaje('id')).on('postgres_changes',{event:'*',table:'analisis_lab',...f},enViaje('viaje_id'))
    .on('postgres_changes',{event:'*',table:'salidas_pila',...f},enPatio).on('postgres_changes',{event:'*',table:'cargues_horno',...f},enPatio)
    .subscribe(st=>{if(st==='SUBSCRIBED'){if(rtCaido){rtCaido=false;aplicarCambios(true)}}else if(st==='CHANNEL_ERROR'||st==='TIMED_OUT'||st==='CLOSED')rtCaido=true});
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){ocultoDesde=Date.now();return}if(AC&&ocultoDesde&&Date.now()-ocultoDesde>60000)aplicarCambios(true);ocultoDesde=0});
window.addEventListener('online',()=>{if(AC)aplicarCambios(true);else if($('#view .sinred')){clearTimeout(reintentoT);iniciarSesion()}});

/* ============ Reglas de calidad (copia de las del servidor con las reglas de Datos, solo para sugerir; el servidor decide) ============ */
function clasificar(l){if(l.fsi<3)return'TE';if(l.mv<22)return'BV';if(l.mv<31)return'MV';return'AV'}
function evaluar(l){const tr=clasificar(l),s=T(tr).spec,r=DB.reglas||{},n=(k,d)=>r[k]!=null&&r[k]!==''?Number(r[k]):d;let c=0;
  if(l.hum>s.hum)c+=(l.hum-s.hum)*n('castigo_humedad_por_punto',1);if(l.cen>s.cen)c+=(l.cen-s.cen)*n('castigo_cenizas_por_punto',2);if(l.az>s.az)c+=(l.az-s.az)*10*n('castigo_azufre_por_decima',2);if(s.fsi>0&&l.fsi<s.fsi)c+=(s.fsi-l.fsi)*n('castigo_fsi_por_punto',3);
  c=Math.min(n('castigo_maximo',40),c);const rech=l.cen>s.cen+n('rechazo_cenizas_sobre_max',5)||l.az>s.az+n('rechazo_azufre_sobre_max',.6);return{tipoReal:tr,sem:rech?'R':c>0?'A':'V'}}
function labSimulado(tipoId){
  const s=T(tipoId).spec,mid=(s.mv[0]+s.mv[1])/2,w=(s.mv[1]-s.mv[0])/2;
  const l={hum:+(s.hum-2.5+rnd()*3.2).toFixed(1),cen:+(s.cen-2.5+rnd()*3.6).toFixed(1),mv:+(mid+(rnd()*2-1)*w*.8).toFixed(1),az:+(s.az-.3+rnd()*.4).toFixed(2),pc:Math.round(7100+rnd()*700),fsi:tipoId==='TE'?Math.round(rnd()*2):Math.max(0,Math.min(9,Math.round(s.fsi+rnd()*3-1)))};
  if(rnd()<.05)l.cen=+(l.cen+6).toFixed(1);return l;
}
const neto=v=>v.ps!=null?v.pe-v.ps:0;
function estado(v){if(v.lab&&v.lab.sem==='R')return['Rechazado','c-bad'];if(!v.pila)return['Falta descargar en pila','c-info'];if(!v.lab)return['Falta laboratorio','c-info'];if(v.ps==null)return['Falta pesaje de salida','c-info'];return['Completo','c-ok']}
const semChip=l=>!l?'<span class="chip c-n">Pendiente</span>':l.sem==='V'?'<span class="chip c-ok">Cumple</span>':l.sem==='A'?'<span class="chip c-warn">Castigo '+f1(l.castigo)+' %</span>':'<span class="chip c-bad">Rechazo</span>';
function bloqueo(prov,mina){const r=[],p=P(prov),m=M(mina);if(diasHasta(p.rucomVence)<0)r.push('RUCOM de '+p.nombre+' vencido desde '+p.rucomVence);if(diasHasta(m.tituloVence)<0)r.push('Título '+m.titulo+' vencido desde '+m.tituloVence);return r}
function valor(v){if(!v.lab||v.ps==null)return{bruto:0,desc:0,neto:0};const b=neto(v)/1000*(v.lab.precio!=null?v.lab.precio:T(v.lab.tipoReal).precio),d=b*Math.min(100,v.lab.castigo)/100;return{bruto:b,desc:d,neto:b-d}}

/* ============ Báscula: adaptador ============
   Modo SIMULADO. Para la báscula real se reemplaza BasculaSimulada por un adaptador que reciba
   las lecturas del agente del PC de la báscula y llame a Bascula.emitir(peso, estable). */
const Bascula={modo:'SIMULADO',peso:0,estable:true,oyentes:[],onCambio(fn){this.oyentes.push(fn)},emitir(p,e){this.peso=p;this.estable=e;this.oyentes.forEach(f=>f(p,e))}};
const BasculaSimulada={obj:0,quietos:0,subir(kg){this.obj=kg;this.quietos=0},bajar(){this.obj=0;this.quietos=0},
  tick(){let p=Bascula.peso;const d=this.obj-p;if(Math.abs(d)>25){p+=d*.4+(rnd()*2-1)*Math.min(60,Math.abs(d)*.2);this.quietos=0}else{p=this.obj;this.quietos++}Bascula.emitir(Math.max(0,Math.round(p/10)*10),this.quietos>=5)}};
setInterval(()=>BasculaSimulada.tick(),220);

/* ============ Vistas ============ */
let rango='hoy',bState={modo:'entrada',placa:'',mina:null,tipo:null,salidaId:null};
function enRango(v){const t=hoy();if(rango==='hoy')return v.fecha===t;const n=rango==='7'?6:29;return v.fecha>=addDays(t,-n)&&v.fecha<=t}
function barras(obj){const e=Object.entries(obj).sort((a,b)=>b[1]-a[1]);if(!e.length)return'<p class="mut">Sin datos en este periodo.</p>';const mx=Math.max(...e.map(x=>x[1]),1);
  return'<div class="bars">'+e.map(([k,v])=>'<div class="b"><span title="'+esc(k)+'">'+esc(k)+'</span><span class="t"><i style="width:'+(v/mx*100).toFixed(1)+'%"></i></span><span class="num">'+fT(v)+'</span></div>').join('')+'</div>'}
function alertas(vs){
  const a=[];
  DB.proveedores.forEach(p=>{const d=diasHasta(p.rucomVence);if(d<0)a.push(['bad','RUCOM vencido: '+p.nombre+'. Recepción bloqueada.']);else if(d<=30)a.push(['warn','RUCOM de '+p.nombre+' vence en '+d+' días.'])});
  DB.minas.forEach(m=>{const d=diasHasta(m.tituloVence);if(d<0)a.push(['bad','Título '+m.titulo+' ('+m.nombre+') vencido. Recepción bloqueada.']);else if(d<=30)a.push(['warn','Título '+m.titulo+' ('+m.nombre+') vence en '+d+' días.'])});
  const ahora=enBog(new Date()),hm=+ahora.slice(11,13)*60+ +ahora.slice(14,16);
  vs.slice().reverse().forEach(v=>{
    if(v.lab&&v.lab.sem==='R')a.push(['bad',v.id+', '+P(v.prov).nombre+': rechazado por calidad (cenizas '+f1(v.lab.cen)+' %, azufre '+f1(v.lab.az)+' %).',v.id]);
    if(v.lab&&v.lab.tipoReal!==v.tipoDecl)a.push(['warn',v.id+': se declaró '+T(v.tipoDecl).nombre.toLowerCase()+' y el laboratorio indica '+T(v.lab.tipoReal).nombre.toLowerCase()+'.',v.id]);
    if(v.ps==null&&v.fecha===hoy()){const[h,m]=v.hora.split(':').map(Number);if(hm-(h*60+m)>120)a.push(['warn',v.id+' ('+v.placa+') lleva más de 2 horas sin pesaje de salida.',v.id])}
    const ve=V(v.placa);if(ve&&v.ps!=null&&Math.abs(v.ps-ve.tara)/ve.tara>.04)a.push(['warn',v.id+': la tara pesada ('+fKg(v.ps)+') difiere más de 4 % de la registrada.',v.id]);
  });
  return a;
}
/* ============ Gerente: reporte completo, conciliado y ampliable ============ */
let LIQG=[];
const tipoDe=v=>v.lab?v.lab.tipoReal:v.tipoDecl;
const sumT=vs=>vs.reduce((s,v)=>s+neto(v),0),sumVal=vs=>vs.reduce((s,v)=>s+valor(v).neto,0);
function datosGerente(){
  const t=hoy(),vs=DB.viajes.filter(enRango),done=vs.filter(v=>v.ps!=null);
  const pag=new Set(LIQG.filter(l=>l.estado==='pagada').map(l=>l.id));
  const etapas=[
    {k:'entrada',n:'Entraron a báscula',vs:vs,falta:[]},
    {k:'pila',n:'Descargados en pila',vs:vs.filter(v=>v.pila),falta:vs.filter(v=>!v.pila),fl:'sin pila'},
    {k:'lab',n:'Con análisis de laboratorio',vs:vs.filter(v=>v.lab),falta:vs.filter(v=>!v.lab),fl:'sin análisis'},
    {k:'salida',n:'Con pesaje de salida',vs:done,falta:vs.filter(v=>v.ps==null),fl:'sin pesaje de salida'},
    {k:'liq',n:'Liquidados',vs:vs.filter(v=>v.liq),falta:done.filter(v=>v.lab&&!v.liq&&(v.pila||v.lab.sem==='R')),fl:'por liquidar'},
    {k:'pag',n:'Pagados',vs:vs.filter(v=>v.liq&&pag.has(v.liq)),falta:vs.filter(v=>v.liq&&!pag.has(v.liq)),fl:'liquidados sin pagar'}];
  return{t,vs,done,etapas};
}
let mezcla='tipo';
const cnt=(x,f,txt)=>`<span class="cnt" data-to="${+x||0}" data-f="${f}">${txt}</span>`;
function dona(ent,tot,centro,sub,cls){const C=2*Math.PI*42;let acc=0;return`<div class="dn"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" class="dtr"/>${ent.map((x,i)=>{const l=x[1]/tot*C,o=`<circle cx="50" cy="50" r="42" class="ds ${cls?cls[i]:'s'+(i+1)}" stroke-dasharray="${Math.max(0,l-1.2).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-acc).toFixed(2)}"/>`;acc+=l;return o}).join('')}</svg><span><b>${centro}</b>${sub}</span></div>`}
function barrasDia(dias,meta){const mx=Math.max(meta*1.15,...dias.map(d=>d.t),1),t=hoy(),n=dias.length,lb=(d,i)=>n>16&&i%5&&i!==n-1?'':+d.f.slice(8);
  const orden=['BV','MV','AV','TE'],usados=orden.filter(k=>dias.some(d=>d.pt&&d.pt[k]>0)),f1t=x=>x.toLocaleString('es-CO',{maximumFractionDigits:1})+' t';
  return`<div class="tend" role="img" aria-label="Toneladas por día y por tipo de carbón frente a la meta"><div class="plot"><div class="tl" style="bottom:${(meta/mx*100).toFixed(1)}%"><span>Meta ${meta.toLocaleString('es-CO')} t</span></div>${dias.map(d=>`<div class="${d.f===t?'now':''}" title="${esc(d.f)}: ${f1t(d.t)}${usados.filter(k=>d.pt[k]).map(k=>', '+esc(T(k).nombre||k)+' '+f1t(d.pt[k])).join('')}"><span class="pila2 gy" style="height:${(d.t/mx*100).toFixed(1)}%">${orden.filter(k=>d.pt[k]>0).map(k=>`<s class="${cTipo(k)}" style="flex-grow:${d.pt[k].toFixed(2)}"></s>`).join('')}</span></div>`).join('')}</div><div class="lbls">${dias.map((d,i)=>`<em class="${d.f===t?'now':''}">${lb(d,i)}</em>`).join('')}</div>
  ${usados.length?`<div class="leg2">${usados.map(k=>`<span><i class="sw ${cTipo(k)}"></i>${esc(T(k).nombre||k)}</span>`).join('')}</div>`:''}</div>`}

const COLS=['k1','k2','k3','k4','k5'];
const TIPO_C={BV:'tbv',MV:'tmv',AV:'tav',TE:'tte'};
const cTipo=id=>TIPO_C[id]||'k5',cTipoNombre=n=>{const t=DB.tipos.find(x=>x.nombre===n||x.id===n);return t?cTipo(t.id):'k5'};
function alertaFila(c,tx,id){const i=tx.indexOf(': '),t=i>0&&i<60?'<b>'+esc(tx.slice(0,i))+'</b>'+esc(tx.slice(i+2)):esc(tx);
  return id?`<button class="al ${c}" data-v="${esc(id)}">${svg(c==='bad'?'x':'warn')}<span>${t}</span></button>`:`<div class="al ${c}">${svg(c==='bad'?'x':'warn')}<span>${t}</span></div>`}
function vjFila(v,conFecha){const e=estado(v);return`<button class="vj" data-v="${esc(v.id)}"><span class="pla">${esc(v.placa)}</span><span class="d"><b>${esc(P(v.prov).nombre)}</b>${conFecha?esc(v.fecha.slice(5))+' ':''}${esc(v.hora)}, tipo <i class="sw ${cTipo(tipoDe(v))}"></i>${esc(tipoDe(v))}<span class="chips">${conFecha&&v.lab?semChip(v.lab):''}<span class="chip ${e[1]}">${e[0]}</span></span></span><span class="r">${v.ps!=null?fT(neto(v)):'<span class="mut">Sin neto</span>'}</span></button>`}
function seccion(k,titulo,cuerpo,cls='',extra=''){return`<section class="p anim ${cls}" data-amp="${k}"><div class="ph"><h3>${esc(titulo)}</h3><span class="row" style="gap:4px">${extra}<button class="ex" data-amp="${k}" aria-label="Ampliar ${esc(titulo)}">${svg('amp')}</button></span></div>${cuerpo}</section>`}
async function vInicio(){
  if(['admin','gerente','contabilidad'].includes(rolAc()))try{LIQG=await todas(()=>sb.from('liquidaciones').select('id,estado,valor_neto').eq('acopio_id',ACID()).order('id'))}catch(e){LIQG=[]}
  if(vistaActual()!=='inicio')return;
  const{t,vs,done,etapas}=datosGerente(),tons=sumT(done),esHoy=rango==='hoy';
  const ayer=sumT(DB.viajes.filter(v=>v.fecha===addDays(t,-1)&&v.ps!=null));
  const dias=esHoy?1:new Set(vs.map(v=>v.fecha)).size||1,meta=DB.meta*dias,pct=meta?tons/1000/meta:0;
  const pend=vs.filter(v=>estado(v)[1]==='c-info'),rech=vs.filter(v=>v.lab&&v.lab.sem==='R'),val=sumVal(done);
  const adentro=vs.filter(v=>v.ps==null),sinPila=vs.filter(v=>!v.pila&&!(v.lab&&v.lab.sem==='R')),sinLab=vs.filter(v=>!v.lab);
  const lq={bruto:0,desc:0,porLiq:0,porPagar:0,pagado:0};done.forEach(v=>{const x=valor(v);lq.bruto+=x.bruto;lq.desc+=x.desc;if(v.lab&&!v.liq)lq.porLiq+=x.neto});
  (LIQG||[]).forEach(l=>{if(l.estado==='pagada')lq.pagado+=+l.valor_neto;else if(l.estado==='cerrada')lq.porPagar+=+l.valor_neto});
  const porTipo={},porOrigen={},porProv={};
  done.forEach(v=>{const tp=T(tipoDe(v)).nombre,m=M(v.mina),pn=P(v.prov).nombre;porTipo[tp]=(porTipo[tp]||0)+neto(v);porOrigen[m.municipio]=(porOrigen[m.municipio]||0)+neto(v);porProv[pn]=(porProv[pn]||0)+neto(v)});
  const qq={};done.filter(v=>v.lab).forEach(v=>{const k=v.lab.tipoReal;qq[k]=qq[k]||{w:0,hum:0,cen:0,mv:0,az:0,fsi:0};const w=neto(v);qq[k].w+=w;['hum','cen','mv','az','fsi'].forEach(x=>qq[k][x]+=v.lab[x]*w)});
  const cell=(x,lim,mayor)=>{const bad=mayor?x>lim:x<lim;return'<td class="num'+(bad?' x':'')+'">'+f1(x)+'</td>'};
  const qRows=DB.tipos.filter(tp=>qq[tp.id]).map(tp=>{const o=qq[tp.id],s=tp.spec,a=x=>o[x]/o.w;return'<tr><td><i class="sw '+cTipo(tp.id)+'"></i>'+esc(tp.id)+'</td><td class="num">'+fT(o.w)+'</td>'+cell(a('hum'),s.hum,1)+cell(a('cen'),s.cen,1)+'<td class="num">'+f1(a('mv'))+'</td>'+cell(a('az'),s.az,1)+(s.fsi?cell(a('fsi'),s.fsi,0):'<td class="num">'+f1(a('fsi'))+'</td>')+'</tr>'}).join('');
  const hrs=Array(13).fill(0);if(esHoy)done.forEach(v=>{const h=+v.hora.slice(0,2);if(h>=6&&h<=18)hrs[h-6]+=neto(v)});const hmx=Math.max(...hrs,1),hAhora=+enBog(new Date()).slice(11,13);
  const stock=DB.pilas.map(p=>({p,t:Math.max(0,saldoPila(p.id))}));
  const al=alertas(vs),N=vs.length||1;
  const nd=esHoy?14:+rango,serie=[...Array(nd)].map((_,i)=>{const f=addDays(t,i-nd+1);const dv=DB.viajes.filter(v=>v.fecha===f&&v.ps!=null),pt={};dv.forEach(v=>{const k=tipoDe(v);pt[k]=(pt[k]||0)+neto(v)/1000});return{f,t:sumT(dv)/1000,pt}}),cumple=serie.filter(d=>d.t>=DB.meta).length,prom=serie.reduce((a,d)=>a+d.t,0)/nd;
  const fecha=new Date().toLocaleDateString('es-CO',{weekday:'long',day:'numeric',month:'long'});
  // Mezcla: tipo, origen o proveedor
  const fuente=mezcla==='tipo'?porTipo:mezcla==='origen'?porOrigen:porProv,ampMz=mezcla==='tipo'?'tipo':mezcla==='origen'?'origen':'proveedores';
  let ent=Object.entries(fuente).sort((a,b)=>b[1]-a[1]);if(ent.length>5){const resto=ent.slice(4).reduce((s,x)=>s+x[1],0);ent=ent.slice(0,4).concat([['Otros ('+(Object.keys(fuente).length-4)+')',resto]])}
  const totMz=ent.reduce((s,x)=>s+x[1],0)||1,COLS2=COLS;
  const mzHtml=`<div class="mz" role="tablist" aria-label="Ver mezcla por">${[['tipo','Tipo'],['origen','Origen'],['proveedor','Proveedor']].map(([k,l])=>`<button role="tab" aria-selected="${mezcla===k}" data-mz="${k}" class="${mezcla===k?'on':''}">${l}</button>`).join('')}</div>`+
    (ent.length?`<div class="mzc">${dona(ent,totMz,(totMz/1000).toLocaleString('es-CO',{maximumFractionDigits:0}),'t netas',mezcla==='tipo'?ent.map(x=>cTipoNombre(x[0])):null)}
    <div class="leg">${ent.map((x,i)=>`<div><i class="${mezcla==='tipo'?cTipoNombre(x[0]):COLS[i]}"></i><span title="${esc(x[0])}">${esc(x[0])}</span><b>${fT(x[1])}</b><em>${Math.round(x[1]/totMz*100)} %</em></div>`).join('')}</div></div>`+(mezcla==='tipo'?'<p class="demo">Tipo según laboratorio; si aún no hay análisis, el declarado.</p>':''):'<p class="vacio">Sin datos en este periodo.</p>');
  const rec=etapas.map((e,i)=>{const n=e.vs.length,f=e.falta.length;return`<button class="st" data-amp="etapa:${e.k}" aria-label="${esc(e.n)}: ${n} de ${vs.length}${f?', faltan '+f:''}"><i class="${f?'hold':n&&n===vs.length?'':'off'}">${i+1}</i><span class="n">${esc(e.n)}</span><span class="c">${n}<small> /${vs.length}</small><small style="display:block">${fT(sumT(e.vs))}</small></span><span class="bar"><s class="gx" style="width:${(n/N*100).toFixed(1)}%"></s>${f?`<u class="gx" style="width:${(f/N*100).toFixed(1)}%"></u>`:''}</span>${f?`<span class="gap">Faltan ${f}, ${esc(e.fl)}</span>`:(e.k!=='entrada'&&n?'<span class="gap ok">Completo</span>':'')}</button>`}).join('');
  const C=2*Math.PI*50;
  $('#view').innerHTML=`
  <div class="cab"><div><h1>${esHoy?'Hoy, '+esc(fecha):'Últimos '+rango+' días'}</h1><div class="mut">Toca cualquier ficha para ver el detalle.</div></div>
    <div class="cab-acc"><div class="seg" role="group" aria-label="Periodo">${[['hoy','Hoy'],['7','7 días'],['30','30 días']].map(([k,l])=>`<button data-r="${k}" class="${rango===k?'on':''}" aria-pressed="${rango===k}">${l}</button>`).join('')}</div>
    <button id="btnWa" class="ic" aria-label="Resumen para WhatsApp">${svg('wa')}<span>Resumen<span class="dsk"> WhatsApp</span></span></button></div></div>
  ${!DB.proveedores.length?`<div class="card"><h3>La base de datos está vacía</h3><p class="mut">Registra proveedores, minas y vehículos en <a href="#maestros">Fichas</a>, o carga los datos de prueba desde allí.</p></div>`:''}
  <div class="tab">
    <h2 class="mod s12">Resumen ${esHoy?'del día':'del periodo'}<span>Lo recibido, su valor y cuánto falta para la meta</span></h2>
    <button class="hero s5 anim" data-amp="viajes:recibidos" aria-label="Ver los viajes recibidos con peso neto"><div><div class="l">${esHoy?'Recibido hoy':'Recibido en '+rango+' días'}, toneladas netas</div>
      <div class="big">${cnt(tons,'t1',(tons/1000).toLocaleString('es-CO',{minimumFractionDigits:1,maximumFractionDigits:1}))}<small>t</small></div>
      <div class="ln"><span>Valor de compra <b>${cnt(val,'cop',fCOP(val))}</b></span>${esHoy?`<span>Frente a ayer <b>${ayer?((tons-ayer)/ayer*100>=0?'+':'')+Math.round((tons-ayer)/ayer*100)+' %':'sin datos'}</b> (ayer ${fT(ayer)})</span>`:''}</div></div>
      <div class="arc"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="tr" cx="60" cy="60" r="50" fill="none" stroke-width="12"/><circle class="va" cx="60" cy="60" r="50" fill="none" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(Math.min(1,pct)*C).toFixed(1)} ${C.toFixed(1)}"/></svg><span><b>${cnt(pct*100,'pct',Math.round(pct*100)+' %')}</b>de ${meta.toLocaleString('es-CO')} t</span></div></button>
    <div class="kp kp2 s7 anim">
      <button class="k" data-amp="viajes:todos"><div class="v">${cnt(vs.length,'n',vs.length)}</div><div class="t">Viajes, ${done.length} con peso neto</div></button>
      <button class="k tone-val" data-amp="proveedores"><div class="v">${tons?cnt(val/(tons/1000),'cop',fCOP(val/(tons/1000))):'–'}</div><div class="t">Precio medio por t</div></button>
      <button class="k ${pend.length?'tone-info':''}" data-amp="viajes:proceso"><div class="v">${cnt(pend.length,'n',pend.length)}</div><div class="t">En proceso</div></button>
      <button class="k ${rech.length?'tone-bad':''}" data-amp="viajes:rechazados"><div class="v">${cnt(rech.length,'n',rech.length)}</div><div class="t">Rechazados, ${fT(sumT(rech))}</div></button>
    </div>
    <h2 class="mod s12">Recepciones pendientes<span>Toca una ficha para ver los viajes</span></h2>
    <div class="kp kp3 s12 anim">
      <button class="k ${adentro.length?'tone-info':''}" data-amp="viajes:adentro"><div class="v">${cnt(adentro.length,'n',adentro.length)}</div><div class="t">Camiones adentro, sin salida</div></button>
      <button class="k ${sinPila.length?'tone-info':''}" data-amp="viajes:sinpila"><div class="v">${cnt(sinPila.length,'n',sinPila.length)}</div><div class="t">Sin descargar en pila</div></button>
      <button class="k ${sinLab.length?'tone-info':''}" data-amp="viajes:sinlab"><div class="v">${cnt(sinLab.length,'n',sinLab.length)}</div><div class="t">Muestras por analizar</div></button>
    </div>
    <h2 class="mod s12">Trazabilidad<span>Cada viaje desde la báscula hasta el pago</span></h2>
    ${seccion('conciliacion','Recorrido de los viajes',`<div class="rec h6">${rec}</div>${vs.length?'':'<p class="vacio">Aún no hay viajes en este periodo.</p>'}`,'s12')}
    <h2 class="mod s12">Calidad<span>Promedio ponderado por toneladas y mezcla recibida</span></h2>
    ${seccion('calidad','Calidad promedio ponderada',`<div class="scroll" tabindex="0"><table class="qt"><thead><tr><th>Tipo</th><th class="num">t</th><th class="num">Hum. %</th><th class="num">Cen. %</th><th class="num">Vol. %</th><th class="num">Az. %</th><th class="num">FSI</th></tr></thead><tbody>${qRows||'<tr><td colspan="7" class="mut">Sin análisis.</td></tr>'}</tbody></table></div><p class="demo">En rojo, fuera de la especificación de compra.</p>`,'s7')}
    ${seccion(ampMz,'Mezcla recibida',mzHtml,'s5')}
    ${['admin','gerente','contabilidad'].includes(rolAc())?`<h2 class="mod s12">Liquidaciones<span>Valor de lo recibido ${esHoy?'hoy':'en '+rango+' días'} y estado de los pagos</span></h2>
    <div class="kp kp5 s12 anim">
      <button class="k" data-amp="proveedores"><div class="v">${cnt(lq.bruto,'cop',fMill(lq.bruto))}</div><div class="t">Valor bruto</div></button>
      <button class="k ${lq.desc?'tone-bad':''}" data-amp="proveedores"><div class="v">${cnt(lq.desc,'cop',fMill(lq.desc))}</div><div class="t">Descuentos por calidad</div></button>
      <a class="k tone-val" href="#pagos"><div class="v">${cnt(lq.porLiq,'cop',fMill(lq.porLiq))}</div><div class="t">Por liquidar</div></a>
      <a class="k tone-val" href="#pagos"><div class="v">${cnt(lq.porPagar,'cop',fMill(lq.porPagar))}</div><div class="t">Liquidado, por pagar (todas)</div></a>
      <a class="k tone-money" href="#pagos"><div class="v">${cnt(lq.pagado,'cop',fMill(lq.pagado))}</div><div class="t">Pagado (todas)</div></a>
    </div>`:''}
    <h2 class="mod s12">Alertas<span>Rechazos, documentos por vencer y diferencias</span></h2>
    ${seccion('alertas','Alertas ('+al.length+')',al.length?al.slice(0,5).map(([c,tx,id])=>alertaFila(c,tx,id)).join('')+(al.length>5?`<p class="mut" style="margin-top:4px">y ${al.length-5} más</p>`:''):'<p class="vacio">Sin alertas.</p>','s12')}
    <h2 class="mod s12">Operación<span>Ritmo de llegada, inventario en patio y últimos viajes</span></h2>
    ${seccion('dias',(esHoy?'Últimos 14 días':'Toneladas por día'),barrasDia(serie,DB.meta)+`<div class="tot"><div><span class="mut">Promedio diario</span><b>${prom.toLocaleString('es-CO',{maximumFractionDigits:1})} t</b></div><div><span class="mut">Días en la meta</span><b>${cumple} de ${nd}</b></div><div><span class="mut">Mejor día</span><b>${Math.max(...serie.map(d=>d.t)).toLocaleString('es-CO',{maximumFractionDigits:1})} t</b></div><div><span class="mut">Total</span><b>${serie.reduce((a,d)=>a+d.t,0).toLocaleString('es-CO',{maximumFractionDigits:0})} t</b></div></div>`,esHoy?'s7':'s12')}
    ${esHoy?seccion('horas','Llegadas por hora',`<div class="hrs" role="img" aria-label="Toneladas por hora de llegada">${hrs.map((v,i)=>`<div class="${i+6===hAhora?'now':''}" title="${i+6}:00, ${fT(v)}">${v&&(i+6===hAhora||v===hmx)?`<b>${(v/1000).toLocaleString('es-CO',{maximumFractionDigits:0})}</b>`:''}<s class="gy" style="height:${(v/hmx*100).toFixed(0)}%"></s>${i+6}</div>`).join('')}</div><p class="demo">Toneladas netas por hora de llegada; en color, la hora actual.</p>`,'s5'):''}
    ${seccion('pilas','Inventario en patio',(stock.length?`<div class="pl">${stock.map(({p,t})=>{const r=p.cap?t/1000/p.cap:0;return`<div><span>${esc(p.nombre)}</span><b>${fT(t)} <span class="mut">/ ${(p.cap||0).toLocaleString('es-CO')}</span></b><span class="tk"><s class="gx ${r>.9?'hi':cTipo(p.tipo)}" style="width:${Math.min(100,r*100).toFixed(1)}%"></s></span></div>`}).join('')}</div>`:'<p class="vacio">Sin pilas.</p>')+'<p class="demo">'+(DB.saldos?'Saldo real: lo descargado menos las salidas a hornos y ventas.':'Viajes de los últimos 30 días descargados en cada pila.')+'</p>','s5')}
    ${seccion('viajes:todos','Últimos viajes',vs.length?vs.slice().reverse().slice(0,4).map(v=>vjFila(v)).join(''):'<p class="vacio">Aún no hay viajes.</p>','s7',vs.length>4?`<button class="lnk" data-amp="viajes:todos">Ver los ${vs.length}</button>`:'')}
  </div>`;
}
function hoja(titulo,html){modal(`<div class="hoja-h"><button data-close class="volver" aria-label="Volver">${svg('back')}Volver</button><h2>${esc(titulo)}</h2></div><div class="hoja-c">${html}</div>`,true)}
let LV=null;
const FILTROS=[['todos','Todos',v=>true],['pila','Sin pila',v=>!v.pila],['lab','Sin análisis',v=>!v.lab],['salida','Sin salida',v=>v.ps==null],['rech','Rechazados',v=>v.lab&&v.lab.sem==='R'],['ok','Completos',v=>estado(v)[1]==='c-ok']];
function listaViajes(titulo,vs,nota=''){LV={titulo,vs,nota,f:'todos'};pintarLista()}
function pintarLista(){
  const{titulo,vs,nota,f}=LV,tot=sumT(vs.filter(v=>v.ps!=null));
  const fs=FILTROS.map(([k,l,fn])=>[k,l,vs.filter(fn).length]).filter(([k,,n])=>k==='todos'||(n&&n<vs.length));
  const fn=(FILTROS.find(x=>x[0]===f)||FILTROS[0])[2],ls=vs.filter(fn);
  hoja(titulo,`<div class="sum"><div><span class="mut">Viajes</span><b>${vs.length}</b></div><div><span class="mut">Toneladas</span><b>${fT(tot)}</b></div><div><span class="mut">Valor</span><b>${fCOP(sumVal(vs))}</b></div></div>
  ${nota?`<p class="mut">${esc(nota)}</p>`:''}
  ${fs.length>1?`<div class="filt" role="group" aria-label="Filtrar viajes">${fs.map(([k,l,n])=>`<button data-lf="${k}" class="${f===k?'on':''}" aria-pressed="${f===k}">${l} ${n}</button>`).join('')}</div>`:''}
  <div class="lista">${ls.slice().reverse().map(v=>vjFila(v,true)).join('')||'<p class="vacio">No hay viajes.</p>'}</div>`);
}
function tablaGrupo(titulo,grupos,col){
  hoja(titulo,`<div class="lista">${grupos.map(g=>{const d=g.vs.filter(v=>v.ps!=null),r=g.vs.filter(v=>v.lab&&v.lab.sem==='R').length,a=g.vs.filter(v=>v.lab&&v.lab.sem==='A').length,l=g.vs.filter(v=>v.lab).length;
    return`<button class="grow click" data-ampg="${esc(g.k)}"><span class="g1"><b>${esc(g.n)}</b><span class="mut">${esc(g.sub||'')}</span></span><span class="g2"><span>${g.vs.length} viajes</span><span>${fT(sumT(d))}</span><span>${fCOP(sumVal(d))}</span></span>
     <span class="g3">${l?`<span class="chip c-ok">${Math.round((l-a-r)/l*100)} % cumple</span>`:''}${a?`<span class="chip c-warn">${a} castigo</span>`:''}${r?`<span class="chip c-bad">${r} rechazo</span>`:''}</span></button>`}).join('')||'<p class="mut">Sin datos en este periodo.</p>'}</div>`);
  GRUPOS=grupos;
}
let GRUPOS=[];
function agrupar(vs,clave,nombre,sub){const m={};vs.forEach(v=>{const k=clave(v);(m[k]=m[k]||{k,n:nombre(v),sub:sub?sub(v):'',vs:[]}).vs.push(v)});return Object.values(m).sort((a,b)=>sumT(b.vs)-sumT(a.vs))}
function ampliar(k){
  const{vs,done,etapas}=datosGerente(),per=rango==='hoy'?'hoy':'últimos '+rango+' días';
  if(k.startsWith('etapa:')){const e=etapas.find(x=>'etapa:'+x.k===k);return e.k==='entrada'?listaViajes('Entraron a báscula ('+per+')',e.vs):listaViajes(e.n+': faltan '+e.falta.length,e.falta,'Viajes '+e.fl+' en el periodo.')}
  if(k==='viajes:todos')return listaViajes('Viajes ('+per+')',vs);
  if(k==='viajes:recibidos')return listaViajes('Recibido con peso neto ('+per+')',done);
  if(k==='viajes:proceso')return listaViajes('Viajes en proceso',vs.filter(v=>estado(v)[1]==='c-info'),'Les falta salida, laboratorio o pila.');
  if(k==='viajes:adentro')return listaViajes('Camiones adentro ('+per+')',vs.filter(v=>v.ps==null),'Entraron por báscula y aún no tienen pesaje de salida.');
  if(k==='viajes:sinpila')return listaViajes('Sin descargar en pila ('+per+')',vs.filter(v=>!v.pila&&!(v.lab&&v.lab.sem==='R')),'El patio aún no los asigna a una pila.');
  if(k==='viajes:sinlab')return listaViajes('Muestras por analizar ('+per+')',vs.filter(v=>!v.lab),'El laboratorio aún no registra su análisis.');
  if(k==='viajes:rechazados')return listaViajes('Rechazados por calidad',vs.filter(v=>v.lab&&v.lab.sem==='R'),'Se pagan en $0.');
  if(k==='tipo')return tablaGrupo('Por tipo de carbón ('+per+')',agrupar(vs,tipoDe,v=>T(tipoDe(v)).nombre,v=>'precio actual '+fCOP(T(tipoDe(v)).precio)+'/t'));
  if(k==='origen')return tablaGrupo('Por origen ('+per+')',agrupar(vs,v=>v.mina,v=>M(v.mina).nombre,v=>M(v.mina).municipio+', título '+M(v.mina).titulo));
  if(k==='proveedores')return tablaGrupo('Por proveedor ('+per+')',agrupar(vs,v=>v.prov,v=>P(v.prov).nombre,v=>'NIT '+P(v.prov).nit));
  if(k==='pilas'){const v26=!!DB.saldos;   // mismo saldo que Patio y que el resumen: entradas − salidas
    return hoja('Inventario por pila',`<div class="lista">${DB.pilas.map(p=>{const e=v26&&DB.saldos[p.id]?DB.saldos[p.id]:{ent:saldoPila(p.id),sal:0};
      return`<${v26?`button class="grow click" data-tpila="${esc(p.id)}"`:'div class="grow"'}><span class="g1"><b>${esc(p.nombre)}</b><span class="mut">capacidad ${(p.cap||0).toLocaleString('es-CO')} t</span></span><span class="g2"><span>Saldo ${fT(Math.max(0,saldoPila(p.id)))}</span><span>Entradas ${fT(e.ent)}</span><span>Salidas ${fT(e.sal)}</span></span></${v26?'button':'div'}>`}).join('')||'<p class="vacio">Sin pilas.</p>'}</div>
     <p class="demo">${v26?'Saldo = carbón descargado en la pila menos las salidas a hornos y ventas. Toca una pila para ver su origen.':'Viajes de los últimos 30 días descargados en cada pila.'}</p>`)}
  if(k==='dias'){const n=rango==='hoy'?14:+rango,d0=addDays(hoy(),1-n);return tablaGrupo('Por día (últimos '+n+' días)',agrupar(DB.viajes.filter(v=>v.fecha>=d0),v=>v.fecha,v=>v.fecha).sort((a,b)=>a.k<b.k?1:-1))}
  if(k==='horas')return tablaGrupo('Llegadas por hora (hoy)',agrupar(vs,v=>v.hora.slice(0,2),v=>v.hora.slice(0,2)+':00 a '+v.hora.slice(0,2)+':59'));
  if(k==='alertas'){const al=alertas(vs);return hoja('Alertas ('+al.length+')','<div class="lista">'+(al.map(([c,tx,id])=>alertaFila(c,tx,id)).join('')||'<p class="vacio">Sin alertas.</p>')+'</div>')}
  if(k==='calidad')return tablaGrupo('Calidad por tipo ('+per+')',agrupar(vs.filter(v=>v.lab),v=>v.lab.tipoReal,v=>T(v.lab.tipoReal).nombre,v=>{const s=T(v.lab.tipoReal).spec;return'máx. hum '+s.hum+' %, cen '+s.cen+' %, az '+s.az+' %'+(s.fsi?', FSI mín '+s.fsi:'')}));
  if(k==='conciliacion')return hoja('Conciliación ('+per+')',`<div class="lista">${etapas.map(e=>`<button class="grow click" data-amp="etapa:${e.k}"><span class="g1"><b>${esc(e.n)}</b></span><span class="g2"><span>${e.vs.length} viajes</span><span>${fT(sumT(e.vs))}</span></span><span class="g3">${e.falta.length?`<span class="chip c-warn">Faltan ${e.falta.length}</span>`:(e.vs.length&&e.k!=='entrada'?'<span class="chip c-ok">Completo</span>':'')}</span></button>`).join('')}</div>
   <div class="card" style="margin-top:4px"><dl class="kv"><dt>Valor de compra</dt><dd>${fCOP(sumVal(done))}</dd><dt>Liquidado</dt><dd>${fCOP(sumVal(done.filter(v=>v.liq)))}</dd><dt>Por liquidar</dt><dd>${fCOP(sumVal(done.filter(v=>!v.liq)))}</dd><dt>Descuentos por calidad</dt><dd>${fCOP(done.reduce((s,v)=>s+valor(v).desc,0))}</dd></dl></div>`);
}

let PREV=null;
function fichaViaje(id){
  const v=DB.viajes.find(x=>x.id===id);if(!v)return;PREV=$('#modal').classList.contains('on')&&$('#mbox').classList.contains('full')?{html:$('#mbox').innerHTML,full:true}:null;const p=P(v.prov),m=M(v.mina),e=estado(v),val=valor(v);
  modal(`<div class="row" style="justify-content:space-between;margin-bottom:16px"><h2 style="margin:0">${esc(v.id)}</h2>${PREV?`<button data-back class="ic">${svg('back')}Volver</button>`:'<button data-close>Cerrar</button>'}</div>
  <div class="ticket"><div class="qr">${qrSvg(v.id)}</div><dl class="kv" style="flex:1">
  <dt>Estado</dt><dd><span class="chip ${e[1]}">${e[0]}</span></dd><dt>Fecha</dt><dd>${esc(v.fecha)} ${esc(v.hora)}</dd><dt>Placa</dt><dd><span class="pla">${esc(v.placa)}</span></dd>
  <dt>Proveedor</dt><dd>${esc(p.nombre)}</dd><dt>Mina</dt><dd>${esc(m.nombre)}, ${esc(m.municipio)}</dd><dt>Título</dt><dd>${esc(m.titulo)}</dd><dt>Certificado origen</dt><dd>${esc(v.cert)}</dd></dl></div>
  <h3 class="sec">Pesaje</h3><dl class="kv"><dt>Entrada</dt><dd>${fKg(v.pe)}</dd><dt>Salida (tara)</dt><dd>${v.ps!=null?fKg(v.ps):'Pendiente'}</dd><dt>Neto</dt><dd>${v.ps!=null?fKg(neto(v)):'–'}</dd></dl>
  <h3 class="sec">Laboratorio</h3>${v.lab?`<dl class="kv"><dt>Declarado</dt><dd>${esc(T(v.tipoDecl).nombre)}</dd><dt>Según análisis</dt><dd>${esc(T(v.lab.tipoReal).nombre)}</dd>
  <dt>Humedad</dt><dd>${f1(v.lab.hum)} %</dd><dt>Cenizas</dt><dd>${f1(v.lab.cen)} %</dd><dt>Volátiles</dt><dd>${f1(v.lab.mv)} %</dd><dt>Azufre</dt><dd>${f1(v.lab.az)} %</dd><dt>Poder calorífico</dt><dd>${v.lab.pc?Number(v.lab.pc).toLocaleString('es-CO')+' kcal/kg':'–'}</dd><dt>FSI</dt><dd>${f1(v.lab.fsi)}</dd><dt>Resultado</dt><dd>${semChip(v.lab)}</dd></dl>`:'<p class="mut">Pendiente de análisis.</p>'}
  <h3 class="sec">Patio y pago</h3><dl class="kv"><dt>Pila</dt><dd>${v.pila?esc(PI(v.pila).nombre):'Sin asignar'}</dd><dt>Valor bruto</dt><dd>${fCOP(val.bruto)}</dd><dt>Descuento calidad</dt><dd>${fCOP(val.desc)}</dd><dt>A pagar</dt><dd>${fCOP(val.neto)}</dd><dt>Precio aplicado</dt><dd>${v.lab&&v.lab.precio!=null?fCOP(v.lab.precio)+' / t':'—'}</dd><dt>Liquidación</dt><dd>${v.liq?esc((LIQS.find(l=>l.id===v.liq)||{}).numero||'Liquidado')+' (bloqueado)':'Pendiente'}</dd></dl>`);
}
/* ============ Resumen para WhatsApp (v3.7): el gerente elige periodo y secciones; imagen con barras y donas + texto ============ */
const WA_COL=['#e8572a','#2563eb','#16a34a','#d97706','#7c3aed','#0891b2','#64748b'];
const WA_SEC=[['cifras','Cifras principales'],['meta','Meta'],['tipos','Tipo de carbón'],['calidad','Calidad'],['proveedores','Proveedores'],['pendientes','Recepciones pendientes'],['pagos','Liquidaciones y pagos'],['alertas','Alertas']];
const waVeDinero=()=>['admin','gerente','contabilidad'].includes(rolAc())||(YO&&(YO.rol==='superadmin'||esEmpresa()));
let WA={r:null,sec:null};
function waPrefs(){if(WA.sec)return;let s=null;try{s=JSON.parse(localStorage.getItem('wa_secciones')||'null')}catch(e){}WA.sec=Array.isArray(s)?s:WA_SEC.map(x=>x[0])}
function datosResumen(r){
  const ant=rango;rango=r;let g;try{g=datosGerente()}finally{rango=ant}
  const{t,vs,done}=g,dias=r==='hoy'?1:+r,tons=sumT(done)/1000,meta=(DB.meta||0)*dias,pt={},pp={};
  done.forEach(v=>{const k=T(tipoDe(v)).nombre;pt[k]=(pt[k]||0)+neto(v)/1000;const n=P(v.prov).nombre;pp[n]=(pp[n]||0)+neto(v)/1000});
  const cal=[['Cumple',vs.filter(v=>v.lab&&v.lab.sem==='V').length,'#16a34a'],['Con castigo',vs.filter(v=>v.lab&&v.lab.sem==='A').length,'#d97706'],['Rechazado',vs.filter(v=>v.lab&&v.lab.sem==='R').length,'#dc2626'],['Sin análisis',vs.filter(v=>!v.lab).length,'#94a3b8']];
  const lq={bruto:0,desc:0,porLiq:0,porPagar:0,pagado:0};done.forEach(v=>{const x=valor(v);lq.bruto+=x.bruto;lq.desc+=x.desc;if(v.lab&&!v.liq)lq.porLiq+=x.neto});
  (LIQG||[]).forEach(l=>{if(l.estado==='pagada')lq.pagado+=+l.valor_neto;else if(l.estado==='cerrada')lq.porPagar+=+l.valor_neto});
  const porDia=[];if(dias>1)for(let i=dias-1;i>=0;i--){const f=addDays(t,-i);porDia.push([f,sumT(done.filter(v=>v.fecha===f))/1000])}
  const d0=dias>1?addDays(t,1-dias):t;
  return{r,t,d0,dias,vs,done,tons,meta,pct:meta?Math.round(tons/meta*100):0,porDia,
    tipos:Object.entries(pt).sort((a,b)=>b[1]-a[1]),provs:Object.entries(pp).sort((a,b)=>b[1]-a[1]),cal,lq,
    pend:[['Dentro del acopio',vs.filter(v=>v.ps==null).length],['Sin pila asignada',vs.filter(v=>!v.pila&&!(v.lab&&v.lab.sem==='R')).length],['Sin análisis',vs.filter(v=>!v.lab).length]],
    rech:vs.filter(v=>v.lab&&v.lab.sem==='R').length,proc:vs.filter(v=>estado(v)[1]==='c-info').length,alertas:alertas(vs),
    emp:($('#empNombre')||{}).textContent||'Acopio de carbón',ac:AC?AC.nombre+', '+AC.codigo:''};
}
const MES_WA=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const fechaLarga=f=>{const[y,m,d]=f.split('-');return(+d)+' de '+MES_WA[+m-1]+' de '+y};
const periodoTxt=d=>d.dias===1?fechaLarga(d.t):'Del '+fechaLarga(d.d0).replace(/ de \d{4}$/,'')+' al '+fechaLarga(d.t);
const fM=v=>'$ '+(v/1e6).toLocaleString('es-CO',{maximumFractionDigits:v<1e7?1:0})+' M';
function textoResumen(d,sec){
  const L=[`*${d.emp}*`,`${d.ac}${d.ac?' — ':''}${periodoTxt(d)}`];const on=k=>sec.includes(k);
  if(on('cifras'))L.push('',`Recibido: ${fT(d.tons*1000)}`,`Viajes: ${d.vs.length} · En proceso: ${d.proc} · Rechazados: ${d.rech}`);
  if(on('meta'))L.push(`Meta: ${d.pct} % de ${d.meta.toLocaleString('es-CO')} t`);
  if(on('tipos')&&d.tipos.length)L.push('','*Por tipo de carbón*',...d.tipos.map(([k,v])=>`• ${k}: ${fT(v*1000)}`));
  if(on('calidad'))L.push('','*Calidad*',...d.cal.filter(c=>c[1]).map(c=>`• ${c[0]}: ${c[1]}`));
  if(on('proveedores')&&d.provs.length)L.push('','*Proveedores*',...d.provs.slice(0,5).map(([k,v])=>`• ${k}: ${fT(v*1000)}`));
  if(on('pendientes'))L.push('','*Pendientes*',...d.pend.map(p=>`• ${p[0]}: ${p[1]}`));
  if(on('pagos')&&waVeDinero())L.push('','*Pagos*',`• Valor de compra: ${fCOP(d.lq.bruto)}`,`• Descuentos por calidad: ${fCOP(d.lq.desc)}`,`• Por liquidar: ${fCOP(d.lq.porLiq)}`,`• Liquidado sin pagar: ${fCOP(d.lq.porPagar)}`,`• Pagado: ${fCOP(d.lq.pagado)}`);
  if(on('alertas')){const b=d.alertas.filter(a=>a[0]==='bad');L.push('',`*Alertas críticas: ${b.length}*`,...b.slice(0,5).map(a=>'• '+a[1]))}
  return L.join('\n');
}
function imagenResumen(d,sec){
  const W=1080,F='"Archivo Variable","Archivo",system-ui,sans-serif',FD='"Bricolage Grotesque Variable","Bricolage Grotesque","Archivo",system-ui,sans-serif',on=k=>sec.includes(k);
  const n1=v=>v.toLocaleString('es-CO',{maximumFractionDigits:1});
  const B=[];   // bloques: {h, half, draw(x,X,Y,w)}
  if(on('cifras'))B.push({h:150,draw(x,X,Y,w,u){const kp=[['Recibido',n1(d.tons)+' t','#111827'],['Viajes',String(d.vs.length),'#2563eb'],['Rechazados',String(d.rech),d.rech?'#dc2626':'#111827'],['Alertas críticas',String(d.alertas.filter(a=>a[0]==='bad').length),d.alertas.some(a=>a[0]==='bad')?'#dc2626':'#16a34a']];
    const cw=(w-60)/4;kp.forEach(([l,v,col],i)=>{const cx=X+i*(cw+20);u.rr(cx,Y,cw,150,22,'#ffffff','#e5e7eb');u.tx(l,cx+22,Y+46,26,'#4b5563',600);u.tx(v,cx+22,Y+118,v.length>7?44:56,col,800,'left',FD)})}});
  if(on('meta'))B.push(d.dias===1?{h:440,half:true,draw(x,X,Y,w,u){u.panel(X,Y,w,440,'Meta del día');const pm=Math.min(100,d.pct);u.dona(X+w/2,Y+250,140,44,[[pm,d.pct>=100?'#16a34a':'#e8572a'],[100-pm,'#e5e7eb']],d.pct+' %','de '+d.meta.toLocaleString('es-CO')+' t')}}
    :{h:470,draw(x,X,Y,w,u){u.panel(X,Y,w,470,'Toneladas por día frente a la meta');const md=DB.meta||0,mx=Math.max(md*1.15,...d.porDia.map(p=>p[1]),1),px=X+40,pw=w-80,py=Y+90,ph=260,bw=pw/d.porDia.length;
      d.porDia.forEach(([f,v],i)=>{const h=v/mx*ph;u.rr(px+i*bw+bw*0.15,py+ph-h,bw*0.7,Math.max(h,2),Math.min(8,bw*0.3),v>=md?'#16a34a':'#e8572a');if(d.porDia.length<=10||i%5===0||i===d.porDia.length-1)u.tx(String(+f.slice(8)),px+i*bw+bw/2,py+ph+32,20,'#6b7280',600,'center')});
      const ly=py+ph-md/mx*ph;x.setLineDash([10,8]);x.strokeStyle='#111827';x.lineWidth=2;x.beginPath();x.moveTo(px,ly);x.lineTo(px+pw,ly);x.stroke();x.setLineDash([]);u.tx('Meta '+md.toLocaleString('es-CO')+' t/día',px+pw,ly-10,20,'#111827',700,'right');
      u.tx(d.pct+' % de la meta del periodo ('+n1(d.tons)+' de '+d.meta.toLocaleString('es-CO')+' t)',X+30,Y+440,22,'#374151',600)}});
  const leyenda=(u,X,Y,w,items,tot)=>items.forEach(([k,v,col],i)=>{const yy=Y+i*30;x0.fillStyle=col;x0.beginPath();x0.arc(X+12,yy-8,8,0,Math.PI*2);x0.fill();u.tx(u.corta(k,w-120,22),X+30,yy,22,'#374151',600);u.tx(tot?Math.round(v/tot*100)+' %':String(v),X+w-10,yy,22,'#111827',700,'right')});
  let x0;
  if(on('tipos'))B.push({h:440,half:true,draw(x,X,Y,w,u){u.panel(X,Y,w,440,'Por tipo de carbón');const tp=d.tipos.slice(0,5).map(([k,v],i)=>[k,v,WA_COL[i]]);
    if(tp.length){if(w>600){u.dona(X+w*0.3,Y+250,120,40,tp.map(p=>[p[1],p[2]]),n1(d.tons),'toneladas');leyenda(u,X+w*0.56,Y+250-tp.length*15+8,w*0.4,tp,d.tons)}else{u.dona(X+w/2,Y+200,100,36,tp.map(p=>[p[1],p[2]]),n1(d.tons),'toneladas');leyenda(u,X+30,Y+335,w-50,tp.slice(0,4),d.tons)}}else u.dona(X+w/2,Y+240,115,38,[],'0','sin carbón')}});
  if(on('calidad'))B.push({h:440,half:true,draw(x,X,Y,w,u){u.panel(X,Y,w,440,'Calidad de los viajes');const c=d.cal.filter(z=>z[1]),tot=c.reduce((s,z)=>s+z[1],0);
    if(w>600){u.dona(X+w*0.3,Y+250,120,40,c.map(z=>[z[1],z[2]]),String(tot),'viajes');leyenda(u,X+w*0.56,Y+250-c.length*15+8,w*0.4,c,0)}else{u.dona(X+w/2,Y+200,100,36,c.map(z=>[z[1],z[2]]),String(tot),'viajes');leyenda(u,X+30,Y+335,w-50,c,0)}}});
  const barras=(titulo,items,fmt,colores)=>({h:110+Math.max(1,items.length)*44,draw(x,X,Y,w,u){const h=110+Math.max(1,items.length)*44;u.panel(X,Y,w,h,titulo);
    if(!items.length){u.tx('Sin datos en este periodo.',X+30,Y+110,24,'#6b7280',500);return}const mx=Math.max(...items.map(i=>i[1]),1),lx=X+30,bx=X+Math.round(w*0.38),bw=w-Math.round(w*0.38)-170;
    items.forEach(([k,v],i)=>{const yy=Y+86+i*44;u.tx(u.corta(k,bx-lx-16,24),lx,yy+22,24,'#374151',600);u.rr(bx,yy+4,bw,24,12,'#eef0f3');if(v>0)u.rr(bx,yy+4,Math.max(24,bw*v/mx),24,12,colores?colores[i]:(i===0?'#e8572a':'#f59e6b'));u.tx(fmt(v),X+w-30,yy+23,24,'#111827',700,'right')})}});
  if(on('proveedores'))B.push(barras('Toneladas por proveedor',d.provs.slice(0,5),v=>n1(v)+' t'));
  if(on('pendientes'))B.push(barras('Recepciones pendientes',d.pend,v=>String(v),['#2563eb','#d97706','#7c3aed']));
  if(on('pagos')&&waVeDinero()){const l=d.lq;B.push(barras('Liquidaciones y pagos',[['Valor de compra',l.bruto],['Descuentos por calidad',l.desc],['Por liquidar',l.porLiq],['Liquidado sin pagar',l.porPagar],['Pagado',l.pagado]],fM,['#111827','#dc2626','#2563eb','#d97706','#16a34a']))}
  if(on('alertas')){const al=d.alertas.slice(0,5);B.push({h:110+Math.max(1,al.length)*44,draw(x,X,Y,w,u){u.panel(X,Y,w,110+Math.max(1,al.length)*44,'Alertas ('+d.alertas.length+')');
    if(!al.length){u.tx('Sin alertas en este periodo.',X+30,Y+110,24,'#16a34a',600);return}al.forEach(([c,t2],i)=>{const yy=Y+86+i*44;x.fillStyle=c==='bad'?'#dc2626':'#d97706';x.beginPath();x.arc(X+40,yy+16,9,0,Math.PI*2);x.fill();u.tx(u.corta(t2,w-110,23),X+62,yy+24,23,'#374151',500)})}})}
  // acomodo: bloques "half" consecutivos van de a dos
  const filas=[];for(let i=0;i<B.length;i++){if(B[i].half&&B[i+1]&&B[i+1].half){filas.push([B[i],B[i+1]]);i++}else filas.push([B[i]])}
  const top=270,gap=24,H=top+filas.reduce((s,f)=>s+Math.max(...f.map(b=>b.h))+gap,0)+50;
  const c=document.createElement('canvas');c.width=W;c.height=Math.max(H,520);const x=c.getContext('2d');x0=x;
  const u={tx(s,X,Y,sz,col,w=500,al='left',f=F){x.font=`${w} ${sz}px ${f}`;x.fillStyle=col;x.textAlign=al;x.fillText(s,X,Y)},
    rr(X,Y,w,h,r,col,st){x.beginPath();x.roundRect(X,Y,w,h,r);if(col){x.fillStyle=col;x.fill()}if(st){x.strokeStyle=st;x.lineWidth=2;x.stroke()}},
    corta(s,max,sz,w=500){x.font=`${w} ${sz}px ${F}`;if(x.measureText(s).width<=max)return s;while(s.length>1&&x.measureText(s+'…').width>max)s=s.slice(0,-1);return s+'…'},
    panel(X,Y,w,h,t2){u.rr(X,Y,w,h,26,'#ffffff','#e5e7eb');u.tx(u.corta(t2,w-60,30,700),X+30,Y+52,30,'#111827',700,'left',FD)},
    dona(cx,cy,r,gr,partes,centro,sub){let a=-Math.PI/2;const tot=partes.reduce((s,p)=>s+p[0],0);x.lineWidth=gr;x.strokeStyle='#e5e7eb';x.beginPath();x.arc(cx,cy,r,0,Math.PI*2);x.stroke();
      if(tot>0)partes.forEach(([v,col])=>{if(!v)return;const b=a+Math.PI*2*v/tot;x.strokeStyle=col;x.beginPath();x.arc(cx,cy,r,a,b);x.stroke();a=b});
      u.tx(centro,cx,cy+14,r<120&&centro.length>3?42:centro.length>5?50:60,'#111827',800,'center',FD);if(sub)u.tx(sub,cx,cy+52,22,'#4b5563',600,'center')}};
  x.fillStyle='#f3f4f6';x.fillRect(0,0,W,c.height);
  const g=x.createLinearGradient(0,0,W,250);g.addColorStop(0,'#111827');g.addColorStop(1,'#1f2937');x.fillStyle=g;x.fillRect(0,0,W,236);x.fillStyle='#e8572a';x.fillRect(0,232,W,6);
  u.tx(d.dias===1?'Resumen del día':'Resumen de los últimos '+d.dias+' días',60,74,30,'#9ca3af',600);
  u.tx(u.corta(d.emp,960,54,800),60,140,54,'#ffffff',800,'left',FD);
  u.tx(u.corta((d.ac?d.ac+'  |  ':'')+periodoTxt(d),960,28),60,192,28,'#d1d5db',500);
  let Y=top;filas.forEach(f=>{const w=f.length===2?468:960;f.forEach((b,i)=>b.draw(x,60+i*(w+24),Y,w,u));Y+=Math.max(...f.map(b=>b.h))+gap});
  if(!B.length)u.tx('Elige al menos una sección.',W/2,Y+60,28,'#6b7280',500,'center');
  u.tx('Acopio de carbón  |  trazabilidad, calidad y pago justo',W/2,c.height-22,22,'#6b7280',500,'center');
  return c;
}
async function resumenWa(){
  waPrefs();if(!WA.r)WA.r=rango;
  const secs=WA_SEC.filter(([k])=>k!=='pagos'||waVeDinero());
  modal(`<h2>Resumen para WhatsApp</h2>
  <p class="mut">Elige el periodo y lo que quieres enviar; la imagen se arma con barras y donas.</p>
  <div class="seg wa-per" role="group" aria-label="Periodo del resumen">${[['hoy','Hoy'],['7','7 días'],['30','30 días']].map(([k,l])=>`<button data-war="${k}" class="${WA.r===k?'on':''}" aria-pressed="${WA.r===k}">${l}</button>`).join('')}</div>
  <div class="wa-sec">${secs.map(([k,l])=>`<label><input type="checkbox" data-was="${k}" ${WA.sec.includes(k)?'checked':''}><span>${l}</span></label>`).join('')}</div>
  <div class="row wa-acc" id="waAcc"></div>
  <img class="wa-img" id="waImg" alt="Resumen con gráficas de barras y donas">`);
  const pinta=async()=>{
    const sec=WA.sec.filter(k=>secs.some(s=>s[0]===k)),d=datosResumen(WA.r),txt=textoResumen(d,sec);
    try{await document.fonts.ready}catch(e){}
    const c=imagenResumen(d,sec),url=c.toDataURL('image/png'),nom='resumen-acopio-'+(d.dias===1?d.t:d.d0+'-a-'+d.t)+'.png';
    const blob=await new Promise(r=>c.toBlob(r,'image/png')),file=blob&&typeof File==='function'?new File([blob],nom,{type:'image/png'}):null;
    const comparte=!!(file&&navigator.canShare&&navigator.canShare({files:[file]}));
    if(!$('#waImg'))return;$('#waImg').src=url;
    $('#waAcc').innerHTML=`${comparte?`<button class="pri" id="shWa">${svg('wa')}Enviar por WhatsApp</button>`:`<button class="pri" id="ciWa">Copiar imagen</button>`}<a href="${url}" download="${nom}"><button class="ic">Descargar imagen</button></a><button id="cpWa">Copiar texto</button><button data-close>Cerrar</button>`;
    $('#cpWa').onclick=()=>navigator.clipboard.writeText(txt).then(()=>toast('Texto copiado'),()=>toast('No se pudo copiar'));
    if(comparte)$('#shWa').onclick=()=>navigator.share({files:[file],text:txt,title:'Resumen del acopio'}).catch(e=>{if(e&&e.name!=='AbortError')toast('No se pudo compartir')});
    else $('#ciWa').onclick=()=>{try{navigator.clipboard.write([new ClipboardItem({'image/png':blob})]).then(()=>toast('Imagen copiada: pégala en WhatsApp'),()=>toast('Usa "Descargar imagen"'))}catch(e){toast('Usa "Descargar imagen"')}};
  };
  $('#mbox').querySelectorAll('[data-war]').forEach(b=>b.onclick=()=>{WA.r=b.dataset.war;$('#mbox').querySelectorAll('[data-war]').forEach(z=>{z.classList.toggle('on',z===b);z.setAttribute('aria-pressed',z===b)});pinta()});
  $('#mbox').querySelectorAll('[data-was]').forEach(i=>i.onchange=()=>{WA.sec=[...$('#mbox').querySelectorAll('[data-was]:checked')].map(z=>z.dataset.was);try{localStorage.setItem('wa_secciones',JSON.stringify(WA.sec))}catch(e){}pinta()});
  await pinta();
}

function vBascula(){
  const ve=V(bState.placa),dentro=DB.viajes.filter(v=>v.ps==null);let info='',sal='';
  if(bState.modo==='entrada'&&bState.placa&&!ve)info=`<div class="block aviso">La placa ${esc(bState.placa)} no está registrada.</div>${ed('vehiculos')?'<button class="dark" id="regV">Registrar vehículo nuevo</button>':'<p class="mut">Báscula o el administrador de la empresa registran el vehículo; luego vuelve a escribir la placa.</p>'}`;
  if(bState.modo==='entrada'&&ve){
    const p=P(ve.prov),minas=DB.minas.filter(m=>m.prov===p.id);if(!bState.mina)bState.mina=ve.mina||(minas[0]&&minas[0].id);const m=M(bState.mina);if(!bState.tipo||!m.tipos.includes(bState.tipo))bState.tipo=m.def||m.tipos[0];
    const bl=bloqueo(p.id,m.id),ad=dentro.find(v=>v.placa===ve.placa);if(ad)bl.push('el vehículo ya está adentro (viaje '+ad.id+', entró a las '+ad.hora+'). Registra primero su pesaje de salida');
    info=`<div class="veh"><span class="pla">${esc(ve.placa)}</span><span><b>${esc(p.nombre)}</b><span class="mut">${esc(ve.clase)}, tara ${fKg(ve.tara)}. Título ${esc(m.titulo)}, ${esc(m.municipio)}</span></span></div>
    <div class="campo"><label for="selMina">Mina de origen</label><select id="selMina">${minas.map(x=>`<option value="${x.id}" ${x.id===m.id?'selected':''}>${esc(x.nombre)} (${esc(x.municipio)})</option>`).join('')}</select></div>
    <div class="campo"><label id="lbTipo">Tipo de carbón declarado</label><div class="tipos" role="group" aria-labelledby="lbTipo">${m.tipos.map(id=>`<button data-tipo="${esc(id)}" class="${id===bState.tipo?'on':''}" aria-pressed="${id===bState.tipo}" title="${esc(T(id).nombre)}">${esc(id)}</button>`).join('')}</div><div class="mut" style="margin-top:4px">${esc(T(bState.tipo).nombre)}</div></div>
    <div class="campo"><label for="inCert">Certificado de origen</label><input id="inCert" placeholder="Número del certificado" value="${esc(bState.cert||'')}"></div>
    ${bl.length?bl.map(x=>`<div class="block">Recepción bloqueada: ${esc(x)}</div>`).join(''):`<div class="okdoc">${svg('chk')}RUCOM y título vigentes</div>`}
    <div class="dock"><button class="pri cta" id="capE" ${bl.length?'disabled':''}>Capturar peso y crear viaje</button></div>`;
  }
  if(bState.modo==='salida')sal=dentro.length?`<label for="selSal">Camión que sale</label><select id="selSal"><option value="">Elige el viaje…</option>${dentro.map(v=>`<option value="${esc(v.id)}" ${v.id===bState.salidaId?'selected':''}>${esc(v.placa)}, entró ${esc(v.hora)} (${esc(v.id)})</option>`).join('')}</select>
    <div class="dock"><button class="pri cta" id="capS" disabled>Capturar tara y cerrar pesaje</button></div>`:'<p class="vacio">No hay camiones pendientes de salida.</p>';
  $('#view').innerHTML=`<div class="cab"><div><h1>Báscula</h1><div class="mut">${dentro.length} ${dentro.length===1?'camión':'camiones'} dentro del acopio</div></div></div>
  <div class="basc"><div class="anim" style="grid-area:ind">
    <div class="ind" aria-live="polite"><div class="w" id="peso">0</div><div class="st2"><span><span class="led" id="led"></span><span id="est">Vacía</span></span><span>kg, modo ${esc(Bascula.modo.toLowerCase())}</span></div></div></div>
   <div class="card anim" style="grid-area:form;margin:0"><div class="seg" role="group" aria-label="Tipo de pesaje"><button data-m="entrada" class="${bState.modo==='entrada'?'on':''}" aria-pressed="${bState.modo==='entrada'}">Entrada</button><button data-m="salida" class="${bState.modo==='salida'?'on':''}" aria-pressed="${bState.modo==='salida'}">Salida (${dentro.length} dentro)</button></div>
    ${bState.modo==='entrada'?`<label for="inPl">Placa (escanear QR del camión o escribir)</label>
     <div class="placa"><input id="inPl" list="dlPl" value="${esc(bState.placa)}" placeholder="TSK412" autocomplete="off"><button id="btnPl">Buscar</button></div>
     <datalist id="dlPl">${DB.vehiculos.map(v=>`<option value="${esc(v.placa)}">`).join('')}</datalist><div style="margin-top:16px">${info}</div>`:sal}</div>
   <div class="card sim" style="grid-area:sim;margin:0"><h3>Simulador de báscula</h3><p class="mut">Reemplaza la báscula real mientras hacemos pruebas. Los viajes sí se guardan en la base de datos.</p>
     <div class="row"><button class="dark" id="simLl">Simular llegada de camión</button><button id="simBaj">Bajar camión</button></div></div></div>`;
  pintarPeso(Bascula.peso,Bascula.estable);
}
let ocupado=false;
function pintarPeso(p,e){const w=$('#peso');if(!w)return;w.textContent=p.toLocaleString('es-CO');$('#led').className='led '+(p===0?'':e?'on':'mv');$('#est').textContent=p===0?'Vacía':e?'Estable':'Moviendo';
  const c=$('#capE')||$('#capS');if(c)c.disabled=ocupado||!(e&&p>0)||(c.id==='capE'&&!!document.querySelector('.block:not(.aviso)'))||(c.id==='capS'&&!bState.salidaId)}
Bascula.onCambio(pintarPeso);
function identificar(pl){bState.placa=pl.toUpperCase().replace(/[^A-Z0-9]/g,'');bState.mina=null;bState.tipo=null;bState.cert='';const ve=V(bState.placa);
  if(ve){const carga=ve.clase==='Tractomula'?30000+rnd()*4000:16000+rnd()*3300;BasculaSimulada.subir(Math.round((ve.tara+carga)/10)*10)}vBascula()}
async function crearViaje(){
  const ve=V(bState.placa),m=M(bState.mina);if(!ve||!Bascula.estable||Bascula.peso<=0||ocupado)return;
  {const ad=DB.viajes.find(v=>v.placa===ve.placa&&v.ps==null);if(ad){toast('El vehículo '+ve.placa+' ya está adentro (viaje '+ad.id+'): registra primero su salida');return}}
  ocupado=true;const peso=Bascula.peso,cert=($('#inCert')||{}).value||null;
  try{
    const r=await q(sb.from('viajes').insert({acopio_id:ACID(),placa:ve.placa,proveedor_id:ve.prov,mina_id:m.id,tipo_declarado:bState.tipo,peso_entrada_kg:peso,certificado_origen:cert,origen_pesaje:'simulado'}).select('*, analisis_lab(*)').single());
    sb.from('pesajes_bascula').insert({acopio_id:ACID(),origen:'simulado',placa:ve.placa,tipo:'entrada',peso_kg:peso,viaje_id:r.id}).then(()=>{});
    const v=mapViaje(r);DB.viajes.push(v);bState={modo:'entrada',placa:'',mina:null,tipo:null,salidaId:null};BasculaSimulada.bajar();vBascula();
    modal(`<h2>Viaje creado</h2><p class="mut">Imprime dos etiquetas: una para el conductor y otra para la bolsa de la muestra.</p>
    <div class="ticket"><div class="qr">${qrSvg(v.id)}</div><dl class="kv" style="flex:1"><dt>Viaje</dt><dd>${esc(v.id)}</dd><dt>Placa</dt><dd>${esc(v.placa)}</dd><dt>Proveedor</dt><dd>${esc(P(v.prov).nombre)}</dd><dt>Tipo</dt><dd>${esc(T(v.tipoDecl).nombre)}</dd><dt>Peso entrada</dt><dd>${fKg(v.pe)}</dd></dl></div>
    <div class="row" style="margin-top:16px"><button class="pri" data-close>Listo</button></div>`);
  }catch(e){}finally{ocupado=false}
}
async function cerrarSalida(){
  const v=DB.viajes.find(x=>x.id===bState.salidaId);if(!v||!Bascula.estable||Bascula.peso<=0||ocupado)return;
  if(Bascula.peso>=v.pe){toast('El peso de salida no puede ser mayor o igual al de entrada');return}
  ocupado=true;const peso=Bascula.peso;
  try{await q(sb.from('viajes').update({peso_salida_kg:peso,hora_salida:new Date().toISOString()}).eq('id',v.id));
    sb.from('pesajes_bascula').insert({acopio_id:ACID(),origen:'simulado',placa:v.placa,tipo:'salida',peso_kg:peso,viaje_id:v.id}).then(()=>{});
    v.ps=peso;bState.salidaId=null;BasculaSimulada.bajar();vBascula();toast(v.id+': peso neto '+fKg(neto(v)));
  }catch(e){}finally{ocupado=false}
}
function formVehiculo(pl){
  if(!DB.minas.length){toast('Primero registra proveedores y minas en Fichas');return}
  modal(`<h2>Registrar vehículo</h2><form id="fV"><div class="f2">
  <div><label>Placa</label><input name="placa" required value="${esc(pl||'')}" style="text-transform:uppercase"></div>
  <div><label>Mina habitual</label><select name="mina">${DB.minas.map(m=>`<option value="${m.id}">${esc(m.nombre)} (${esc(P(m.prov).nombre)})</option>`).join('')}</select></div>
  <div><label>Clase</label><select name="clase"><option>Doble troque</option><option>Tractomula</option><option>Sencillo</option></select></div>
  <div><label>Tara (kg)</label><input name="tara" type="number" required min="2000" value="12500"></div></div>
  <div class="row" style="margin-top:16px"><button class="pri">Guardar</button><button type="button" data-close>Cancelar</button></div></form>`);
}

let labSel=null;
function vLab(){
  const pend=DB.viajes.filter(v=>!v.lab).slice().reverse(),v=labSel&&DB.viajes.find(x=>x.id===labSel),t=hoy();
  const hechos=DB.viajes.filter(x=>x.lab&&x.fecha===t),rh=hechos.filter(x=>x.lab.sem==='R').length,cast=hechos.length?hechos.reduce((a,x)=>a+Math.min(100,x.lab.castigo),0)/hechos.length:0;
  const sp=v&&T(v.tipoDecl).spec,lim={hum:sp&&['≤',sp.hum],cen:sp&&['≤',sp.cen],az:sp&&['≤',sp.az],fsi:sp&&sp.fsi?['≥',sp.fsi]:null};
  $('#view').innerHTML=`<div class="cab"><div><h1>Laboratorio</h1><div class="mut">${pend.length} muestra${pend.length===1?'':'s'} por analizar</div></div></div>
  <div class="kp anim" style="margin-bottom:16px">
   <div class="k ${pend.length?'w':''}"><div class="v">${cnt(pend.length,'n',pend.length)}</div><div class="t">Por analizar</div></div>
   <div class="k"><div class="v">${cnt(hechos.length,'n',hechos.length)}</div><div class="t">Analizadas hoy</div></div>
   <div class="k ${rh?'r':''}"><div class="v">${cnt(rh,'n',rh)}</div><div class="t">Rechazadas hoy</div></div>
   <div class="k"><div class="v">${cnt(cast,'pct',Math.round(cast)+' %')}</div><div class="t">Castigo promedio hoy</div></div></div>
  <div class="dos">
  <div class="card anim" style="margin:0"><h3>Cola de muestras</h3>
   <label for="selLab">Escanear QR de la bolsa o elegir</label><select id="selLab"><option value="">Elige la muestra…</option>${pend.map(x=>`<option value="${esc(x.id)}" ${x.id===labSel?'selected':''}>${esc(x.placa)}, ${esc(T(x.tipoDecl).nombre)} (${esc(x.id)})</option>`).join('')}</select>
   <div class="cola">${pend.slice(0,10).map(x=>`<button class="vj ${x.id===labSel?'sel':''}" data-lab="${esc(x.id)}" aria-pressed="${x.id===labSel}"><span class="pla">${esc(x.placa)}</span><span class="d"><b>${esc(P(x.prov).nombre)}</b>Entró ${esc(x.fecha===t?x.hora:x.fecha.slice(5)+' '+x.hora)}, declarado ${esc(x.tipoDecl)}</span><span class="r">${x.ps!=null?fT(neto(x)):''}</span></button>`).join('')||'<p class="vacio">No hay muestras pendientes.</p>'}${pend.length>10?`<p class="mut" style="margin-top:4px">y ${pend.length-10} más en la lista de arriba</p>`:''}</div></div>
  <div class="card anim" style="margin:0">${v?`<div class="veh" style="margin-bottom:16px"><span class="pla">${esc(v.placa)}</span><span><b>${esc(P(v.prov).nombre)}</b><span class="mut">${esc(M(v.mina).nombre)}, declarado ${esc(T(v.tipoDecl).nombre)}</span></span></div>
   <h3>Resultados</h3><form id="fL"><div class="f2">
   ${[['hum','Humedad %'],['cen','Cenizas %'],['mv','Materia volátil %'],['az','Azufre %'],['pc','Poder calorífico kcal/kg'],['fsi','FSI (hinchamiento)']].map(([k,l])=>`<div class="fl" data-k="${k}"><label for="l_${k}">${l}${lim[k]?` <span class="lim">${lim[k][0]} ${String(lim[k][1]).replace('.',',')}</span>`:''}</label><input id="l_${k}" name="${k}" type="number" step="any" ${k==='pc'?'':'required'}></div>`).join('')}</div>
   <div id="labPrev" class="prev" aria-live="polite"></div>
   <div class="row" style="margin-top:16px"><button type="button" id="simLab">Simular resultado del equipo</button><button class="pri">Guardar y evaluar</button></div></form>
   <p class="demo">Especificación ${esc(v.tipoDecl)}: humedad ≤ ${sp.hum} %, cenizas ≤ ${sp.cen} %, azufre ≤ ${sp.az} %${sp.fsi?', FSI ≥ '+sp.fsi:''}. La vista previa es orientativa; el servidor calcula el resultado.</p>`:`<div class="vacio"><h3>Elige una muestra</h3>Toca una muestra de la cola o escanea el QR de la bolsa para registrar sus resultados.</div>`}</div></div>
  ${hechos.length?`<div class="card anim" style="margin-top:16px"><h3>Analizadas hoy (${hechos.length})</h3>${hechos.slice().reverse().slice(0,6).map(x=>vjFila(x,true)).join('')}</div>`:''}`;
  revisarLab();
}
function revisarLab(){const f=$('#fL'),v=labSel&&DB.viajes.find(x=>x.id===labSel);if(!f||!v)return;const g=k=>{const x=$('#l_'+k).value;return x===''?null:Number(x)};
  const tr=g('mv')!=null&&g('fsi')!=null?clasificar({mv:g('mv'),fsi:g('fsi')}):v.tipoDecl,sp=T(tr).spec,nota=tr!==v.tipoDecl?' Según el análisis es '+T(tr).nombre+' (se declaró '+T(v.tipoDecl).nombre+').':'';
  const malos=[];[['hum',sp.hum,1,'humedad'],['cen',sp.cen,1,'cenizas'],['az',sp.az,1,'azufre'],['fsi',sp.fsi,0,'FSI']].forEach(([k,l,mayor,n])=>{const x=g(k),bad=x!=null&&l&&(mayor?x>l:x<l);f.querySelector('[data-k="'+k+'"]').classList.toggle('fuera',!!bad);if(bad)malos.push(n)});
  const p=$('#labPrev'),lleno=['hum','cen','mv','az'].every(k=>g(k)!=null);
  p.className='prev '+(!lleno?'':malos.length?'warn':'ok');p.innerHTML=!lleno?'':malos.length?svg('warn')+'<span>Fuera de especificación de '+esc(tr)+': '+esc(malos.join(', '))+'. Puede tener castigo o rechazo.'+esc(nota)+'</span>':svg('chk')+'<span>Dentro de la especificación de '+esc(tr)+'.'+esc(nota)+'</span>'}
async function guardarLab(e){
  e.preventDefault();const v=DB.viajes.find(x=>x.id===labSel);if(!v||ocupado)return;const f=new FormData(e.target),n=k=>{const x=f.get(k);return x===''?null:Number(x)};
  ocupado=true;
  try{const r=await q(sb.from('analisis_lab').insert({viaje_id:v.id,humedad:n('hum'),cenizas:n('cen'),volatiles:n('mv'),azufre:n('az'),poder_calorifico:n('pc')==null?null:Math.round(n('pc')),fsi:n('fsi')}).select().single());
    v.lab=mapLab(r);
    const msg=v.lab.sem==='R'?'Rechazado por calidad':v.lab.sem==='A'?'Aceptado con castigo de '+f1(v.lab.castigo)+' %':'Cumple la especificación';
    modal(`<h2>${esc(v.id)}</h2><p style="font-size:20px">${semChip(v.lab)} ${esc(msg)}</p>${v.lab.tipoReal!==v.tipoDecl?`<div class="block aviso">Se declaró ${esc(T(v.tipoDecl).nombre)} y el análisis indica ${esc(T(v.lab.tipoReal).nombre)}. Queda como alerta para el gerente.</div>`:''}<button class="pri" data-close>Listo</button>`);
    labSel=null;vLab();
  }catch(e){}finally{ocupado=false}
}

let pagoR='30',LIQS=[];
const puedeLiquidar=()=>['admin','contabilidad'].includes(rolAc());
// Por liquidar: solo viajes completos (pesaje de salida, análisis y pila) que no estén en otra liquidación. Un rechazado entra aunque no tenga pila (se paga en $0). Igual que cerrar_liquidacion v2.7.
const porLiquidar=(v,desde,hasta)=>v.fecha>=desde&&v.fecha<=hasta&&v.lab&&v.ps!=null&&!v.liq&&(v.pila||v.lab.sem==='R');
async function vPagos(){
  cargando('Cargando liquidaciones…');
  try{LIQS=await q(sb.from('liquidaciones').select('*').eq('acopio_id',ACID()).order('creado_en',{ascending:false}).limit(200))}catch(e){return}
  if(vistaActual()!=='pagos')return;
  const t=hoy(),desde=pagoR==='hoy'?t:addDays(t,pagoR==='7'?-6:-29);
  const vs=DB.viajes.filter(v=>porLiquidar(v,desde,t)),pr={};
  vs.forEach(v=>{const x=pr[v.prov]=pr[v.prov]||{n:0,kg:0,b:0,d:0,r:0};const val=valor(v);x.n++;x.kg+=neto(v);x.b+=val.bruto;x.d+=val.desc;if(v.lab.sem==='R')x.r++});
  const tot=Object.values(pr).reduce((s,x)=>s+x.b-x.d,0),porPagar=LIQS.filter(l=>l.estado==='cerrada').reduce((s,l)=>s+ +l.valor_neto,0);
  const ok=puedeLiquidar(),pagado=LIQS.filter(l=>l.estado==='pagada').reduce((s,l)=>s+ +l.valor_neto,0),prs=Object.entries(pr).sort((a,b)=>(b[1].b-b[1].d)-(a[1].b-a[1].d)),mxP=Math.max(...prs.map(([,x])=>x.b),1);
  $('#view').innerHTML=`<div class="cab"><div><h1>Pagos a proveedores</h1><div class="mut">Por liquidar, liquidaciones y pagadas</div></div>
  <div class="cab-acc"><div class="seg" role="group" aria-label="Periodo por liquidar">${[['hoy','Hoy'],['7','7 días'],['30','30 días']].map(([k,l])=>`<button data-pr="${k}" class="${pagoR===k?'on':''}" aria-pressed="${pagoR===k}">${l}</button>`).join('')}</div></div></div>
  <div class="kpis anim"><div class="kpi hero"><div class="l">Por liquidar (${pagoR==='hoy'?'hoy':pagoR+' días'})</div><div class="v" style="font-size:clamp(26px,4vw,40px)">${cnt(tot,'cop',fCOP(tot))}</div><div class="d" style="color:var(--heromut)">${Object.keys(pr).length} proveedor${Object.keys(pr).length===1?'':'es'}</div></div>
   <div class="kpi tone-val"><div class="l">Liquidado sin pagar</div><div class="v" style="font-size:clamp(26px,4vw,40px);color:var(--val)">${cnt(porPagar,'cop',fCOP(porPagar))}</div><div class="d mut">${LIQS.filter(l=>l.estado==='cerrada').length} liquidación(es)</div></div>
   <div class="kpi tone-money"><div class="l">Pagado</div><div class="v" style="font-size:clamp(26px,4vw,40px);color:var(--money)">${cnt(pagado,'cop',fCOP(pagado))}</div><div class="d mut">${LIQS.filter(l=>l.estado==='pagada').length} liquidación(es)</div></div></div>
  ${prs.length?`<div class="card anim"><h3>A pagar por proveedor</h3><div class="pbars">${prs.map(([id,x])=>`<div><span class="n">${esc(P(id).nombre)}</span><span class="t2"><i class="gx" style="width:${((x.b-x.d)/mxP*100).toFixed(1)}%"></i>${x.d?`<u class="gx" style="width:${(x.d/mxP*100).toFixed(1)}%"></u>`:''}</span><b>${fCOP(x.b-x.d)}</b></div>`).join('')}</div><p class="demo">En color lo que se paga; rayado, el descuento por calidad.</p></div>`:''}
  <div class="card anim"><h3>Viajes por liquidar</h3><div class="scroll" tabindex="0"><table class="stack"><thead><tr><th>Proveedor</th><th class="num">Viajes</th><th class="num">Toneladas</th><th class="num">Valor bruto</th><th class="num">Desc. calidad</th><th class="num">A pagar</th><th></th></tr></thead><tbody>
  ${Object.entries(pr).sort((a,b)=>(b[1].b-b[1].d)-(a[1].b-a[1].d)).map(([id,x])=>`<tr><td>${esc(P(id).nombre)}${x.r?` <span class="chip c-bad">${x.r} rechazo${x.r>1?'s':''}</span>`:''}</td><td class="num">${x.n}</td><td class="num">${fT(x.kg)}</td><td class="num">${fCOP(x.b)}</td><td class="num">${fCOP(x.d)}</td><td class="num"><b>${fCOP(x.b-x.d)}</b></td>
   <td>${ok?`<button class="money" data-cerrar="${esc(id)}">Cerrar liquidación</button>`:''}</td></tr>`).join('')||'<tr><td colspan="7" class="mut">No hay viajes pendientes por liquidar en este periodo.</td></tr>'}
  </tbody></table></div>
  <p class="demo">Entran los viajes completos (peso neto, análisis y pila; los rechazados se pagan en $0) que aún no están en una liquidación, del ${esc(desde)} al ${esc(t)}. El valor usa el precio vigente cuando se hizo cada análisis. Al cerrar la liquidación, sus viajes quedan bloqueados: no se pueden cambiar pesos, origen ni análisis.${ok?'':' Solo el administrador o contabilidad pueden cerrar liquidaciones.'}</p></div>
  <div class="card anim"><h3>Liquidaciones cerradas</h3><div class="scroll" tabindex="0"><table class="stack"><thead><tr><th>Número</th><th>Proveedor</th><th>Periodo</th><th class="num">Viajes</th><th class="num">Toneladas</th><th class="num">A pagar</th><th>Estado</th><th></th></tr></thead><tbody>
  ${LIQS.map(l=>`<tr><td><b>${esc(l.numero)}</b></td><td>${esc(P(l.proveedor_id).nombre)}</td><td>${esc(l.desde)} a ${esc(l.hasta)}</td><td class="num">${l.viajes}</td><td class="num">${fT(l.toneladas*1000)}</td><td class="num"><b>${fCOP(l.valor_neto)}</b></td>
   <td>${l.estado==='pagada'?`<span class="chip c-money">Pagada ${esc(String(l.pagado_en||'').slice(0,10))}</span>`:'<span class="chip c-val">Por pagar</span>'}</td>
   <td><div class="row"><button data-liq="${l.id}">Ver</button>${ok&&l.estado==='cerrada'?`<button class="money" data-pagar="${l.id}">Marcar pagada</button>`:''}</div></td></tr>`).join('')||'<tr><td colspan="8" class="mut">Aún no hay liquidaciones.</td></tr>'}
  </tbody></table></div></div>`;
}
function confirmarCierre(prov){
  const t=hoy(),desde=pagoR==='hoy'?t:addDays(t,pagoR==='7'?-6:-29),vs=DB.viajes.filter(v=>v.prov===prov&&porLiquidar(v,desde,t));
  const b=vs.reduce((s,v)=>s+valor(v).bruto,0),d=vs.reduce((s,v)=>s+valor(v).desc,0),kg=vs.reduce((s,v)=>s+neto(v),0);
  modal(`<h2>Cerrar liquidación</h2><dl class="kv"><dt>Proveedor</dt><dd>${esc(P(prov).nombre)}</dd><dt>Periodo</dt><dd>${esc(desde)} a ${esc(t)}</dd><dt>Viajes</dt><dd>${vs.length}</dd><dt>Toneladas</dt><dd>${fT(kg)}</dd><dt>Valor bruto</dt><dd>${fCOP(b)}</dd><dt>Descuento calidad</dt><dd>${fCOP(d)}</dd><dt>A pagar</dt><dd>${fCOP(b-d)}</dd></dl>
  <p class="mut" style="margin-top:16px">Después de cerrar, estos viajes no se podrán modificar y el valor queda fijo aunque cambien los precios.</p>
  <div class="row"><button class="money" data-cerrarok="${esc(prov)}" data-desde="${esc(desde)}" data-hasta="${esc(t)}">Cerrar liquidación</button><button data-close>Cancelar</button></div>`);
}
async function verLiquidacion(id){
  const l=LIQS.find(x=>x.id===id);if(!l)return;let vs=[];
  try{vs=(await q(sb.from('viajes').select('*, analisis_lab(*)').eq('liquidacion_id',id).order('hora_entrada'))).map(mapViaje)}catch(e){return}
  const filas=vs.map(v=>{const x=valor(v);return[v.id,v.fecha,v.placa,v.lab.tipoReal,(neto(v)/1000).toFixed(2),Math.round(v.lab.precio||0),v.lab.castigo,Math.round(x.neto)]});
  modal(`<div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(l.numero)}</h2><button data-close>Cerrar</button></div>
  <dl class="kv" style="margin-top:8px"><dt>Proveedor</dt><dd>${esc(P(l.proveedor_id).nombre)}, NIT ${esc(P(l.proveedor_id).nit||'')}</dd><dt>Periodo</dt><dd>${esc(l.desde)} a ${esc(l.hasta)}</dd><dt>Viajes</dt><dd>${l.viajes}</dd><dt>Toneladas</dt><dd>${fT(l.toneladas*1000)}</dd>
  <dt>Valor bruto</dt><dd>${fCOP(l.valor_bruto)}</dd><dt>Descuento calidad</dt><dd>${fCOP(l.descuento)}</dd><dt>A pagar</dt><dd>${fCOP(l.valor_neto)}</dd><dt>Estado</dt><dd>${l.estado==='pagada'?'Pagada el '+esc(String(l.pagado_en).slice(0,10)):'Por pagar'}</dd><dt>Cerrada</dt><dd>${esc(String(l.creado_en).slice(0,16).replace('T',' '))}</dd></dl>
  <div class="scroll" style="margin-top:16px"><table><thead><tr><th>Viaje</th><th>Fecha</th><th>Tipo</th><th class="num">Neto t</th><th class="num">Precio/t</th><th class="num">Castigo</th><th class="num">A pagar</th></tr></thead><tbody>
  ${filas.map(f=>`<tr class="click" data-v="${esc(f[0])}"><td>${esc(f[0])}</td><td>${esc(f[1])}</td><td>${esc(f[3])}</td><td class="num">${f[4].replace('.',',')}</td><td class="num">${fCOP(f[5])}</td><td class="num">${f1(f[6])} %</td><td class="num">${fCOP(f[7])}</td></tr>`).join('')}</tbody></table></div>
  <button id="cpLiq" style="margin-top:16px">Copiar para Excel</button>`);
  DB.viajes.forEach(v=>{const w=vs.find(x=>x.id===v.id);if(w)v.liq=id});vs.forEach(v=>{if(!DB.viajes.some(x=>x.id===v.id))DB.viajes.push(v)});
  $('#cpLiq').onclick=()=>{const rows=[['Liquidación',l.numero],['Proveedor',P(l.proveedor_id).nombre],['NIT',P(l.proveedor_id).nit],['Periodo',l.desde+' a '+l.hasta],[],['Viaje','Fecha','Placa','Tipo','Neto t','Precio/t','Castigo %','A pagar']].concat(filas,[[],['Total a pagar','','','','','','',Math.round(l.valor_neto)]]);
    navigator.clipboard.writeText(rows.map(r=>r.join('\t')).join('\n')).then(()=>toast('Copiado: pégalo en Excel'),()=>toast('No se pudo copiar'))};
}

/* ============ Datos por rol: cada rol llena lo suyo (igual que los permisos de Supabase v2.5) ============ */
const DATOS={proveedores:['admin','gerente','contabilidad'],minas:['admin','gerente','contabilidad'],vehiculos:['admin','gerente','bascula'],
  precios:['admin','gerente'],calidad:['admin','gerente','laboratorio'],reglas:['admin','gerente','laboratorio'],pilas:['admin','gerente','patio'],hornos:['admin'],meta:['admin','gerente'],pruebas:['admin','gerente']};
// v2.11 (decisión de Carlos): proveedores y minas los crea y cambia solo el administrador de la empresa (o el superadmin);
// los vehículos también Báscula (registra vehículo, peso y origen en la entrada). Los demás roles del acopio solo los consultan.
const EMP_DATOS=['proveedores','minas','vehiculos'],esAdminEmp=()=>!!YO&&['superadmin','admin_empresa'].includes(YO.rol);
const ed=k=>EMP_DATOS.includes(k)?esAdminEmp()||(k==='vehiculos'&&rolAc()==='bascula'):(DATOS[k]||[]).includes(rolAc());
const ve=k=>ed(k)||(EMP_DATOS.includes(k)&&(DATOS[k]||[]).includes(rolAc()));
function pendientes(){const r=[],tp=DB.tipos||[];
  if(ed('proveedores'))r.push(['fx-prov','Registrar al menos un proveedor con su RUCOM',DB.proveedores.length>0]);
  if(ed('minas'))r.push(['fx-minas','Registrar las minas y títulos de cada proveedor',DB.minas.length>0]);
  if(ed('vehiculos'))r.push(['fx-veh','Registrar los vehículos con su tara',DB.vehiculos.length>0]);
  if(ed('precios'))r.push(['fx-esp','Poner el precio por tonelada de cada tipo de carbón',tp.length>0&&tp.every(t=>t.precio>0)]);
  if(ed('calidad'))r.push(['fx-esp','Fijar los límites de calidad de cada tipo',tp.length>0&&tp.every(t=>t.spec.hum>0&&t.spec.cen>0&&t.spec.az>0)]);
  if(ed('reglas'))r.push(['fx-reglas','Definir las reglas de castigo y rechazo',Object.keys(DB.reglas||{}).length>0]);
  if(ed('pilas'))r.push(['fx-pilas','Crear las pilas del patio con su capacidad',DB.pilas.length>0]);
  if(hornosOn()&&ed('hornos'))r.push(['fx-hornos','Registrar los hornos con su capacidad',(DB.hornos||[]).length>0]);
  if(ed('meta'))r.push(['fx-meta','Fijar la meta diaria de toneladas',DB.meta>0]);
  return r}
const faltanDatos=()=>pendientes().some(x=>!x[2]);
function vMaestros(){_vMaestros();pintarLogoPrev()}
function _vMaestros(){
  const vence=d=>{const n=diasHasta(d);return n<0?'<span class="chip c-bad">Vencido</span>':n<=30?'<span class="chip c-warn">'+n+' días</span>':'<span class="chip c-ok">Vigente</span>'};
  const todo=['admin','gerente'].includes(rolAc()),pen=pendientes(),hechos=pen.filter(x=>x[2]).length,porVencer=DB.proveedores.filter(p=>diasHasta(p.rucomVence)<=30).length+DB.minas.filter(m=>diasHasta(m.tituloVence)<=30).length;
  const tiles=[ve('proveedores')&&['fx-prov','Proveedores',DB.proveedores.length,'usuarios'],ve('minas')&&['fx-minas','Minas y títulos',DB.minas.length,'patio'],ve('vehiculos')&&['fx-veh','Vehículos',DB.vehiculos.length,'bascula'],ed('pilas')&&['fx-pilas','Pilas',DB.pilas.length,'patio'],hornosOn()&&ed('hornos')&&['fx-hornos','Hornos',(DB.hornos||[]).length,'hornos'],(ed('calidad')||ed('precios'))&&['fx-esp','Tipos de carbón',DB.tipos.length,'laboratorio'],ve('proveedores')&&['fx-prov','Documentos por vencer',porVencer,'warn']].filter(Boolean);
  $('#view').innerHTML=`<div class="cab"><div><h1>${todo?'Datos del acopio':'Datos de '+esc(nombreRol(YO.rol).toLowerCase())}</h1><div class="mut">${todo?'Como '+esc(nombreRol(YO.rol).toLowerCase())+' ves y editas todos los datos del acopio.':'Solo ves y editas lo que le corresponde a tu rol; lo demás lo llenan sus responsables.'} Se llenan una vez y las demás pantallas los usan solos.</div></div></div>
  <div class="card anim chk"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${hechos===pen.length?'Tus datos están completos':'Lo que te falta llenar'}</h3><span class="chip ${hechos===pen.length?'c-ok':'c-warn'}">${hechos} de ${pen.length}</span></div>
   <div class="meter"><i class="gx" style="width:${pen.length?(hechos/pen.length*100).toFixed(0):100}%"></i></div>
   <div class="pasos">${pen.map(([id,l,ok])=>`<a href="#${id}" data-fx="${id}" class="paso ${ok?'ok':''}">${svg(ok?'chk':'warn')}<span>${l}</span></a>`).join('')}</div></div>
  ${tiles.length>=3?`<div class="fichas anim">${tiles.map(([id,l,n,ic])=>`<a href="#${id}" data-fx="${id}" class="fx ${ic==='warn'&&n?'w':''}">${svg(ic)}<b>${cnt(n,'n',n)}</b><span>${l}</span></a>`).join('')}</div>`:''}
  ${rolAc()==='admin'?vMarca():''}
  ${ve('proveedores')?`<details class="card" id="fx-prov" ${rolAc()==='admin'?'':'open'}><summary>${svg('usuarios')}Proveedores (${DB.proveedores.length})</summary><div class="scroll" tabindex="0"><table class="stack"><thead><tr><th>Proveedor</th><th>NIT</th><th>RUCOM</th><th>RUCOM vence</th><th>Estado</th></tr></thead><tbody>
  ${DB.proveedores.map(p=>`<tr><td>${esc(p.nombre)}</td><td>${esc(p.nit)}</td><td>${esc(p.rucom)}</td><td><input type="date" data-rv="${p.id}" aria-label="RUCOM de ${esc(p.nombre)} vence" value="${esc(p.rucomVence)}" ${ed('proveedores')?'':'disabled'}></td><td>${vence(p.rucomVence)}</td></tr>`).join('')||'<tr><td colspan="5" class="mut">Sin proveedores.</td></tr>'}</tbody></table></div>
  ${!ed('proveedores')?'<p class="demo">Los proveedores los registra y cambia el administrador de la empresa.</p>':`<form id="fP" class="f2" style="margin-top:8px"><input name="nombre" placeholder="Nombre o razón social" required><input name="nit" placeholder="NIT o cédula" required><input name="rucom" placeholder="RUCOM" required><input name="vence" type="date" required aria-label="RUCOM vence"><button class="dark">Agregar proveedor</button></form>`}</details>`:''}
  ${ve('minas')?`<details class="card" id="fx-minas"><summary>${svg('patio')}Minas y títulos (${DB.minas.length})</summary><div class="scroll" tabindex="0"><table class="stack"><thead><tr><th>Mina</th><th>Proveedor</th><th>Título</th><th>Municipio</th><th>Tipos</th><th>Título vence</th><th>Estado</th></tr></thead><tbody>
  ${DB.minas.map(m=>`<tr><td>${esc(m.nombre)}</td><td>${esc(P(m.prov).nombre)}</td><td>${esc(m.titulo)}</td><td>${esc(m.municipio)}</td><td>${m.tipos.map(t=>t===m.def?'<b>'+esc(t)+'</b>':esc(t)).join(', ')}</td><td><input type="date" data-tv="${m.id}" aria-label="Título ${esc(m.titulo)} vence" value="${esc(m.tituloVence)}" ${ed('minas')?'':'disabled'}></td><td>${vence(m.tituloVence)}</td></tr>`).join('')||'<tr><td colspan="7" class="mut">Sin minas.</td></tr>'}</tbody></table></div>
  ${!ed('minas')?'<p class="demo">Las minas y títulos los registra y cambia el administrador de la empresa.</p>':DB.proveedores.length?`<form id="fM" class="f2" style="margin-top:8px"><input name="nombre" placeholder="Nombre de la mina" required><select name="prov" aria-label="Proveedor de la mina">${DB.proveedores.map(p=>`<option value="${p.id}">${esc(p.nombre)}</option>`).join('')}</select><input name="titulo" placeholder="Título minero" required><input name="municipio" placeholder="Municipio" required>
  <fieldset><legend class="mut">Tipos que produce</legend>${DB.tipos.map(t=>`<label style="display:inline-flex;gap:4px;margin-right:8px;color:var(--ink)"><input type="checkbox" name="tipos" value="${t.id}" style="width:auto;min-height:0"> ${esc(t.id)}</label>`).join('')}</fieldset>
  <select name="def" aria-label="Tipo habitual de la mina">${DB.tipos.map(t=>`<option value="${t.id}">Tipo habitual: ${esc(t.nombre)}</option>`).join('')}</select><input name="vence" type="date" required aria-label="Título vence"><button class="dark">Agregar mina</button></form>`:''}<p class="demo">En negrita, el tipo que se propone por defecto en la báscula.</p></details>`:''}
  ${ve('vehiculos')?`<details class="card" id="fx-veh" ${rolAc()==='bascula'?'open':''}><summary>${svg('bascula')}Vehículos (${DB.vehiculos.length})</summary><div class="scroll" tabindex="0"><table class="stack"><thead><tr><th>Placa</th><th>Clase</th><th class="num">Tara</th><th>Proveedor</th><th>Mina habitual</th><th>QR</th></tr></thead><tbody>
  ${DB.vehiculos.map(v=>`<tr><td><b>${esc(v.placa)}</b></td><td>${esc(v.clase)}</td><td class="num">${fKg(v.tara)}</td><td>${esc(P(v.prov).nombre)}</td><td>${esc(M(v.mina).nombre)}</td><td><button data-qrv="${esc(v.placa)}">Ver sticker</button></td></tr>`).join('')||'<tr><td colspan="6" class="mut">Sin vehículos.</td></tr>'}</tbody></table></div>
  ${ed('vehiculos')?'<div class="row" style="margin-top:8px"><button class="dark" id="addV">Agregar vehículo</button></div>':'<p class="demo">Los vehículos los registra Báscula o el administrador de la empresa.</p>'}</details>`:''}
  ${ed('precios')||ed('calidad')?`<details class="card" id="fx-esp" ${rolAc()==='laboratorio'?'open':''}><summary>${svg('laboratorio')}Tipos de carbón${ed('calidad')?', especificación':''}${ed('precios')?' y precio':''}</summary><div class="scroll" tabindex="0"><table><thead><tr><th>Tipo</th>${ed('precios')?'<th class="num">Precio $/t</th>':''}<th class="num">Humedad máx.</th><th class="num">Cenizas máx.</th><th class="num">Azufre máx.</th><th class="num">FSI mín.</th></tr></thead><tbody>
  ${DB.tipos.map(t=>`<tr><td><i class="sw ${cTipo(t.id)}"></i>${esc(t.nombre)}</td>${[['precio_ton',t.precio],['humedad_max',t.spec.hum],['cenizas_max',t.spec.cen],['azufre_max',t.spec.az],['fsi_min',t.spec.fsi]].filter(([k])=>k!=='precio_ton'||ed('precios')).map(([k,v])=>`<td><input type="number" step="any" data-tp="${t.id}" data-k="${k}" value="${v}" aria-label="${esc(t.nombre)}: ${k.replace('_',' ')}" style="min-width:90px;text-align:right" ${(k==='precio_ton'?ed('precios'):ed('calidad'))?'':'disabled'}></td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <p class="demo">Valores iniciales de prueba: cámbialos por los reales. Los cambios aplican a los viajes que se analicen desde ahora; los ya analizados conservan su precio y castigo.</p></details>`:''}
  ${ed('reglas')?`<details class="card" id="fx-reglas"><summary>${svg('warn')}Reglas de castigo y rechazo</summary><form id="fReglas"><div class="f2">
  ${[['castigo_humedad_por_punto','% por punto de humedad sobre el máximo'],['castigo_cenizas_por_punto','% por punto de cenizas sobre el máximo'],['castigo_azufre_por_decima','% por décima de azufre sobre el máximo'],['castigo_fsi_por_punto','% por punto de FSI bajo el mínimo'],['castigo_maximo','Castigo máximo (%)'],['rechazo_cenizas_sobre_max','Rechazo si cenizas superan el máximo en (puntos)'],['rechazo_azufre_sobre_max','Rechazo si azufre supera el máximo en']].map(([k,l])=>`<div><label for="rg_${k}">${l}</label><input id="rg_${k}" name="${k}" type="number" step="any" min="0" required value="${esc(DB.reglas[k]??'')}"></div>`).join('')}</div>
  <button class="pri" style="margin-top:16px">Guardar reglas</button></form><p class="demo">Un viaje rechazado se paga en $0. Las reglas nuevas aplican a los análisis que se registren desde ahora.</p></details>`:''}
  ${ed('pilas')?`<details class="card" id="fx-pilas" ${rolAc()==='patio'?'open':''}><summary>${svg('patio')}Pilas del patio (${DB.pilas.length})</summary><div class="scroll" tabindex="0"><table class="stack"><thead><tr><th>Pila</th><th>Tipo de carbón</th><th class="num">Capacidad (t)</th></tr></thead><tbody>
  ${DB.pilas.map(p=>`<tr><td><b>${esc(p.nombre)}</b></td><td><i class="sw ${cTipo(p.tipo)}"></i>${esc(T(p.tipo).nombre||p.tipo||'')}</td><td><input type="number" min="1" step="any" data-pcap="${p.id}" value="${p.cap}" aria-label="Capacidad de ${esc(p.nombre)}" style="min-width:110px;text-align:right"></td></tr>`).join('')||'<tr><td colspan="3" class="mut">Sin pilas.</td></tr>'}</tbody></table></div>
  <form id="fPila" class="f2" style="margin-top:8px"><input name="nombre" placeholder="Nombre de la pila, p. ej. Pila MV-2" required><select name="tipo" aria-label="Tipo de carbón">${DB.tipos.map(t=>`<option value="${t.id}">${esc(t.nombre)}</option>`).join('')}</select><input name="cap" type="number" min="1" step="any" placeholder="Capacidad en toneladas" required><button class="dark">Agregar pila</button></form>
  <p class="demo">Patio usa estas pilas para descargar cada viaje; el tipo sirve para sugerir la pila.</p></details>`:''}
  ${seccionHornos()}
  ${ed('meta')?`<details class="card" id="fx-meta"><summary>${svg('inicio')}Meta y pruebas</summary><div class="f2"><div><label for="inMeta">Meta diaria (toneladas)</label><input id="inMeta" type="number" value="${DB.meta}"></div></div>
  <div class="row" style="margin-top:16px">${DB.proveedores.length||!esAdminEmp()?'':'<button id="seed">Cargar fichas de prueba</button>'}<button id="simDia">Simular 20 viajes de hoy</button>${rolAc()==='admin'?'<button id="borrarDatos" style="color:var(--bad);border-color:var(--bad)">Borrar datos de este acopio</button>':''}</div>
  <p class="demo">Las fichas de prueba llevan "(prueba)" en el nombre. "Borrar datos" elimina viajes, análisis, proveedores, minas y vehículos de este acopio; conserva usuarios, pilas, precios y especificaciones.</p></details>`:''}`;
}

/* ============ Salidas de pila, trazabilidad y hornos (v2.6) ============ */
// Datos del patio: saldo real de cada pila (vista del servidor), salidas y, si el módulo está activo, hornos y cargues.
const hornosOn=()=>!!(AC&&AC.empresas&&AC.empresas.modulo_hornos);
const HORNOS_ROLES=['superadmin','admin_empresa','gerente_empresa','admin','gerente','patio'];
const puedeSalida=()=>['admin','gerente','patio'].includes(rolAc());
const puedeAnular=()=>['admin','gerente'].includes(rolAc());
const tsLocal=d=>enBog(d);
const fFH=d=>{const t=enBog(d);return t.slice(8,10)+'/'+t.slice(5,7)+' '+t.slice(11)};
const fHoras=h=>{const n=Math.max(0,h),hh=Math.floor(n),mm=Math.round((n-hh)*60);return hh+' h'+(mm?' '+pad(mm)+' min':'')};
const H=id=>(DB.hornos||[]).find(h=>h.id===id)||{id,nombre:'(horno)',cap:0};
const mapSalida=r=>({id:r.id,pila:r.pila_id,fecha:r.fecha,kg:+r.kg,destino:r.destino,cargue:r.cargue_id,cliente:r.cliente||'',remision:r.remision||'',placa:r.placa||''});
const mapCargue=r=>({id:r.id,horno:r.horno_id,numero:r.numero||'',inicio:r.inicio,fin:r.fin,kg:+r.carbon_kg||0,hum:r.humedad_mezcla==null?null:+r.humedad_mezcla,coque:r.coque_kg==null?null:+r.coque_kg,
  q:{cen:r.coque_cenizas,mv:r.coque_volatiles,az:r.coque_azufre,hum:r.coque_humedad,csr:r.coque_csr,cri:r.coque_cri},notas:r.notas||''});
async function crudo(p){const{data,error}=await p;if(error)throw error;return data}
async function cargarPatio(){
  const a=ACID();DB.saldos=null;DB.salidas=[];DB.hornos=[];DB.cargues=[];
  try{const s=await crudo(sb.from('pilas_saldo').select('*').eq('acopio_id',a));DB.saldos={};s.forEach(x=>DB.saldos[x.pila_id]={ent:+x.entradas_kg,sal:+x.salidas_kg})}catch(e){DB.saldos=null;return} // sin v2.6: se usa el cálculo anterior
  try{DB.salidas=(await todas(()=>sb.from('salidas_pila').select('*').eq('acopio_id',a).gte('fecha',addDays(hoy(),-30)).order('fecha',{ascending:false}).order('id'))).map(mapSalida)}catch(e){}
  if(hornosOn()){try{const[h,c1,c2]=await Promise.all([crudo(sb.from('hornos').select('*').eq('acopio_id',a).order('nombre')),
      todas(()=>sb.from('cargues_horno').select('*').eq('acopio_id',a).gte('inicio',addDays(hoy(),-30)).order('inicio',{ascending:false}).order('id')),
      crudo(sb.from('cargues_horno').select('*').eq('acopio_id',a).is('fin',null))]);
    DB.hornos=h.map(r=>({id:r.id,nombre:r.nombre,cap:+r.capacidad_t,activo:r.activo!==false}));const m={};c2.concat(c1).forEach(r=>m[r.id]=r);DB.cargues=Object.values(m).map(mapCargue).sort((x,y)=>x.inicio<y.inicio?1:-1)}catch(e){}}
}
// Saldo de una pila en kg: entradas con peso neto menos salidas. Sin v2.6, solo las entradas de los últimos 30 días.
const saldoPila=id=>DB.saldos&&DB.saldos[id]?DB.saldos[id].ent-DB.saldos[id].sal:sumT(DB.viajes.filter(v=>v.pila===id&&v.ps!=null));
const abiertos=()=>(DB.cargues||[]).filter(c=>!c.fin);
const cargueDe=h=>abiertos().find(c=>c.horno===h);
// Horas coherentes (igual que v2_9_hornos_y_trazabilidad.sql): el carbón entra después de la hora de cargue y se deshorna después del último carbón
const antesDelCargue=(cid,fecha)=>{const c=(DB.cargues||[]).find(z=>z.id===cid);return c&&new Date(fecha)<new Date(c.inicio)?'La salida no puede ser antes de la hora de cargue ('+fFH(c.inicio)+')':''};
const ultimoCarbon=cid=>(DB.salidas||[]).filter(s=>s.cargue===cid).reduce((m,s)=>!m||s.fecha>m?s.fecha:m,null);

// --- Trazabilidad: agrupa filas (viaje, proveedor, mina, tipo, kg, calidad) y las muestra en una hoja ---
function hojaOrigen(titulo,sub,rows){
  const tot=rows.reduce((s,r)=>s+(+r.kg),0);
  if(!tot){hoja(titulo,'<p class="vacio">Sin carbón registrado.</p>');return}
  const g=(key,nom)=>{const m={};rows.forEach(r=>{const k=r[key]||'-';(m[k]=m[k]||{n:nom(r),kg:0,v:0}).kg+=+r.kg;m[k].v++});return Object.values(m).sort((a,b)=>b.kg-a.kg)};
  const porTipo=g('tipo',r=>T(r.tipo).nombre||r.tipo),porProv=g('proveedor_id',r=>P(r.proveedor_id).nombre),porMina=g('mina_id',r=>M(r.mina_id).nombre+(M(r.mina_id).titulo?', título '+M(r.mina_id).titulo:''));
  const tipoIds={};rows.forEach(r=>tipoIds[T(r.tipo).nombre||r.tipo]=r.tipo);
  const an=rows.filter(r=>r.cenizas!=null),ta=an.reduce((s,r)=>s+(+r.kg),0),w=k=>ta?an.reduce((s,r)=>s+(+r[k])*(+r.kg),0)/ta:null;
  const fila=(x,cls)=>`<div><span class="n">${cls?`<i class="sw ${cls}"></i>`:''}${esc(x.n)}</span><span class="t2"><i class="gx ${cls||''}" style="width:${(x.kg/tot*100).toFixed(1)}%"></i></span><b>${fT(x.kg)} <span class="mut">${Math.round(x.kg/tot*100)} %</span></b></div>`;
  const vs=rows.slice().sort((a,b)=>b.kg-a.kg);
  hoja(titulo,`<p class="mut" style="margin-top:0">${esc(sub)}</p>
   <div class="kp" style="margin-bottom:16px"><div class="k"><div class="v">${fT(tot)}</div><div class="t">Carbón</div></div><div class="k"><div class="v">${rows.length}</div><div class="t">Viajes de origen</div></div><div class="k"><div class="v">${porProv.length}</div><div class="t">Proveedores</div></div><div class="k"><div class="v">${porMina.length}</div><div class="t">Minas</div></div></div>
   <div class="card"><h3>Por tipo de carbón</h3><div class="mzc">${dona(porTipo.map(x=>[x.n,x.kg]),tot,(tot/1000).toLocaleString('es-CO',{maximumFractionDigits:0}),'t',porTipo.map(x=>cTipo(tipoIds[x.n])))}
    <div class="leg">${porTipo.map(x=>`<div><i class="${cTipo(tipoIds[x.n])}"></i><span>${esc(x.n)}</span><b>${fT(x.kg)}</b><em>${Math.round(x.kg/tot*100)} %</em></div>`).join('')}</div></div></div>
   ${ta?`<div class="card"><h3>Calidad ponderada del carbón</h3><dl class="kv"><dt>Cenizas</dt><dd>${f1(w('cenizas'))} %</dd><dt>Volátiles</dt><dd>${f1(w('volatiles'))} %</dd><dt>Azufre</dt><dd>${f1(w('azufre'))} %</dd><dt>FSI</dt><dd>${f1(w('fsi'))}</dd></dl>${ta<tot?`<p class="demo">Calculada sobre ${fT(ta)} con análisis de laboratorio (${Math.round(ta/tot*100)} %).</p>`:''}</div>`:''}
   <div class="card"><h3>Por proveedor</h3><div class="pbars">${porProv.map(x=>fila(x)).join('')}</div></div>
   <div class="card"><h3>Por mina y título</h3><div class="pbars">${porMina.map(x=>fila(x)).join('')}</div></div>
   <div class="card"><h3>Viajes de origen (${vs.length})</h3><div class="scroll" tabindex="0"><table class="stack"><thead><tr><th>Viaje</th><th>Fecha</th><th>Proveedor</th><th>Mina</th><th>Tipo</th><th class="num">Toneladas</th></tr></thead><tbody>
   ${vs.slice(0,300).map(r=>`<tr><td>${esc(r.viaje_id)}</td><td>${esc(r.fecha||'')}</td><td>${esc(P(r.proveedor_id).nombre)}</td><td>${esc(M(r.mina_id).nombre)}</td><td><i class="sw ${cTipo(r.tipo)}"></i>${esc(r.tipo)}</td><td class="num">${fT(+r.kg)}</td></tr>`).join('')}</tbody></table></div>
   ${vs.length>300?`<p class="demo">Se muestran los 300 viajes con más carbón de ${vs.length}.</p>`:''}<p class="demo">Primero en entrar, primero en salir: cada salida toma el carbón de los viajes más viejos que había en la pila a esa hora.</p></div>`);
}
async function origenPila(id){const p=PI(id);cargando2();try{const r=await crudo(sb.rpc('composicion_pila',{p:id}));hojaOrigen('Origen de '+p.nombre,'Lo que hay hoy en la pila, por proveedor, mina y viaje.',r)}catch(e){toast('No se pudo leer el origen: '+(e.message||e))}}
async function origenCargue(id){const c=(DB.cargues||[]).find(x=>x.id===id)||{};cargando2();try{const r=await crudo(sb.rpc('trazabilidad',{p_cargue:id}));hojaOrigen('Origen del cargue '+(c.numero||''),H(c.horno).nombre+', cargado el '+(c.inicio?fFH(c.inicio):'')+'.',r)}catch(e){toast('No se pudo leer el origen: '+(e.message||e))}}
async function origenSalida(id){const s=(DB.salidas||[]).find(x=>x.id===id)||{};cargando2();try{const r=await crudo(sb.rpc('trazabilidad',{p_salida:id}));hojaOrigen('Origen de la venta','Venta a '+(s.cliente||'')+(s.remision?', remisión '+s.remision:'')+', '+(s.fecha?fFH(s.fecha):'')+'.',r)}catch(e){toast('No se pudo leer el origen: '+(e.message||e))}}
function cargando2(){modal('<p class="mut">Siguiendo el carbón hasta sus viajes de origen…</p>')}

// --- Formulario de salida de una pila ---
function formSalida(pilaId){
  const p=PI(pilaId),disp=saldoPila(pilaId),hs=hornosOn()?(DB.hornos||[]).filter(h=>h.activo):[],ab=abiertos();
  const opcH=ab.map(c=>`<option value="${c.id}">Cargue ${esc(c.numero)} (${esc(H(c.horno).nombre)}, lleva ${fT(c.kg)})</option>`).join('')+hs.filter(h=>!cargueDe(h.id)).map(h=>`<option value="nuevo:${h.id}">Nuevo cargue en ${esc(h.nombre)} (${h.cap.toLocaleString('es-CO')} t)</option>`).join('');
  modal(`<div class="row" style="justify-content:space-between"><h2 style="margin:0">Salida de ${esc(p.nombre)}</h2><button data-close>Cerrar</button></div>
  <p class="mut">Disponible: <b>${fT(disp)}</b>. La salida se reparte en proporción entre los viajes que hay en la pila.</p>
  <form id="fSal"><input type="hidden" name="pila" value="${esc(pilaId)}"><div class="f2">
   <div><label for="sT">Toneladas</label><input id="sT" name="t" type="number" min="0.1" step="0.1" max="${(disp/1000).toFixed(1)}" required inputmode="decimal"></div>
   <div><label for="sF">Fecha y hora</label><input id="sF" name="fecha" type="datetime-local" value="${tsLocal(new Date())}" required></div></div>
   <fieldset class="dest"><legend>Destino</legend>
    ${hs.length?`<label><input type="radio" name="destino" value="horno" ${p.tipo!=='TE'?'checked':''}> Hornos de coque</label>`:''}
    <label><input type="radio" name="destino" value="venta" ${!hs.length||p.tipo==='TE'?'checked':''}> Venta a un tercero</label></fieldset>
   ${hs.length?`<div class="dH"><label for="sC">Cargue</label><select id="sC" name="cargue">${opcH||'<option value="">No hay hornos libres ni cargues abiertos</option>'}</select></div>`:''}
   <div class="dV f2"><div><label for="sCl">Cliente</label><input id="sCl" name="cliente" placeholder="Empresa compradora"></div><div><label for="sR">Remisión</label><input id="sR" name="remision"></div><div><label for="sPl">Placa del camión</label><input id="sPl" name="placa" autocapitalize="characters"></div></div>
   ${p.tipo!=='TE'?'<p class="demo dV">Esta pila no es de carbón térmico: confirma que la venta es correcta.</p>':''}
   <button class="pri" style="margin-top:16px">Registrar salida</button></form>`);
  destinoSal();
}
function destinoSal(){const f=$('#fSal');if(!f)return;const v=(f.querySelector('input[name=destino]:checked')||{}).value;
  f.querySelectorAll('.dH').forEach(e=>e.hidden=v!=='horno');f.querySelectorAll('.dV').forEach(e=>e.hidden=v!=='venta');const cl=$('#sCl');if(cl)cl.required=v==='venta'}
async function guardarSalida(x){
  const pila=String(x.get('pila')),kg=Math.round(Number(x.get('t'))*1000),fecha=deBog(String(x.get('fecha'))).toISOString(),destino=String(x.get('destino')||'venta');
  if(!(kg>0)){toast('Escribe las toneladas');return false}
  if(kg>saldoPila(pila)+1){toast('La pila solo tiene '+fT(saldoPila(pila)));return false}
  const fila={acopio_id:ACID(),pila_id:pila,kg,fecha,destino};let nuevo=null;
  if(destino==='horno'){let c=String(x.get('cargue')||'');if(!c){toast('Elige un cargue o un horno libre');return false}
    {const cg=c.startsWith('nuevo:')?{horno:c.slice(6),kg:0}:(DB.cargues||[]).find(z=>z.id===c)||{},h=H(cg.horno);if(h.cap&&cg.kg+kg>h.cap*1000){toast(h.nombre+' tiene capacidad de '+h.cap.toLocaleString('es-CO')+' t: quedaría en '+fT(cg.kg+kg));return false}}
    if(!c.startsWith('nuevo:')&&antesDelCargue(c,fecha)){toast(antesDelCargue(c,fecha));return false}
    if(c.startsWith('nuevo:')){nuevo=await q(sb.from('cargues_horno').insert({acopio_id:ACID(),horno_id:c.slice(6),inicio:fecha}).select().single());c=nuevo.id}fila.cargue_id=c}
  else{fila.cliente=String(x.get('cliente')||'').trim();fila.remision=String(x.get('remision')||'').trim()||null;fila.placa=String(x.get('placa')||'').toUpperCase().replace(/[^A-Z0-9]/g,'')||null;if(!fila.cliente){toast('Escribe el cliente');return false}}
  try{await q(sb.from('salidas_pila').insert(fila))}catch(e){if(nuevo)await sb.from('cargues_horno').delete().eq('id',nuevo.id);return false}
  await cargarPatio();cerrar();toast('Salida de '+fT(kg)+' desde '+PI(pila).nombre);return true}

// --- Pantalla Hornos ---
function vHornos(){
  // El gerente de la empresa solo consulta Hornos (decisión de Carlos, 12-12-2026)
  const hs=DB.hornos||[],cs=DB.cargues||[],ab=abiertos(),ok=puedeSalida()&&YO.rol!=='gerente_empresa',ahora=Date.now();
  const cerr=cs.filter(c=>c.fin&&c.coque),kgC=cerr.reduce((s,c)=>s+c.kg,0),kgQ=cerr.reduce((s,c)=>s+c.coque,0),
    hrs=cerr.length?cerr.reduce((s,c)=>s+(new Date(c.fin)-new Date(c.inicio))/36e5,0)/cerr.length:0,ren=kgC?kgQ/kgC*100:0,carg30=cs.reduce((s,c)=>s+c.kg,0);
  const porH={};cerr.forEach(c=>{(porH[c.horno]=porH[c.horno]||{n:H(c.horno).nombre,kg:0}).kg+=c.coque});const ph=Object.values(porH).sort((a,b)=>b.kg-a.kg),mx=Math.max(1,...ph.map(x=>x.kg));
  $('#view').innerHTML=`<div class="cab"><div><h1>Hornos</h1><div class="mut">${ab.length} de ${hs.length} horno${hs.length===1?'':'s'} en coquización, ${fT(ab.reduce((s,c)=>s+c.kg,0))} de carbón adentro</div></div></div>
  <div class="kp anim" style="margin-bottom:16px">
   <div class="k"><div class="v">${cnt(carg30,'t',fT(carg30))}</div><div class="t">Carbón cargado, 30 días</div></div>
   <div class="k"><div class="v">${cnt(kgQ,'t',fT(kgQ))}</div><div class="t">Coque producido, 30 días</div></div>
   <div class="k"><div class="v">${cnt(ren,'pct',Math.round(ren)+' %')}</div><div class="t">Rendimiento coque / carbón</div></div>
   <div class="k"><div class="v">${hrs?fHoras(hrs):'–'}</div><div class="t">Tiempo medio de coquización</div></div></div>
  ${hs.length?`<div class="hornos anim">${hs.map(h=>{const c=cargueDe(h.id),t=c?(ahora-new Date(c.inicio))/36e5:0,r=c?Math.min(1,t/(hrs||48)):0;
    return`<div class="hn ${c?'on':''} ${h.activo?'':'off'}"><div class="row" style="justify-content:space-between"><b>${esc(h.nombre)}</b>${!h.activo?'<span class="chip c-bad">Fuera de servicio</span>':c?'<span class="chip c-warn">En coquización</span>':'<span class="chip c-ok">Libre</span>'}</div>
     ${c?`<div class="ht">${fHoras(t)}</div><div class="mut">desde ${fFH(c.inicio)}, ${fT(c.kg)} de ${h.cap.toLocaleString('es-CO')} t</div><span class="t2"><i class="gx" style="width:${(r*100).toFixed(0)}%"></i></span>
      <div class="row">${ok?`<button data-agregar="${c.id}">Agregar carbón</button><button class="pri" data-deshornar="${c.id}">Deshornar</button>`:''}<button data-tcar="${c.id}">Origen</button></div>`
     :`<div class="mut">Capacidad ${h.cap.toLocaleString('es-CO')} t</div>${ok&&h.activo?`<div class="row"><button class="pri" data-cargar="${h.id}">Cargar horno</button></div>`:''}`}</div>`}).join('')}</div>`
   :`<div class="card"><p class="vacio">Aún no hay hornos registrados.</p>${ed('hornos')?'<p><a href="#maestros">Registra los hornos en Datos</a>.</p>':''}</div>`}
  ${ph.length?`<div class="card anim" style="margin-top:16px"><h3>Coque producido por horno, 30 días</h3><div class="pbars">${ph.map(x=>`<div><span class="n">${esc(x.n)}</span><span class="t2"><i class="gx" style="width:${(x.kg/mx*100).toFixed(1)}%"></i></span><b>${fT(x.kg)}</b></div>`).join('')}</div></div>`:''}
  <div class="card anim" style="margin-top:16px"><h3>Deshornes recientes</h3>${cerr.length?`<div class="scroll" tabindex="0"><table class="stack"><thead><tr><th>Cargue</th><th>Horno</th><th>Cargue</th><th>Deshorne</th><th class="num">Horas</th><th class="num">Carbón</th><th class="num">Coque</th><th class="num">Rend.</th><th class="num">CSR</th><th class="num">Cenizas</th><th></th></tr></thead><tbody>
   ${cerr.slice(0,60).map(c=>`<tr><td>${esc(c.numero)}</td><td>${esc(H(c.horno).nombre)}</td><td>${fFH(c.inicio)}</td><td>${fFH(c.fin)}</td><td class="num">${f1((new Date(c.fin)-new Date(c.inicio))/36e5)}</td><td class="num">${fT(c.kg)}</td><td class="num">${fT(c.coque)}</td><td class="num">${c.kg?Math.round(c.coque/c.kg*100):0} %</td><td class="num">${f1(c.q.csr)}</td><td class="num">${c.q.cen==null?'–':f1(c.q.cen)+' %'}</td><td><button data-tcar="${c.id}">Origen</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="vacio">Aún no hay deshornes.</p>'}
   <p class="demo">Cada cargue guarda de qué pilas, viajes, minas y proveedores salió su carbón: toca Origen.</p></div>`;
}
function formCargue(hornoId,cargueId){
  const h=H(hornoId),c=cargueId?(DB.cargues||[]).find(x=>x.id===cargueId):null,ps=DB.pilas.map(p=>({p,d:saldoPila(p.id)})).filter(x=>x.d>0&&x.p.tipo!=='TE');
  modal(`<div class="row" style="justify-content:space-between"><h2 style="margin:0">${c?'Agregar carbón a '+esc(c.numero):'Cargar '+esc(h.nombre)}</h2><button data-close>Cerrar</button></div>
  <p class="mut">Capacidad ${h.cap.toLocaleString('es-CO')} t${c?', ya lleva '+fT(c.kg):''}. Escribe cuántas toneladas salen de cada pila: esa es la mezcla.</p>
  <form id="fCargue"><input type="hidden" name="horno" value="${esc(hornoId)}"><input type="hidden" name="cargue" value="${esc(cargueId||'')}">
   <div class="f2"><div><label for="cgF">Fecha y hora${c?'':' de cargue'}</label><input id="cgF" name="fecha" type="datetime-local" value="${tsLocal(new Date())}" required></div>
   ${c?'':'<div><label for="cgH">Humedad de la mezcla (%), opcional</label><input id="cgH" name="hum" type="number" step="0.1" min="0" max="40"></div>'}</div>
   <div class="mezcla">${ps.map(({p,d})=>`<div class="mx"><span><i class="sw ${cTipo(p.tipo)}"></i><b>${esc(p.nombre)}</b><span class="mut">disponible ${fT(d)}</span></span><input name="p_${p.id}" type="number" min="0" step="0.1" max="${(d/1000).toFixed(1)}" placeholder="0" aria-label="Toneladas de ${esc(p.nombre)}" inputmode="decimal"></div>`).join('')||'<p class="vacio">No hay carbón coquizable disponible en las pilas.</p>'}</div>
   <p class="mut" id="cgTot">Total: 0,0 t</p>
   <button class="pri" style="margin-top:8px">${c?'Agregar a la mezcla':'Registrar cargue'}</button></form>`);
}
function totalCargue(){const f=$('#fCargue');if(!f)return;let s=0;f.querySelectorAll('.mx input').forEach(i=>s+=Number(i.value)||0);const h=H(f.horno.value),c=(DB.cargues||[]).find(x=>x.id===f.cargue.value),tot=s+(c?c.kg/1000:0);
  $('#cgTot').innerHTML='Total: <b>'+tot.toLocaleString('es-CO',{minimumFractionDigits:1,maximumFractionDigits:1})+' t</b>'+(h.cap&&tot>h.cap?' <span class="chip c-bad">No cabe: pasa la capacidad del horno</span>':'')}
async function guardarCargue(x){
  const horno=String(x.get('horno')),fecha=deBog(String(x.get('fecha'))).toISOString(),filas=[];let cid=String(x.get('cargue')||''),nuevo=null;
  for(const[k,v]of x.entries())if(k.startsWith('p_')&&Number(v)>0){const kg=Math.round(Number(v)*1000),pid=k.slice(2);if(kg>saldoPila(pid)+1){toast(PI(pid).nombre+' solo tiene '+fT(saldoPila(pid)));return false}filas.push({acopio_id:ACID(),pila_id:pid,kg,fecha,destino:'horno'})}
  if(!filas.length){toast('Escribe las toneladas de al menos una pila');return false}
  {const h=H(horno),ya=cid?((DB.cargues||[]).find(z=>z.id===cid)||{kg:0}).kg:0,tot=ya+filas.reduce((a,f)=>a+f.kg,0);if(h.cap&&tot>h.cap*1000){toast(h.nombre+' tiene capacidad de '+h.cap.toLocaleString('es-CO')+' t: quedaría en '+fT(tot));return false}}
  if(cid&&antesDelCargue(cid,fecha)){toast(antesDelCargue(cid,fecha));return false}
  if(!cid){const hum=x.get('hum');nuevo=await q(sb.from('cargues_horno').insert({acopio_id:ACID(),horno_id:horno,inicio:fecha,humedad_mezcla:hum===''||hum==null?null:Number(hum)}).select().single());cid=nuevo.id}
  try{await q(sb.from('salidas_pila').insert(filas.map(f=>({...f,cargue_id:cid}))))}catch(e){if(nuevo)await sb.from('cargues_horno').delete().eq('id',nuevo.id);return false}
  await cargarPatio();cerrar();const c=DB.cargues.find(z=>z.id===cid);toast((nuevo?'Cargue '+(c?c.numero:'')+' registrado':'Carbón agregado')+': '+fT(filas.reduce((s,f)=>s+f.kg,0)));return true}
async function formDeshorne(id){
  const c=(DB.cargues||[]).find(x=>x.id===id);if(!c)return;cargando2();
  let rows=[];try{rows=await crudo(sb.rpc('trazabilidad',{p_cargue:id}))}catch(e){}
  const an=rows.filter(r=>r.cenizas!=null),ta=an.reduce((s,r)=>s+(+r.kg),0),w=k=>ta?an.reduce((s,r)=>s+(+r[k])*(+r.kg),0)/ta:null,hrs=(Date.now()-new Date(c.inicio))/36e5;
  modal(`<div class="row" style="justify-content:space-between"><h2 style="margin:0">Deshornar ${esc(c.numero)}</h2><button data-close>Cerrar</button></div>
  <p class="mut">${esc(H(c.horno).nombre)}, cargado el ${fFH(c.inicio)} con ${fT(c.kg)} de carbón; lleva ${fHoras(hrs)}.</p>
  ${ta?`<dl class="kv"><dt>Mezcla cargada</dt><dd>cenizas ${f1(w('cenizas'))} %, volátiles ${f1(w('volatiles'))} %, azufre ${f1(w('azufre'))} %, FSI ${f1(w('fsi'))}</dd></dl>`:''}
  <form id="fDesh"><input type="hidden" name="cid" value="${esc(id)}"><div class="f2">
   <div><label for="dF">Fecha y hora de deshorne</label><input id="dF" name="fin" type="datetime-local" value="${tsLocal(new Date())}" required></div>
   <div><label for="dQ">Coque producido (t)</label><input id="dQ" name="coque" type="number" step="0.1" min="0.1" required inputmode="decimal"></div></div>
   <h3 class="sec">Calidad del coque (opcional)</h3><div class="f2">
   ${[['cen','Cenizas (%)'],['mv','Materia volátil (%)'],['az','Azufre (%)'],['hum','Humedad (%)'],['csr','CSR'],['cri','CRI']].map(([k,l])=>`<div><label for="dq_${k}">${l}</label><input id="dq_${k}" name="${k}" type="number" step="0.01" min="0" inputmode="decimal"></div>`).join('')}</div>
   <p class="mut" id="dRen"></p><button class="pri" style="margin-top:8px">Registrar deshorne</button></form>`);
}
async function guardarDeshorne(x){
  const id=String(x.get('cid')),c=DB.cargues.find(z=>z.id===id),fin=deBog(String(x.get('fin'))),coque=Math.round(Number(x.get('coque'))*1000);
  if(fin<=new Date(c.inicio)){toast('El deshorne debe ser después del cargue');return false}{const u=ultimoCarbon(id);if(u&&fin<=new Date(u)){toast('El deshorne debe ser después del último carbón agregado ('+fFH(u)+')');return false}}if(!(coque>0)){toast('Escribe el coque producido');return false}
  const n=k=>{const v=x.get(k);return v===''||v==null?null:Number(v)};
  await q(sb.from('cargues_horno').update({fin:fin.toISOString(),coque_kg:coque,coque_cenizas:n('cen'),coque_volatiles:n('mv'),coque_azufre:n('az'),coque_humedad:n('hum'),coque_csr:n('csr'),coque_cri:n('cri')}).eq('id',id));
  await cargarPatio();cerrar();toast(c.numero+' deshornado: '+fT(coque)+' de coque ('+Math.round(coque/c.kg*100)+' %)');return true}
async function anularSalida(id){const s=DB.salidas.find(x=>x.id===id);if(!s)return;
  modal(`<h2>¿Anular esta salida?</h2><p>${fT(s.kg)} de ${esc(PI(s.pila).nombre)} del ${fFH(s.fecha)} (${s.destino==='venta'?'venta a '+esc(s.cliente):'cargue de horno'}). El carbón vuelve a la pila con su mismo origen.</p><div class="row"><button class="peligro" data-anularok="${esc(id)}">Sí, anular</button><button data-close>Cancelar</button></div>`)}

// --- Datos: hornos ---
function seccionHornos(){if(!hornosOn()||!ed('hornos'))return'';const hs=DB.hornos||[];
  return`<details class="card" id="fx-hornos" ${rolAc()==='patio'?'open':''}><summary>${svg('hornos')}Hornos (${hs.length})</summary><div class="scroll" tabindex="0"><table class="stack"><thead><tr><th>Horno</th><th class="num">Capacidad (t)</th><th>En servicio</th></tr></thead><tbody>
  ${hs.map(h=>`<tr><td><b>${esc(h.nombre)}</b></td><td><input type="number" min="1" step="any" data-hcap="${h.id}" value="${h.cap}" aria-label="Capacidad de ${esc(h.nombre)}" style="min-width:110px;text-align:right"></td><td><label style="display:inline-flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" data-hact="${h.id}" ${h.activo?'checked':''} style="width:auto;min-height:0"> ${h.activo?'Sí':'No'}</label></td></tr>`).join('')||'<tr><td colspan="3" class="mut">Sin hornos.</td></tr>'}</tbody></table></div>
  <form id="fHorno" class="f2" style="margin-top:8px"><input name="nombre" placeholder="Nombre, p. ej. Horno 1 o Batería A" required><input name="cap" type="number" min="1" step="any" placeholder="Capacidad de cargue en toneladas" required><button class="dark">Agregar horno</button></form>
  <p class="demo">Hornos usa esta lista para registrar cargues y deshornes.</p></details>`}

// --- Demo: salidas diarias a hornos y venta de térmico, para que el inventario no solo crezca ---
async function demoSalidas(){
  if(!esDemo()||rolAc()!=='admin'||!hornosOn()||!DB.saldos||!(DB.hornos||[]).length)return 0;
  const hs=DB.hornos.filter(h=>h.activo);if(!hs.length)return 0;
  // Limpieza: cargues abiertos que quedaron sin carbón (de una simulación interrumpida) se borran
  const vacios=abiertos().filter(c=>!c.kg&&Date.now()-new Date(c.inicio)>36e5);
  if(vacios.length){try{await crudo(sb.from('cargues_horno').delete().in('id',vacios.map(c=>c.id)))}catch(e){}await cargarPatio()}
  const t=hoy(),dia=f=>DB.salidas.some(s=>tsLocal(s.fecha).slice(0,10)===f),coq=DB.pilas.filter(p=>p.tipo!=='TE'),te=DB.pilas.find(p=>p.tipo==='TE');
  const libre={};hs.forEach(h=>{const c=cargueDe(h.id);libre[h.id]=c?new Date(c.inicio).getTime()+48*36e5:0});
  let n=0;
  for(let k=29;k>=0;k--){const f=addDays(t,-k);if(dia(f))continue;if(k===0&&horaDec()<19)break;
    const [y,mo,dd]=f.split('-').map(Number),base=new Date(y,mo-1,dd,18,30,0).getTime();   // después de la última llegada del día
    const ent={};DB.viajes.filter(v=>v.fecha===f&&v.pila&&v.ps!=null).forEach(v=>ent[v.pila]=(ent[v.pila]||0)+neto(v));
    const sumE=coq.reduce((s,p)=>s+(ent[p.id]||0),0),totC=sumE*.92;
    const fr=hs.filter(h=>libre[h.id]<=base).slice(0,3);
    // Por día: 1 envío con los cargues, 1 con todas las salidas (cargues y venta) y los deshornes en paralelo.
    // Si otro administrador ya simuló ese día, la base rechaza el cargue repetido (mismo horno y hora) y el día se salta.
    const sal=[],cs=[];let des=[];
    if(totC>=20000&&fr.length){const nC=Math.min(fr.length,Math.max(1,Math.ceil(totC/(fr[0].cap*1000*.95))));
      const filas=fr.slice(0,nC).map((h,i)=>({acopio_id:ACID(),horno_id:h.id,inicio:new Date(base+i*40*60000).toISOString(),humedad_mezcla:+(7+rnd()*2).toFixed(1)}));
      try{cs.push(...await crudo(sb.from('cargues_horno').insert(filas).select()))}catch(e){console.warn('demo hornos',f,e&&e.message);continue}
      cs.forEach((c,i)=>{const meta=Math.min(totC/nC,H(c.horno_id).cap*1000),ss=coq.map(p=>({acopio_id:ACID(),pila_id:p.id,kg:Math.floor((ent[p.id]||0)/sumE*meta),fecha:c.inicio,destino:'horno',cargue_id:c.id})).filter(x=>x.kg>500);
        sal.push(...ss);const kg=ss.reduce((a,x)=>a+x.kg,0),fn=new Date(c.inicio).getTime()+(46+rnd()*5)*36e5;libre[c.horno_id]=fn;
        if(fn<Date.now())des.push({id:c.id,v:{fin:new Date(fn).toISOString(),coque_kg:Math.round(kg*(.7+rnd()*.06)),coque_cenizas:+(11+rnd()*2.5).toFixed(2),coque_volatiles:+(.8+rnd()*.7).toFixed(2),coque_azufre:+(.6+rnd()*.25).toFixed(2),coque_humedad:+(2+rnd()*3).toFixed(1),coque_csr:+(56+rnd()*10).toFixed(1),coque_cri:+(24+rnd()*8).toFixed(1)}})})}
    if(te&&ent[te.id]>5000)sal.push({acopio_id:ACID(),pila_id:te.id,kg:Math.round(ent[te.id]*.9),fecha:new Date(base+60*60000).toISOString(),destino:'venta',cliente:'Termoeléctrica Paipa (prueba)',remision:'R-'+f.replace(/-/g,'').slice(2)});
    if(!sal.length)continue;
    try{await crudo(sb.from('salidas_pila').insert(sal));n+=sal.length;
      await Promise.all(des.map(d=>crudo(sb.from('cargues_horno').update(d.v).eq('id',d.id))))}
    catch(e){console.warn('demo salidas',f,e&&e.message);if(cs.length)await sb.from('cargues_horno').delete().in('id',cs.map(c=>c.id))}}
  if(n)await cargarPatio();return n}

function vPatio(){
  const mal=DB.viajes.filter(v=>v.pila&&v.lab&&!v.liq&&v.fecha>=addDays(hoy(),-2)).map(v=>({v,tp:v.lab.sem==='R'?'TE':v.lab.tipoReal})).filter(({v,tp})=>PI(v.pila).tipo!==tp&&DB.pilas.some(p=>p.tipo===tp));
  const pend=DB.viajes.filter(v=>!v.pila).slice().reverse(),ok=puedeSalida(),hoyS=(DB.salidas||[]).filter(s=>tsLocal(s.fecha).slice(0,10)===hoy()),kgHoy=hoyS.reduce((a,s)=>a+s.kg,0);
  const P2=DB.pilas.map(p=>{const vv=DB.viajes.filter(v=>v.pila===p.id&&v.ps!=null),cl=vv.filter(v=>v.lab),tl=cl.reduce((s,v)=>s+neto(v),0),w=k=>tl?cl.reduce((s,v)=>s+v.lab[k]*neto(v),0)/tl:0;return{p,t:Math.max(0,saldoPila(p.id)),w,n:vv.length}});
  const tot=P2.reduce((a,x)=>a+x.t,0),cap=DB.pilas.reduce((a,p)=>a+(p.cap||0),0),v26=!!DB.saldos;
  $('#view').innerHTML=`<div class="cab"><div><h1>Patio</h1><div class="mut">${pend.length} viaje${pend.length===1?'':'s'} sin pila asignada${v26?', '+hoyS.length+' salida'+(hoyS.length===1?'':'s')+' hoy':''}</div></div></div>
  <div class="kp anim" style="margin-bottom:16px">
   <div class="k"><div class="v">${cnt(tot,'t',fT(tot))}</div><div class="t">En patio</div></div>
   <div class="k ${cap&&tot/1000/cap>.9?'w':''}"><div class="v">${cnt(cap?tot/1000/cap*100:0,'pct',Math.round(cap?tot/1000/cap*100:0)+' %')}</div><div class="t">Ocupación de ${cap.toLocaleString('es-CO')} t</div></div>
   <div class="k"><div class="v">${v26?cnt(kgHoy,'t',fT(kgHoy)):cnt(DB.pilas.length,'n',DB.pilas.length)}</div><div class="t">${v26?'Salió hoy':'Pilas'}</div></div>
   <div class="k ${pend.length?'w':''}"><div class="v">${cnt(pend.length,'n',pend.length)}</div><div class="t">Sin pila</div></div></div>
  <div class="pilas">${P2.map(({p,t,w,n})=>{const r=p.cap?t/1000/p.cap:0,sp=T(p.tipo).spec||{};return`<div class="pila anim"><div class="pt"><div><h3>${esc(p.nombre)}</h3><div class="mut">${esc(T(p.tipo).nombre||p.tipo||'')}${v26?'':', '+n+' viaje'+(n===1?'':'s')}</div></div>
    <div class="arc pq"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="tr" cx="60" cy="60" r="50" fill="none" stroke-width="12"/>${r>0?`<circle class="va ${r>.9?'hi':cTipo(p.tipo)}" cx="60" cy="60" r="50" fill="none" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(Math.min(1,r)*2*Math.PI*50).toFixed(1)} ${(2*Math.PI*50).toFixed(1)}"/>`:''}</svg><span><b>${cnt(r*100,'pct',Math.round(r*100)+' %')}</b>lleno</span></div></div>
    <div class="t">${cnt(t,'t',fT(t))} <span class="mut">de ${(p.cap||0).toLocaleString('es-CO')} t</span></div>
    <div class="qbars">${[['Cenizas',w('cen'),sp.cen,1],['Volátiles',w('mv'),45,1],['Azufre',w('az'),sp.az,1],['FSI',w('fsi'),9,0]].map(([l,x,lim,mayor])=>`<div><span>${l}</span><span class="t2"><i class="gx ${lim&&l!=='Volátiles'&&(mayor?x>lim:x<lim&&l!=='FSI')?'hi':''}" style="width:${Math.min(100,lim?x/(lim*(l==='Volátiles'?1:1.4))*100:0).toFixed(1)}%"></i></span><b>${f1(x)}${l==='FSI'?'':' %'}</b></div>`).join('')}</div>
    ${v26?`<div class="row" style="margin-top:16px">${ok&&t>0?`<button class="pri" data-sal="${p.id}">Registrar salida</button>`:''}<button data-tpila="${p.id}">Origen</button></div>`:''}</div>`}).join('')}</div>
  ${mal.length?`<div class="card anim" style="margin-top:16px"><h3>Pila distinta al análisis (${mal.length})</h3><p class="mut">El laboratorio clasificó estos viajes como otro tipo (o los rechazó) después de descargarlos. Muévelos a su pila antes de que salgan a un horno o a una venta.</p><div class="asig">
  ${mal.map(({v,tp})=>{const sug=(DB.pilas.find(p=>p.tipo===tp)||{}).id;return`<div class="as"><span class="pla">${esc(v.placa)}</span><span class="d"><b>${esc(P(v.prov).nombre)}</b><span class="mut">${esc(v.id)}, está en ${esc(PI(v.pila).nombre)}</span></span><span class="c2">${semChip(v.lab)}</span><select data-pila="${esc(v.id)}" aria-label="Pila para ${esc(v.placa)}">${DB.pilas.map(p=>`<option value="${p.id}" ${p.id===sug?'selected':''}>${esc(p.nombre)}</option>`).join('')}</select><button class="pri" data-asig="${esc(v.id)}">Mover aquí</button></div>`}).join('')}</div>
  <p class="demo">Un viaje que ya tuvo salidas o ya está liquidado no se puede mover.</p></div>`:''}
  <div class="card anim" style="margin-top:16px"><h3>Viajes sin pila asignada (${pend.length})</h3>${pend.length?`<div class="asig">
  ${pend.map(v=>{const tp=v.lab?(v.lab.sem==='R'?'TE':v.lab.tipoReal):v.tipoDecl,sug=(DB.pilas.find(p=>p.tipo===tp)||DB.pilas[0]||{}).id;
   return`<div class="as"><span class="pla">${esc(v.placa)}</span><span class="d"><b>${esc(P(v.prov).nombre)}</b><span class="mut">${esc(v.hora)}, ${esc(v.id)}</span></span><span class="c2">${semChip(v.lab)}</span><select data-pila="${esc(v.id)}" aria-label="Pila para ${esc(v.placa)}">${DB.pilas.map(p=>`<option value="${p.id}" ${p.id===sug?'selected':''}>${esc(p.nombre)}</option>`).join('')}</select><button class="pri" data-asig="${esc(v.id)}">Descargar aquí</button></div>`}).join('')}</div>
  <p class="demo">La pila sugerida sale del análisis de laboratorio; sin análisis, del tipo declarado.</p>`:'<p class="vacio">Todo asignado.</p>'}</div>
  ${v26?`<div class="card anim" style="margin-top:16px"><h3>Salidas de pila, últimos 30 días (${(DB.salidas||[]).length})</h3>${(DB.salidas||[]).length?`<div class="scroll" tabindex="0"><table class="stack"><thead><tr><th>Fecha</th><th>Pila</th><th class="num">Toneladas</th><th>Destino</th><th></th></tr></thead><tbody>
   ${DB.salidas.slice(0,80).map(s=>{const c=s.cargue&&(DB.cargues||[]).find(x=>x.id===s.cargue),abierta=s.destino==='venta'||(c&&!c.fin);return`<tr><td>${fFH(s.fecha)}</td><td><i class="sw ${cTipo(PI(s.pila).tipo)}"></i>${esc(PI(s.pila).nombre)}</td><td class="num">${fT(s.kg)}</td><td>${s.destino==='venta'?'Venta a '+esc(s.cliente)+(s.remision?', remisión '+esc(s.remision):''):'Horno, cargue '+esc(c?c.numero:'')}</td>
    <td><div class="row" style="flex-wrap:nowrap"><button data-${s.destino==='venta'?'tsal':'tcar'}="${s.destino==='venta'?s.id:s.cargue}">Origen</button>${puedeAnular()&&abierta?`<button data-anular="${s.id}">Anular</button>`:''}</div></td></tr>`}).join('')}</tbody></table></div>`:'<p class="vacio">Aún no hay salidas registradas.</p>'}
   <p class="demo">${hornosOn()?'Las salidas a hornos también se registran desde Hornos, al cargar cada horno. ':''}Cada salida guarda de qué viajes, minas y proveedores salió el carbón.</p></div>`
  :'<div class="card"><p class="demo">Para registrar salidas de pila con trazabilidad falta correr el script hornos_trazabilidad_v2_6.sql en Supabase.</p></div>'}`;
}

/* ============ Marca de la empresa: logo y tema ============ */
let marcaTmp=null;
const TEMAS=[['grafito','Grafito','#111827','#ffffff','#0b1120'],['clara','Clara','#eceef0','#fff','#15171a'],['gris','Gris','#d3d7dc','#eceef1','#363c44'],['oscura','Oscura','#0e1012','#181b1f','#000']];
function vMarca(){
  const e=AC.empresas||{};marcaTmp={logo:e.logo||null,tema:e.tema||'grafito'};
  return`<details class="card" open><summary>Marca de ${esc(e.nombre||'la empresa')}</summary>
  <p class="mut">El logo y el tema se aplican a todos los acopios y usuarios de la empresa.</p>
  <div class="row" style="align-items:flex-start;gap:16px">
   <div><label>Logo</label><div id="logoPrev" style="width:120px;height:120px;border:1px dashed var(--line2);border-radius:12px;display:grid;place-items:center;background:var(--paperlogo);overflow:hidden">${e.logo?'<img alt="Logo actual" style="max-width:100%;max-height:100%">':'<span class="mut" style="color:var(--inklogo)">Sin logo</span>'}</div></div>
   <div style="flex:1;min-width:220px"><label for="inLogo">Subir logo (PNG, JPG, WEBP o SVG)</label><input id="inLogo" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" style="padding-top:8px">
   <p class="demo">Se ajusta solo a 320 px. Mejor si tiene fondo transparente o blanco.</p><button type="button" id="quitarLogo">Quitar logo</button></div></div>
  <label style="margin-top:16px">Tema</label>
  <div class="temas" role="radiogroup" aria-label="Tema">${TEMAS.map(([k,n,bg,card,top])=>`<label><input type="radio" name="tema" value="${k}" ${marcaTmp.tema===k?'checked':''}>${n}<span class="muestra" style="background:${bg}"><span style="height:14px;background:${top}"></span><span style="margin:8px;height:18px;border-radius:5px;background:${card}"></span></span></label>`).join('')}</div>
  <div class="row" style="margin-top:16px"><button class="pri" id="guardarMarca">Guardar marca</button><span class="mut">El tema se ve de inmediato como vista previa.</span></div></details>`;
}
function pintarLogoPrev(){const b=$('#logoPrev');if(!b)return;b.innerHTML=marcaTmp.logo?'<img alt="Logo" style="max-width:100%;max-height:100%">':'<span class="mut" style="color:var(--inklogo)">Sin logo</span>';if(marcaTmp.logo)b.firstChild.src=marcaTmp.logo}
function leerLogo(file){
  return new Promise((ok,mal)=>{
    if(!file)return mal(new Error('Sin archivo'));if(file.size>5e6)return mal(new Error('La imagen pesa más de 5 MB'));
    const url=URL.createObjectURL(file),img=new Image();
    img.onload=()=>{const max=320,w0=img.naturalWidth||max,h0=img.naturalHeight||max,f=Math.min(1,max/Math.max(w0,h0)),w=Math.max(1,Math.round(w0*f)),h=Math.max(1,Math.round(h0*f));
      const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(img,0,0,w,h);URL.revokeObjectURL(url);
      let d=c.toDataURL('image/png');if(d.length>350000)d=c.toDataURL('image/webp',.85);if(d.length>350000)return mal(new Error('El logo es demasiado pesado; usa uno más simple'));ok(d)};
    img.onerror=()=>{URL.revokeObjectURL(url);mal(new Error('No se pudo leer la imagen'))};img.src=url;
  });
}
async function guardarMarca(){
  if(ocupado||!marcaTmp)return;ocupado=true;
  try{await q(sb.rpc('actualizar_marca_empresa',{emp:AC.empresa_id,p_logo:marcaTmp.logo,p_tema:marcaTmp.tema}));
    ACOPIOS.filter(a=>a.empresa_id===AC.empresa_id).forEach(a=>{a.empresas=a.empresas||{};a.empresas.logo=marcaTmp.logo;a.empresas.tema=marcaTmp.tema});
    if(AC.empresas){AC.empresas.logo=marcaTmp.logo;AC.empresas.tema=marcaTmp.tema}
    aplicarMarca();toast('Marca guardada')}catch(e){}finally{ocupado=false}
}

/* ============ Datos de prueba en la base real ============ */
async function seedFichas(){
  if(DB.proveedores.length){toast('Ya hay proveedores registrados');return}
  ocupado=true;cargando('Cargando fichas de prueba…');const t=hoy();
  try{
    const prov=await q(sb.from('proveedores').insert([
      ['Carbones del Alto Chicamocha (prueba)','901234567-1',240],['Minera San Cayetano (prueba)','900876111-4',18],['Coquizables La Esperanza (prueba)','901555320-8',400],
      ['Carbones Tópaga (prueba)','800432900-2',150],['Mineros de Lenguazaque (prueba)','900111222-5',300],['Minas El Tunal (prueba)','901999004-0',-6]
    ].map(([n,nit,d],i)=>({acopio_id:ACID(),nombre:n,nit,rucom:'RUCOM-PRUEBA-'+(i+1),rucom_vence:addDays(t,d)}))).select());
    const pid=i=>prov[i].id;
    const mn=await q(sb.from('minas').insert([
      [0,'Mina La Chapa','FHM-081','Socha',900,['MV','BV'],'MV'],[0,'Mina El Mortiño','GCL-152','Socotá',1200,['BV'],'BV'],[1,'Mina San Cayetano','ECJ-091','Samacá',25,['AV','TE'],'AV'],
      [2,'Mina La Esperanza','HJL-207','Guachetá',700,['MV','AV'],'MV'],[3,'Mina Las Brisas','DKO-114','Tópaga',500,['MV'],'MV'],[4,'Mina El Volcán','IGQ-330','Lenguazaque',800,['AV','MV'],'AV'],
      [4,'Mina Santa Bárbara','IGQ-331','Cucunubá',650,['AV'],'AV'],[5,'Mina El Tunal','BJF-045','Tasco',300,['BV','MV'],'BV']
    ].map(([p,n,ti,mu,d,tp,df])=>({acopio_id:ACID(),proveedor_id:pid(p),nombre:n,titulo:ti,municipio:mu,departamento:mu==='Guachetá'||mu==='Lenguazaque'||mu==='Cucunubá'?'Cundinamarca':'Boyacá',titulo_vence:addDays(t,d),tipos:tp,tipo_defecto:df}))).select());
    const vehs=[['TSK412',0,12400,'Doble troque'],['TSK877',0,12650,'Doble troque'],['SXT220',0,15600,'Tractomula'],['BXK301',1,12300,'Doble troque'],['UAB118',2,12800,'Doble troque'],['UAB560',2,12550,'Doble troque'],
      ['GHP904',3,15400,'Tractomula'],['GHP317',3,12450,'Doble troque'],['WDE233',4,12700,'Doble troque'],['WDE781',4,15800,'Tractomula'],['LNZ045',5,12600,'Doble troque'],['LNZ812',5,12350,'Doble troque'],
      ['CCB509',6,12500,'Doble troque'],['TAS119',7,12900,'Doble troque'],['SOG622',1,15550,'Tractomula'],['BYC330',3,12750,'Doble troque']];
    await q(sb.from('vehiculos').insert(vehs.map(([pl,mi,ta,cl])=>({acopio_id:ACID(),placa:pl,proveedor_id:mn[mi].proveedor_id,mina_id:mn[mi].id,tara_kg:ta,clase:cl}))));
    await cargarMaestros();toast('Fichas de prueba cargadas');
  }catch(e){}finally{ocupado=false;render()}
}
/* ============ Empresa demo al día: se rellena sola cada vez que se abre la App ============ */
const esDemo=()=>!!(AC&&AC.empresas&&String(AC.empresas.nit||'').replace(/\D/g,'')==='999999999');
const horaDec=()=>{const a=enBog(new Date());return +a.slice(11,13)+ +a.slice(14,16)/60};
function filaSimulada(v,fecha,h,etapas){const m=M(v.mina),decl=rnd()<.8&&m.def?m.def:pick(m.tipos),real=rnd()<.9?decl:pick(['BV','MV','AV','TE']);
  const carga=v.clase==='Tractomula'?30000+rnd()*4200:16200+rnd()*3200,pe=Math.round((v.tara+carga)/10)*10,ps=Math.round((v.tara+(rnd()*2-1)*90)/10)*10;
  const [y,mo,dd]=fecha.split('-').map(Number),d=new Date(y,mo-1,dd,Math.floor(h),Math.floor((h%1)*60),0,0),lab=labSimulado(real),ev=evaluar(lab);
  return{fila:{acopio_id:ACID(),placa:v.placa,proveedor_id:v.prov,mina_id:m.id,tipo_declarado:decl,peso_entrada_kg:pe,peso_salida_kg:etapas.salida?ps:null,hora_entrada:d.toISOString(),hora_salida:etapas.salida?new Date(d.getTime()+45*60000).toISOString():null,
    fecha,pila_id:etapas.pila?((DB.pilas.find(p=>p.tipo===(ev.sem==='R'?'TE':ev.tipoReal))||DB.pilas[0]||{}).id||null):null,certificado_origen:'CO-'+Math.floor(100000+rnd()*899999),origen_pesaje:'simulado'},lab:etapas.lab?lab:null}}
async function insertarSimulados(items){if(!items.length)return 0;let n=0;
  for(let i=0;i<items.length;i+=150){const lote=items.slice(i,i+150),ins=await q(sb.from('viajes').insert(lote.map(x=>x.fila)).select('id'));n+=ins.length;
    const L=ins.map((r,j)=>{const l=lote[j].lab;return l&&{viaje_id:r.id,humedad:l.hum,cenizas:l.cen,volatiles:l.mv,azufre:l.az,poder_calorifico:l.pc,fsi:l.fsi}}).filter(Boolean);
    if(L.length)await q(sb.from('analisis_lab').insert(L))}
  return n}
let demoCorriendo=false;   // la demo corre aparte: no bloquea los botones de quien está trabajando
async function demoAlDia(){
  if(!esDemo()||rolAc()!=='admin'||demoCorriendo)return;
  const ok=DB.vehiculos.filter(v=>{const m=M(v.mina);return!bloqueo(v.prov,v.mina).length&&m.tipos&&m.tipos.length});if(!ok.length||!DB.pilas.length)return;
  demoCorriendo=true;let nuevos=0,completados=0;
  try{
    const t=hoy(),items=[];
    // 1. Días pasados sin viajes (últimos 30): jornada completa de 6 a 18 h
    for(let k=29;k>=1;k--){const f=addDays(t,-k);if(DB.viajes.some(v=>v.fecha===f))continue;
      const n=14+Math.floor(rnd()*12);Array.from({length:n},()=>6+rnd()*12).sort((a,b)=>a-b).forEach(h=>items.push(filaSimulada(pick(ok),f,h,{salida:true,lab:true,pila:true})))}
    // Camiones adentro (sin pesaje de salida): no pueden volver a entrar hasta salir
    const deHoy=DB.viajes.filter(v=>v.fecha===t),ahora=horaDec();
    const adentro=new Set(DB.viajes.filter(v=>v.ps==null).map(v=>v.placa));
    // 3. Completar los viajes de hoy que ya llevan rato en el acopio
    for(const v of deHoy){const[a,b]=v.hora.split(':').map(Number),edad=ahora-(a+b/60),ve=V(v.placa)||{tara:12000};
      const up={};if(!v.pila&&edad>.6)up.pila_id=(DB.pilas.find(p=>p.tipo===(v.lab?(v.lab.sem==='R'?'TE':v.lab.tipoReal):v.tipoDecl))||DB.pilas[0]).id;
      if(v.ps==null&&edad>1.2){adentro.delete(v.placa);up.peso_salida_kg=Math.round((ve.tara+(rnd()*2-1)*90)/10)*10;up.hora_salida=new Date().toISOString()}
      if(Object.keys(up).length){await q(sb.from('viajes').update(up).eq('id',v.id));completados++}
      if(!v.lab&&edad>1.5){const l=labSimulado(v.tipoDecl);await q(sb.from('analisis_lab').insert({viaje_id:v.id,humedad:l.hum,cenizas:l.cen,volatiles:l.mv,azufre:l.az,poder_calorifico:l.pc,fsi:l.fsi}));completados++}}
    // 2. Hoy: los viajes que ya deberían haber llegado a esta hora
    const avance=Math.min(1,Math.max(0,(ahora-6)/12)),meta=16+(+t.slice(8)%3)*4,
      esperados=Math.round(meta*avance),faltan=Math.max(0,esperados-deHoy.length);
    if(faltan){const desde=Math.max(6,...deHoy.map(v=>{const[a,b]=v.hora.split(':').map(Number);return a+b/60})),hasta=Math.max(desde+.1,Math.min(ahora,18));
      Array.from({length:faltan},()=>desde+rnd()*(hasta-desde)).sort((a,b)=>a-b).forEach((h,i)=>{const resta=faltan-i,edad=ahora-h;
        const et={pila:edad>.5&&resta>3,lab:edad>1&&resta>4,salida:edad>.75&&resta>2},lib=et.salida?ok:ok.filter(v=>!adentro.has(v.placa));if(!lib.length)return;const ve=pick(lib);if(!et.salida)adentro.add(ve.placa);items.push(filaSimulada(ve,t,h,et))})}
    // Si otra sesión ya agregó viajes de hoy mientras tanto, no se agregan otra vez (evita duplicar la demo)
    {const ya=await q(sb.from('viajes').select('id').eq('acopio_id',ACID()).eq('fecha',t));if(ya.length>deHoy.length)items.splice(0,items.length,...items.filter(x=>x.fila.fecha!==t))}
    nuevos=await insertarSimulados(items);
    if(nuevos||completados){await cargarViajes();toast('Demo al día: '+nuevos+' viajes nuevos'+(completados?', '+completados+' etapas completadas':''))}
  }catch(e){}finally{demoCorriendo=false}
  if(nuevos||completados)pintarCambios();
}
async function simularDia(n){
  const ok=DB.vehiculos.filter(v=>{const m=M(v.mina);return!bloqueo(v.prov,v.mina).length&&m.tipos.length});
  if(!ok.length){toast('No hay vehículos con documentos vigentes');return}
  ocupado=true;cargando('Simulando '+n+' viajes…');
  try{
    const ahora=new Date(),fin=Math.max(ahora.getHours()+ahora.getMinutes()/60,7),horas=Array.from({length:n},()=>6+rnd()*(fin-6)).sort((a,b)=>a-b);
    const filas=[],labs=[];
    horas.forEach((h,i)=>{
      const resta0=n-i,libres=resta0>1?ok:ok.filter(x=>!DB.viajes.some(y=>y.placa===x.placa&&y.ps==null)&&!filas.some(y=>y.placa===x.placa&&y.peso_salida_kg==null)),v=pick(libres.length?libres:ok),m=M(v.mina),decl=rnd()<.8&&m.def?m.def:pick(m.tipos),real=rnd()<.9?decl:pick(['BV','MV','AV','TE']);
      const carga=v.clase==='Tractomula'?30000+rnd()*4200:16200+rnd()*3200,pe=Math.round((v.tara+carga)/10)*10,ps=Math.round((v.tara+(rnd()*2-1)*90)/10)*10;
      const d=new Date();d.setHours(Math.floor(h),Math.floor((h%1)*60),0,0);const resta=n-i,lab=labSimulado(real),ev=evaluar(lab);
      const conSalida=resta>1,conLab=resta>3,conPila=resta>4;
      filas.push({acopio_id:ACID(),placa:v.placa,proveedor_id:v.prov,mina_id:m.id,tipo_declarado:decl,peso_entrada_kg:pe,peso_salida_kg:conSalida?ps:null,hora_entrada:d.toISOString(),hora_salida:conSalida?new Date(d.getTime()+40*60000).toISOString():null,
        fecha:hoy(),pila_id:conPila?((DB.pilas.find(p=>p.tipo===(ev.sem==='R'?'TE':ev.tipoReal))||DB.pilas[0]||{}).id||null):null,certificado_origen:'CO-'+Math.floor(100000+rnd()*899999),origen_pesaje:'simulado'});
      labs.push(conLab?lab:null);
    });
    const ins=await q(sb.from('viajes').insert(filas).select('id'));
    const L=ins.map((r,i)=>labs[i]&&{viaje_id:r.id,humedad:labs[i].hum,cenizas:labs[i].cen,volatiles:labs[i].mv,azufre:labs[i].az,poder_calorifico:labs[i].pc,fsi:labs[i].fsi}).filter(Boolean);
    if(L.length)await q(sb.from('analisis_lab').insert(L));
    await cargarViajes();toast(n+' viajes simulados');location.hash='#inicio';
  }catch(e){}finally{ocupado=false;render()}
}

/* ============ Sesión, roles y navegación ============ */
const ROLES={admin:'Administrador del acopio',gerente:'Gerente',bascula:'Báscula',laboratorio:'Laboratorio',patio:'Patio',contabilidad:'Contabilidad'};
const ROLES_EMP={admin_empresa:'Administrador de la empresa',gerente_empresa:'Gerente de la empresa'};
const ROL_MINERO='Proveedor (dueño, ingeniero o contador de la mina)';
const nombreRol=r=>r==='superadmin'?'Superadministrador':r==='minero'?ROL_MINERO:ROLES[r]||ROLES_EMP[r]||'Sin rol';
const esEmpresa=()=>YO&&(YO.rol==='admin_empresa'||YO.rol==='gerente_empresa');
// Rol con el que se actúa dentro del acopio abierto (igual que en la base de datos)
const rolAc=()=>!YO?null:YO.rol==='superadmin'?'admin':YO.rol==='admin_empresa'?'admin':YO.rol==='gerente_empresa'?'gerente':YO.rol;
const vistas={empresa:vEmpresa,inicio:vInicio,bascula:vBascula,laboratorio:vLab,patio:vPatio,hornos:vHornos,pagos:vPagos,maestros:vMaestros,usuarios:vUsuarios,acopios:vAcopios,mina:vMina};
const PERMISOS={superadmin:['inicio','maestros','empresa','acopios','pagos','bascula','laboratorio','patio','usuarios'],
  admin_empresa:['empresa','maestros','inicio','pagos','bascula','laboratorio','patio','usuarios'],gerente_empresa:['empresa','maestros','inicio','pagos','usuarios'],
  admin:['inicio','maestros','bascula','laboratorio','patio','pagos','usuarios'],gerente:['inicio','maestros','pagos'],bascula:['bascula','maestros'],laboratorio:['laboratorio','maestros'],patio:['patio','maestros'],contabilidad:['pagos','maestros','inicio'],minero:['mina']};
const permitidas=()=>{if(!YO)return[];let p=PERMISOS[YO.rol]||[];if(!AC)return p.filter(k=>k==='acopios');
  if(hornosOn()&&HORNOS_ROLES.includes(YO.rol)){const i=p.indexOf('patio');p=i>=0?[...p.slice(0,i+1),'hornos',...p.slice(i+1)]:[...p.slice(0,3),'hornos',...p.slice(3)]}return p};
const vistaActual=()=>{const k=(location.hash||'').slice(1),p=permitidas();return p.includes(k)?k:p[0]};
const ICO={mina:'<path d="M2 20l7-11 4 6 3-4 6 9zM2 20h20M14 4l3 3M17 4l-3 3"/>',inicio:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',empresa:'<path d="M3 21V7l7-4v18M10 21h11V10l-7-3M14 12h3M14 16h3M6 9h1M6 13h1M6 17h1"/>',
  acopios:'<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',bascula:'<path d="M12 3v3M5 9h14M6 9l-3 7a3 3 0 0 0 6 0zM18 9l-3 7a3 3 0 0 0 6 0zM12 6v15M8 21h8"/>',
  laboratorio:'<path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7 15h10"/>',patio:'<path d="M2 20l6-9 4 5 3-4 7 8zM2 20h20"/>',
  pagos:'<path d="M3 6h18v12H3zM3 10h18M7 15h4"/>',hornos:'<path d="M12 3c1.5 3 5 5 5 9.5a5 5 0 0 1-10 0c0-2 1-3.5 2.2-4.5.1 2 1 3 2 3.2C11 8 10.5 5.5 12 3zM4 21h16"/>',maestros:'<path d="M4 4h10l6 6v10H4zM14 4v6h6M8 14h8M8 17h5"/>',usuarios:'<path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M22 21a5 5 0 0 0-5-5"/>',
  menu:'<path d="M4 7h16M4 12h16M4 17h10"/>',cerrar:'<path d="M6 6l12 12M18 6 6 18"/>',campana:'<path d="M6 17v-6a6 6 0 0 1 12 0v6l2 1H4zM10 21h4"/>',luna:'<path d="M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z"/>',panel:'<path d="M4 5h16v14H4zM10 5v14M17 10l-2 2 2 2"/>',
  mas:'<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  amp:'<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',back:'<path d="m15 5-7 7 7 7"/>',warn:'<path d="M12 3 2 20h20zM12 10v4M12 17v.5"/>',x:'<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
  chk:'<path d="m5 12 4 4 10-10"/>',wa:'<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/>'};
const NOMBRES={mina:'Mis viajes',inicio:'Gerente',empresa:'Empresa',acopios:'Acopios',bascula:'Báscula',laboratorio:'Laboratorio',patio:'Patio',hornos:'Hornos',pagos:'Pagos',maestros:'Datos',usuarios:'Usuarios'};
const svg=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICO[k]+'</svg>';
function pintarMenu(k,p){
  if(p.length<=1){$('#tabs').innerHTML='';document.body.classList.add('sin-menu');return}document.body.classList.remove('sin-menu');
  const muchos=p.length>4;
  $('#tabs').innerHTML=p.map((h,i)=>`<a href="#${h}" title="${NOMBRES[h]}" class="${h===k?'on':''} ${muchos&&i>=4?'extra':''}" ${h===k?'aria-current="page"':''}>${svg(h)}<span>${NOMBRES[h]}</span></a>`).join('')
    +`<button class="mas ${p.indexOf(k)>=4?'on':''}" id="btnMas" aria-haspopup="true" aria-expanded="${LAT.abierto}">${svg('menu')}<span>Menú</span></button>`;
}
/* ============ Menú lateral de vidrio (v4.1): fijo y contraíble en PC; se abre desde "Menú" en el celular ============ */
const SECC=[['Control',['mina','inicio','empresa','acopios','pagos']],['Operación',['bascula','laboratorio','patio','hornos']],['Configuración',['maestros','usuarios']]];
const VIDRIOS=[['firme','Firme'],['medio','Medio'],['transparente','Transparente']];
const LAT={abierto:false,panel:false,html:''};
const enPC=()=>matchMedia('(min-width:1100px)').matches;
// Preferencias de este equipo: nivel de vidrio, menú contraído y modo noche (usa la plantilla Oscura sin cambiar la de la empresa)
const vidrio=()=>{const v=LS('menu_vidrio');return VIDRIOS.some(x=>x[0]===v)?v:'transparente'};
const temaEmpresa=()=>{const t=((AC&&AC.empresas)||{}).tema;return['grafito','oscura','gris','clara'].includes(t)?t:'grafito'};
// Las alertas son las mismas de la pantalla Gerente (últimos 7 días) y solo para quien ya puede verla
const veAlertas=()=>!!AC&&permitidas().includes('inicio');
const alertasMenu=()=>{if(!veAlertas())return[];const d=addDays(hoy(),-6);return alertas(DB.viajes.filter(v=>v.fecha>=d)).sort((a,b)=>(a[0]==='bad'?0:1)-(b[0]==='bad'?0:1))};
const kLeidas=()=>'alertas_leidas_'+YO.id+'_'+(AC?AC.id:'');
const leidas=()=>{const l=LS(kLeidas());return Array.isArray(l)?l:[]};
function pintarLateral(){
  const c=$('#latC');if(!c)return;
  document.documentElement.dataset.vidrio=vidrio();document.body.classList.toggle('lat-min',!!LS('menu_min'));
  const k=YO&&vistaActual(),p=YO?permitidas():[];
  if(p.length<=1){LAT.html=c.innerHTML='';cerrarLateral();return}
  const al=alertasMenu(),ya=leidas(),nuevas=al.filter(a=>!ya.includes(a[1])).length,cnt99=nuevas>99?'99+':nuevas,emp=$('#empNombre').textContent;
  const subs=k==='maestros'?[...document.querySelectorAll('#view .fichas [data-fx]')].map(x=>[x.dataset.fx,x.lastElementChild.textContent]):[];
  let h;
  if(LAT.panel&&veAlertas())h=`<div class="lat-ph"><button class="lat-r" data-lat="volver" aria-label="Volver al menú">${svg('back')}</button><div><b>Alertas</b><span>${nuevas?nuevas+' sin leer':'Todo leído'} · últimos 7 días</span></div></div>
    ${nuevas?'<button class="lat-todo" data-lat="leer">Marcar todas como leídas</button>':''}
    <div class="lat-sc" tabindex="0" role="region" aria-label="Lista de alertas">${al.map(([t,tx,id])=>`<button class="lat-al ${t} ${ya.includes(tx)?'ya':''}" data-latal="${esc(tx)}" ${id?`data-viaje="${esc(id)}"`:''}><i></i><span>${esc(tx)}</span></button>`).join('')||'<p class="lat-va">Sin alertas.</p>'}</div>`;
  else h=`<div class="lat-sc">
    ${veAlertas()?`<button class="lat-i" data-lat="alertas" title="Alertas">${svg('campana')}<span>Alertas</span>${nuevas?`<em aria-label="${nuevas} sin leer">${cnt99}</em>`:''}</button>`:''}
    ${SECC.map(([t,l])=>{const x=l.filter(z=>p.includes(z));return x.length?`<h2 class="lat-t"><span>${t}</span></h2>`+x.map(z=>`<a class="lat-i ${z===k?'on':''}" href="#${z}" title="${NOMBRES[z]}" ${z===k?'aria-current="page"':''}>${svg(z)}<span>${NOMBRES[z]}</span></a>${z==='maestros'&&subs.length?`<div class="lat-sub">${subs.map(([f,n])=>`<button data-fx="${f}">${esc(n)}</button>`).join('')}</div>`:''}`).join(''):''}).join('')}</div>`;
  h=`<div class="lat-cab"><b>${esc(emp)}</b><button class="lat-r" data-lat="cerrar" aria-label="Cerrar el menú">${svg('cerrar')}</button></div>${h}<div class="lat-pie">
    ${temaEmpresa()!=='oscura'?`<button class="lat-i" data-lat="noche" role="switch" aria-checked="${!!LS('modo_noche')}" title="Modo noche">${svg('luna')}<span>Modo noche</span><u></u></button>`:''}
    <div class="lat-v" role="group" aria-label="Nivel de vidrio del menú">${VIDRIOS.map(([v,n])=>`<button data-vidrio="${v}" aria-pressed="${v===vidrio()}">${n}</button>`).join('')}</div>
    <button class="lat-i lat-con" data-lat="contraer" aria-expanded="${!LS('menu_min')}" title="Contraer o expandir (Ctrl+B)">${svg('panel')}<span>Contraer menú</span></button></div>`;
  if(h!==LAT.html){const sc=c.querySelector('.lat-sc'),y=sc?sc.scrollTop:0,mismo=LAT.pintado===LAT.panel,f=c.contains(document.activeElement)?document.activeElement:null,
      q=f&&['lat','vidrio','latal','fx'].map(a=>f.dataset[a]!==undefined&&`[data-${a}="${CSS.escape(f.dataset[a])}"]`).find(Boolean)||(f&&f.getAttribute('href')&&`[href="${f.getAttribute('href')}"]`);
    LAT.html=h;c.innerHTML=h;c.className=mismo?'':LAT.panel?'entra':'sale';LAT.pintado=LAT.panel;
    if(mismo&&sc)c.querySelector('.lat-sc').scrollTop=y;if(q){const n=c.querySelector(q);if(n)n.focus({preventScroll:true})}}
  // Al cambiar de sección, la opción activa queda a la vista aunque la lista sea larga
  const on=c.querySelector('.lat-i.on'),sc=c.querySelector('.lat-sc');
  if(on&&sc.clientHeight&&LAT.k!==k+LAT.abierto+LAT.panel){LAT.k=k+LAT.abierto+LAT.panel;const fin=on.nextElementSibling&&on.nextElementSibling.classList.contains('lat-sub')?on.nextElementSibling:on,a=sc.getBoundingClientRect(),o=on.getBoundingClientRect(),z=fin.getBoundingClientRect();
    if(o.top<a.top+8)sc.scrollTop-=a.top+8-o.top;else if(z.bottom>a.bottom-16)sc.scrollTop+=Math.min(z.bottom-a.bottom+16,o.top-a.top-44)}
  moverTab();
}
function moverTab(){const t=$('#latTab'),on=$('#latC .lat-i.on');if(!t)return;if(!on||!on.offsetHeight){t.style.opacity=0;return}
  const a=on.getBoundingClientRect(),b=$('#lat').getBoundingClientRect(),s=on.closest('.lat-sc').getBoundingClientRect(),y=a.top-b.top;
  const fuera=a.top<s.top-4||a.bottom>s.bottom+4;t.style.opacity=fuera?0:1;on.classList.toggle('pega',!fuera);t.style.transform=`translateY(${y}px)`}
function abrirLateral(){LAT.abierto=true;document.body.classList.add('lat-on');$('#view').inert=true;const b=$('#btnMas');if(b)b.setAttribute('aria-expanded','true');pintarLateral();const c=$('#latC [data-lat=cerrar]');if(c)c.focus({preventScroll:true})}
function cerrarLateral(){if(!LAT.abierto)return;LAT.abierto=LAT.panel=false;document.body.classList.remove('lat-on');$('#view').inert=false;pintarLateral();const b=$('#btnMas');if(b){b.setAttribute('aria-expanded','false');b.focus({preventScroll:true})}}
function accionLateral(a){
  if(a==='cerrar')return cerrarLateral();
  if(a==='alertas'){if(enPC()&&LS('menu_min'))LS('menu_min',false);LAT.panel=true;pintarLateral();const v=$('#latC [data-lat=volver]');if(v)v.focus({preventScroll:true});return}
  if(a==='volver'){LAT.panel=false;pintarLateral();const v=$('#latC [data-lat=alertas]');if(v)v.focus({preventScroll:true});return}
  if(a==='leer'){LS(kLeidas(),alertasMenu().map(x=>x[1]));pintarLateral();return}
  if(a==='noche'){LS('modo_noche',!LS('modo_noche'));aplicarMarca();pintarLateral();return}
  if(a==='contraer'){LS('menu_min',!LS('menu_min'));LAT.panel=false;pintarLateral()}
}
function leerAlerta(tx,id){const hay=alertasMenu().map(x=>x[1]);LS(kLeidas(),[...new Set([...leidas(),tx])].filter(x=>hay.includes(x)));pintarLateral();if(id)fichaViaje(id)}
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='b'&&YO&&enPC()&&permitidas().length>1){e.preventDefault();accionLateral('contraer')}
  if(e.key==='Escape'&&!$('#modal').classList.contains('on')){if(LAT.panel)accionLateral('volver');else cerrarLateral()}});
document.addEventListener('scroll',e=>{if(e.target.classList&&e.target.classList.contains('lat-sc')){const t=$('#latTab');t.style.transition='none';moverTab();requestAnimationFrame(()=>{t.style.transition=''})}},true);
window.addEventListener('resize',()=>{if(enPC())cerrarLateral();moverTab()});
const LS=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');localStorage.setItem(k,JSON.stringify(v))}catch(e){return null}};
function aplicarMarca(){
  const e=(AC&&AC.empresas)||(YO?null:LS('ultima_marca'))||{},tema=['grafito','oscura','gris','clara'].includes(e.tema)?e.tema:'grafito';
  document.documentElement.dataset.theme=YO&&AC&&LS('modo_noche')?'oscura':tema;
  const tc=document.querySelector('meta[name=theme-color]');if(tc)tc.content=getComputedStyle(document.documentElement).getPropertyValue('--top').trim()||'#16181b';
  const ini=(e.nombre||'Acopio Carbón').split(/\s+/).filter(w=>w.length>2).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'AC';
  const lb=$('#logoBox');lb.innerHTML=e.logo?'<img alt="">':esc(ini);if(e.logo)lb.firstChild.src=e.logo;
  $('#empNombre').textContent=e.nombre||'Acopio de Carbón';
  if(AC&&AC.empresas)LS('ultima_marca',{nombre:e.nombre,logo:e.logo||null,tema});
}
function render(){
  if(!YO)return vLogin();
  document.body.classList.remove('en-login');
  const k=vistaActual(),p=permitidas();
  document.body.classList.toggle('vista-gerente',k==='inicio');
  pintarMenu(k,p);aplicarMarca();pintarCabecera();$('#logoBox').classList.toggle('prov',YO.rol==='minero');
  if(!k){pintarLateral();$('#view').innerHTML='<div class="card"><h3>Sin acceso</h3><p>Tu usuario está inactivo, no tiene rol o tu acopio o empresa están suspendidos. Comunícate con el administrador.</p></div>';return}
  vistas[k]();pintarLateral();
}
function pintarCabecera(){
  const sub=$('header .sub');if(!sub)return;
  if(YO&&(YO.rol==='superadmin'||esEmpresa())&&ACOPIOS.length>1){
    sub.innerHTML='<select id="selAcopio" aria-label="Cambiar de acopio">'+ACOPIOS.map(a=>`<option value="${a.id}" ${AC&&a.id===AC.id?'selected':''}>${esc(a.nombre)}, ${esc(a.codigo)}${a.activo?'':' (suspendido)'}</option>`).join('')+'</select>';
  }else sub.textContent=AC?AC.nombre+', '+AC.codigo:'Recepción de carbón metalúrgico';
}
/* ============ Acceso (v3.1): identidad a la izquierda, formulario a la derecha, soporte, estado y recuperación ============ */
const VERSION='v4.1';
// Canal de soporte de la plataforma: se muestra solo si está lleno (WhatsApp con indicativo, sin espacios: '573001234567')
const SOPORTE={whatsapp:'573506360029',correo:''};
// Ventas: WhatsApp comercial para "Solicitar una demostración" (con indicativo, sin espacios). Vacío = no se muestra el botón.
const DEMO={whatsapp:'573506360003'};
const BENEFICIOS=[['bascula','Cada viaje trazado','De la báscula al pago: peso, análisis, pila y liquidación en un solo registro.'],
  ['laboratorio','Precio justo por calidad','El castigo y el precio salen de las reglas vigentes el día del análisis, sin discusiones.'],
  ['mina','Proveedores informados','Cada proveedor ve sus viajes, su calidad y lo que se le va a pagar.']];
const beneficiosHtml=c=>`<ul class="ben ${c}">${BENEFICIOS.map(([k,t,d])=>`<li><span class="ben-i">${svg(k)}</span><span><b>${t}</b>${d}</span></li>`).join('')}</ul>`;
const ICO_WA='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/></svg>',
  ICO_MAIL='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18v12H3zM3 7l9 6 9-6"/></svg>';
const soporteHtml=(motivo)=>{const m=encodeURIComponent(motivo||'Hola, necesito ayuda con la App de acopio de carbón.');
  return (SOPORTE.whatsapp?`<a href="https://wa.me/${SOPORTE.whatsapp}?text=${m}" target="_blank" rel="noopener">${ICO_WA}WhatsApp de soporte</a>`:'')+(SOPORTE.correo?`<a href="mailto:${SOPORTE.correo}?subject=${encodeURIComponent('Soporte App de acopio')}&body=${m}">${ICO_MAIL}${esc(SOPORTE.correo)}</a>`:'')};
async function estadoSistema(){const el=$('#estSis');if(!el)return;
  try{const r=await fetch(SUPABASE_URL+'/auth/v1/health',{headers:{apikey:SUPABASE_KEY},cache:'no-store'});el.className='estado-sis '+(r.ok?'ok':'mal');el.lastChild.textContent=r.ok?'Sistema operativo':'El servidor no responde; inténtalo en unos minutos'}
  catch(e){el.className='estado-sis mal';el.lastChild.textContent=navigator.onLine===false?'Sin internet en este equipo':'No hay conexión con el servidor'}}
// Órbita del acceso (v3.3, idea del "Hero 79" de shadcnspace, hecha desde cero): el acopio al centro, un anillo 3D de tarjetas
// de vidrio con cada etapa del viaje girando a su alrededor y un sello de texto que rota. Con "reducir movimiento" queda quieta.
const ETAPAS_ORB=[['bascula','Báscula','Peso de entrada y salida'],['laboratorio','Laboratorio','Cenizas, volátiles y azufre'],['patio','Patio','Pila y saldo en patio'],
  ['pagos','Liquidación','Precio y castigo por calidad'],['mina','Proveedor','Ve sus viajes y pagos'],['hornos','Coque','Del patio a los hornos']];
function orbitaHtml(){const n=ETAPAS_ORB.length;
  return`<div class="orbita" aria-hidden="true"><div class="orb-esc"><div class="orb-inc"><div class="orb-anillo">
   ${ETAPAS_ORB.map(([k,t,s],i)=>`<div class="orb-t" style="--a:${(360/n*i).toFixed(2)}deg"><div class="orb-cara">${svg(k)}<b>${t}</b><span>${s}</span></div></div>`).join('')}
   </div></div><div class="orb-nucleo"><span class="orb-brasa"></span>${svg('bascula')}<b>Tu acopio</b></div></div>
   <svg class="orb-sello" viewBox="0 0 120 120"><defs><path id="orbTxt" d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0"/></defs><text><textPath href="#orbTxt">TRAZABILIDAD · CALIDAD · PAGO JUSTO · </textPath></text></svg></div>`}
function vLogin(){
  $('#tabs').innerHTML='';pintarLateral();aplicarMarca();const bc=$('#btnCuenta');if(bc)bc.remove();document.body.classList.add('en-login');
  const nom=$('#empNombre').textContent,logo=$('#logoBox').innerHTML,sop=soporteHtml();
  $('#view').innerHTML=`<div class="acceso">
   <section class="acc-id" aria-label="Acopio de carbón">
    <div class="acc-foto" aria-hidden="true"></div>
    <div class="marca"><span class="logo-box" aria-hidden="true">${logo}</span><div><div class="emp">${esc(nom)}</div><div class="sub2">Plataforma para centros de acopio de carbón</div></div></div>
    <h1>Controla tus compras de carbón con trazabilidad, calidad y pago justo.</h1>
    <p class="lead desk">Báscula, laboratorio, patio y pagos conectados en una sola App, y un portal para que cada proveedor vea lo que entregó.</p>
    ${DEMO.whatsapp?`<a class="demo-cta desk" href="https://wa.me/${DEMO.whatsapp}?text=${encodeURIComponent('Hola, quiero una demostración de la App de acopio de carbón para mi empresa.')}" target="_blank" rel="noopener">${ICO_WA}Solicitar una demostración</a>`:''}
    ${orbitaHtml()}
    ${beneficiosHtml('desk')}
   </section>
   <section class="acc-form">
    <form id="fLogin" method="post" action="#" novalidate autocomplete="on">
     <h2>Ingresar</h2><p class="mut" style="margin:0">Usa el correo y la contraseña que te asignó el administrador.</p>
     <label for="lgE">Correo</label><input id="lgE" name="email" type="email" inputmode="email" autocomplete="username" required>
     <label for="lgP">Contraseña</label><div class="ojo"><input id="lgP" name="pass" type="password" autocomplete="current-password" required><button type="button" id="verClave" aria-controls="lgP" aria-pressed="false">Mostrar</button></div>
     <div class="err" id="lgErr" role="alert"></div>
     <button class="cta" id="lgBtn">Ingresar al sistema</button>
     <button type="button" class="olv" id="olvide">¿Olvidaste tu contraseña?</button>
    </form>
    <div class="pie"><span class="estado-sis" id="estSis" aria-live="polite"><i></i><span>Revisando el servidor…</span></span>
     ${sop?`<div class="soporte">${sop}</div>`:'<span>¿Problemas para entrar? Escríbele al administrador de tu empresa.</span>'}
     <span>Acopio de Carbón ${VERSION}</span></div>
    ${beneficiosHtml('cel')}
    ${DEMO.whatsapp?`<a class="demo-cta cel" href="https://wa.me/${DEMO.whatsapp}?text=${encodeURIComponent('Hola, quiero una demostración de la App de acopio de carbón para mi empresa.')}" target="_blank" rel="noopener">${ICO_WA}Solicitar una demostración</a>`:''}
   </section></div>`;
  estadoSistema();
}
function errLogin(m){const e=$('#lgErr');if(e){e.textContent=m;e.classList.toggle('on',!!m)}}
function msgAuth(error){const m=String(error&&error.message||'');
  if(m==='Invalid login credentials')return'Correo o contraseña incorrectos. Revisa mayúsculas y que el correo esté bien escrito.';
  if(/Email not confirmed/i.test(m))return'Tu correo aún no está confirmado. Pide al administrador que lo active.';
  if(/rate limit|too many/i.test(m))return'Demasiados intentos seguidos. Espera unos minutos y vuelve a intentar.';
  if(sinRed(m))return'No hay conexión con el servidor. Revisa la señal e inténtalo otra vez.';
  return'No se pudo ingresar: '+m}
function vOlvide(){const em=($('#lgE')&&$('#lgE').value)||'';
  modal(`<div class="row" style="justify-content:space-between"><h2 style="margin:0">Recuperar contraseña</h2><button data-close>Cerrar</button></div>
  <p class="mut">Escribe tu correo. Si está registrado, te llega un enlace para crear una contraseña nueva.</p>
  <form id="fOlv" method="post" action="#"><label for="olE">Correo</label><input id="olE" name="email" type="email" autocomplete="username" required value="${esc(em)}">
  <button class="pri" style="width:100%;margin-top:16px">Enviar enlace</button></form>
  <p class="demo">Si no te llega en 10 minutos (revisa también "Spam"), pide al administrador de tu empresa que te asigne una contraseña nueva desde Usuarios.</p>
  ${soporteHtml('Hola, no puedo entrar a la App de acopio y necesito restablecer mi contraseña. Mi correo es '+em)?`<div class="soporte">${soporteHtml('Hola, no puedo entrar a la App de acopio y necesito restablecer mi contraseña. Mi correo es '+em)}</div>`:''}`)}
function vClaveNueva(){
  modal(`<h2>Crea tu contraseña nueva</h2><p class="mut">Entraste con el enlace de recuperación. Escribe la contraseña que vas a usar desde ahora.</p>
  <form id="fPass" method="post" action="#"><label for="np1">Nueva contraseña (mínimo 8 caracteres)</label><input id="np1" name="p1" type="password" minlength="8" required autocomplete="new-password">
  <label for="np2" style="margin-top:8px">Repetir contraseña</label><input id="np2" name="p2" type="password" minlength="8" required autocomplete="new-password">
  <button class="pri" style="margin-top:16px;width:100%">Guardar contraseña</button></form>`)}
async function entrarAcopio(id){
  AC=ACOPIOS.find(a=>a.id===id)||null;
  if(YO.rol==='superadmin'||esEmpresa()){try{localStorage.setItem('acopio_sel_'+YO.id,id||'')}catch(e){}}
  if(!AC){render();return}
  if(YO.rol==='minero'){cargando('Cargando tus viajes…');await cargarMinero();render();return}
  cargando('Cargando '+AC.nombre+'…');bState={modo:'entrada',placa:'',mina:null,tipo:null,salidaId:null};labSel=null;LIQS=[];
  await Promise.all([cargarMaestros(),cargarViajes()]);await cargarPatio();suscribir();
  try{const kd='datos_'+YO.id+'_'+AC.id;if(faltanDatos()&&permitidas().includes('maestros')&&!sessionStorage.getItem(kd)){sessionStorage.setItem(kd,'1');location.hash='#maestros'}}catch(e){}
  render();
  // Demo (solo empresa demo y administrador): se completa después de mostrar la pantalla, sin hacer esperar
  if(esDemo()&&rolAc()==='admin'){const ac=AC.id;(async()=>{try{await demoAlDia();if(!AC||AC.id!==ac)return;await cargarPatio();const ns=await demoSalidas();if(ns&&AC&&AC.id===ac){toast('Demo al día: '+ns+' salidas de pila simuladas');pintarCambios()}}catch(e){}})()}
}
async function leerAcopios(){let r=await sb.from('acopios').select('*, empresas(id,nit,nombre,activo,logo,tema,modulo_hornos)').order('nombre');
  if(r.error)r=await sb.from('acopios').select('*, empresas(id,nit,nombre,activo,logo,tema)').order('nombre');
  if(r.error){toast('Error: '+r.error.message);throw r.error}return r.data}
let reintentoT=null;
async function iniciarSesion(){
  const{data:{session}}=await sb.auth.getSession();
  if(!session){YO=null;render();return}
  cargando();
  try{
    const pf=await q(sb.from('perfiles').select('*').eq('id',session.user.id).maybeSingle());
    let b=$('#btnCuenta');if(!b){b=document.createElement('button');b.id='btnCuenta';b.setAttribute('aria-label','Mi cuenta');$('header .wrap').appendChild(b)}
    b.textContent=(pf&&pf.nombre||session.user.email).split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase();
    if(!pf||!pf.activo){YO={rol:'-',nombre:session.user.email,email:session.user.email};AC=null;render();return}
    YO={...pf,email:session.user.email};b.title=YO.nombre+' ('+nombreRol(YO.rol)+')';
    ACOPIOS=await leerAcopios();
    if(esEmpresa())ACOPIOS=ACOPIOS.filter(a=>a.empresa_id===YO.empresa_id);else if(YO.rol!=='superadmin')ACOPIOS=ACOPIOS.filter(a=>a.id===YO.acopio_id);
    let id=YO.acopio_id;
    if(YO.rol==='superadmin'||esEmpresa()){let g='';try{g=localStorage.getItem('acopio_sel_'+YO.id)||''}catch(e){}id=ACOPIOS.some(a=>a.id===g)?g:(ACOPIOS[0]&&ACOPIOS[0].id)}
    await entrarAcopio(id);
  }catch(e){$('#view').innerHTML='<div class="card sinred"><p>No se pudo cargar la información. Revisa tu conexión: la App vuelve a intentarlo sola cada 15 segundos.</p><button class="pri" data-reintentar>Intentar ahora</button></div>';clearTimeout(reintentoT);reintentoT=setTimeout(()=>{if($('#view .sinred'))iniciarSesion()},15000)}
}
function vCuenta(){
  const emp=AC&&AC.empresas;
  modal(`<div class="row" style="justify-content:space-between"><h2>Mi cuenta</h2><button data-close>Cerrar</button></div>
  <dl class="kv"><dt>Nombre</dt><dd>${esc(YO.nombre)}</dd><dt>Correo</dt><dd>${esc(YO.email)}</dd><dt>Rol</dt><dd>${esc(nombreRol(YO.rol))}</dd><dt>Empresa</dt><dd>${esc(emp?emp.nombre:'—')}</dd><dt>Acopio</dt><dd>${esc(AC?AC.nombre+' ('+AC.codigo+')':'—')}</dd></dl>
  <h3 style="margin-top:16px">Cambiar contraseña</h3><form id="fPass"><label for="np1">Nueva contraseña (mínimo 8 caracteres)</label><input id="np1" name="p1" type="password" minlength="8" required autocomplete="new-password">
  <label for="np2" style="margin-top:8px">Repetir contraseña</label><input id="np2" name="p2" type="password" minlength="8" required autocomplete="new-password">
  <button class="pri" style="margin-top:8px">Guardar contraseña</button></form>
  <button id="salir" style="margin-top:16px;width:100%">Cerrar sesión</button>`);
}

/* ============ Usuarios (acopio y empresa) ============ */
// Cliente aparte para registrar usuarios sin cerrar la sesión de quien los crea.
const sbAlta=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'acopio-alta'}});
const celular=v=>{let d=String(v||'').replace(/\D/g,'');if(d.length===10&&d[0]==='3')d='57'+d;return d.length>=11?'+'+d:null};
async function crearUsuario({acopioId=null,empresaId=null,nombre,email,clave,rol,proveedorId=null,minaId=null,telefono=null}){
  if(rol==='minero'&&!proveedorId)throw new Error('Elige el proveedor');
  if(rol==='minero'&&!telefono)throw new Error('Escribe el celular del proveedor (10 dígitos)');
  if(clave.length<8)throw new Error('La contraseña debe tener al menos 8 caracteres');
  const{data,error}=await sbAlta.auth.signUp({email,password:clave});
  if(error)throw new Error(error.message.includes('registered')?'Ese correo ya está registrado':error.message);
  if(!data.user||(data.user.identities&&data.user.identities.length===0))throw new Error('Ese correo ya está registrado');
  await sbAlta.auth.signOut().catch(()=>{});
  const fila={id:data.user.id,acopio_id:acopioId,empresa_id:empresaId,nombre,email,rol};if(rol==='minero'){fila.proveedor_id=proveedorId;fila.mina_id=minaId||null;fila.telefono=telefono}
  let{error:e2}=await sb.from('perfiles').insert(fila);
  if(e2&&/telefono/.test(e2.message||'')){delete fila.telefono;({error:e2}=await sb.from('perfiles').insert(fila))}
  if(e2)throw new Error(e2.message);
  return{id:data.user.id,nombre,email,rol,proveedor_id:fila.proveedor_id||null,mina_id:fila.mina_id||null,acopio_id:acopioId,empresa_id:empresaId};
}
let USUARIOS=[];
const puedeUsuarios=()=>['superadmin','admin_empresa','admin'].includes(YO.rol);
const puedeEmpresaUsuarios=()=>['superadmin','admin_empresa'].includes(YO.rol);
async function vUsuarios(){
  cargando('Cargando usuarios…');
  try{
    const ac=await q(sb.from('perfiles').select('*').eq('acopio_id',ACID()).order('nombre'));
    const em=(YO.rol==='superadmin'||esEmpresa())?await q(sb.from('perfiles').select('*').eq('empresa_id',AC.empresa_id).order('nombre')):[];
    USUARIOS=em.concat(ac);
  }catch(e){return}
  if(vistaActual()!=='usuarios')return;
  const edita=puedeUsuarios(),emp=AC.empresas||{};
  const fila=u=>{const opts=u.rol==='minero'?{minero:ROL_MINERO}:u.empresa_id?ROLES_EMP:ROLES,ok=edita&&u.id!==YO.id&&(!u.empresa_id||puedeEmpresaUsuarios())&&(u.rol!=='minero'||puedeEmpresaUsuarios()),ini=String(u.nombre||'?').split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase();
    return`<div class="per ${u.activo?'':'off'}"><span class="av">${esc(ini)}</span><span class="d"><b>${esc(u.nombre)}${u.id===YO.id?' <span class="chip c-n">tú</span>':''}</b><span class="mut">${esc(u.email||'')}${u.rol==='minero'?', '+esc((DB.proveedores.find(p=>p.id===u.proveedor_id)||{}).nombre||'proveedor')+(u.mina_id?', '+esc((DB.minas.find(m=>m.id===u.mina_id)||{}).nombre||'mina'):', todas sus minas')+(u.telefono?', '+esc(u.telefono):''):''}</span></span>
    <span class="st3">${u.activo?'<span class="chip c-ok">Activo</span>':'<span class="chip c-bad">Inactivo</span>'}</span>
    <span class="ctl"><select data-urol="${u.id}" aria-label="Rol de ${esc(u.nombre)}" ${ok&&u.rol!=='minero'?'':'disabled'}>${Object.entries(opts).map(([k,l])=>`<option value="${k}" ${k===u.rol?'selected':''}>${l}</option>`).join('')}</select>${ok?`<button data-uact="${u.id}">${u.activo?'Desactivar':'Activar'}</button>`:''}${edita&&u.activo&&u.id!==YO.id?`<button data-uenv="${u.id}" title="Enviar el enlace y el correo por WhatsApp">Enviar acceso</button>`:''}${edita&&u.id!==YO.id&&u.rol!=='superadmin'&&(!u.empresa_id||puedeEmpresaUsuarios())&&(u.rol!=='minero'||puedeEmpresaUsuarios())?`<button data-uclave="${u.id}" title="Asignar una contraseña nueva si la olvidó">Nueva contraseña</button>`:''}</span></div>`};
  const opcRol='<option value="" selected disabled>Elige el rol…</option>'+Object.entries(ROLES).map(([k,l])=>`<option value="${k}">${l} (${esc(AC.nombre)})</option>`).join('')+(puedeEmpresaUsuarios()?Object.entries(ROLES_EMP).map(([k,l])=>`<option value="${k}">${l} (todos los acopios)</option>`).join(''):'');
  const tabla=(t,lista)=>`<div class="card anim"><h3>${t} <span class="mut">(${lista.filter(u=>u.activo).length} activos)</span></h3><div class="pers">${lista.map(fila).join('')||'<p class="vacio">Sin usuarios.</p>'}</div></div>`;
  $('#view').innerHTML=`<div class="cab"><div><h1>Usuarios</h1><div class="mut">Cada persona entra con su correo y solo ve las pantallas de su rol.</div></div></div>
  ${(YO.rol==='superadmin'||esEmpresa())?tabla('Empresa '+esc(emp.nombre||'')+' (ven todos sus acopios)',USUARIOS.filter(u=>u.empresa_id)):''}
  ${tabla('Acopio '+esc(AC.nombre),USUARIOS.filter(u=>u.acopio_id))}
  ${edita?`<div class="card anim"><h3>Agregar personal de la empresa</h3><form id="fU" class="f2"><input name="nombre" placeholder="Nombre completo" required><input name="email" type="email" placeholder="Correo" required autocomplete="off">
  <input name="clave" type="text" placeholder="Contraseña inicial (mín. 8)" minlength="8" required autocomplete="off"><select name="rol" aria-label="Rol" id="uRol" required>${opcRol}</select><button class="dark">Crear usuario</button></form>
  <p class="demo">Para las personas que trabajan en el acopio o en la empresa compradora. Entrega la contraseña inicial a la persona; ella puede cambiarla en "Cuenta". Un usuario desactivado no puede entrar.</p></div>`:''}
  ${edita&&puedeEmpresaUsuarios()?`<div class="card anim prov-alta"><h3><span class="logo-box prov" aria-hidden="true" style="width:32px;height:32px;font-size:14px;display:inline-grid;vertical-align:middle;margin-right:8px">P</span>Dar acceso a un proveedor</h3>
  <p class="mut" style="margin:0 0 16px">El proveedor es otra empresa: la que le vende el carbón. Este acceso queda con el rol Proveedor y no se puede cambiar a otro rol.</p>
  <form id="fUP" class="f2"><select name="proveedor" id="uProv" aria-label="Proveedor" required><option value="">Proveedor…</option>${DB.proveedores.map(p=>`<option value="${p.id}">${esc(p.nombre)}${p.nit?' (NIT '+esc(p.nit)+')':''}</option>`).join('')}</select><select name="mina" id="uMina" aria-label="Mina (opcional)"><option value="">Todas sus minas</option></select>
  <input name="nombre" placeholder="Nombre de la persona (dueño, ingeniero o contador)" required><input name="telefono" type="tel" inputmode="tel" placeholder="Celular con WhatsApp, ej. 300 123 4567" required minlength="10" autocomplete="off">
  <input name="email" type="email" placeholder="Correo" required autocomplete="off"><input name="clave" type="text" placeholder="Contraseña inicial (mín. 8)" minlength="8" required autocomplete="off"><button class="pri">Dar acceso al proveedor</button></form>
  <p class="demo">Solo verá sus viajes: báscula, calidad, precio y valor, y sus liquidaciones, en todos los acopios de la empresa donde tenga el mismo NIT; si eliges una mina, solo esa mina. El celular queda guardado para el ingreso con código por WhatsApp o SMS.</p></div>`:''}`;
}

/* ============ Enviar acceso por WhatsApp (todos los roles) ============ */
// Mismo enlace para todos: cada persona entra con su correo y ve solo lo de su rol. La contraseña no va en el mensaje.
const QUE_VE={admin:'todo el acopio',gerente:'el reporte del acopio, pagos y hornos',bascula:'la báscula',laboratorio:'el laboratorio',patio:'el patio y las pilas',contabilidad:'los pagos a proveedores',
  admin_empresa:'todos los acopios de la empresa',gerente_empresa:'el consolidado de la empresa',minero:'lo que pasó por báscula (entrada, salida y neto), la calidad de cada viaje con su castigo o rechazo, el precio y el valor (estimado hasta que se liquida) y tus liquidaciones'};
function enviarAcceso(u,nuevo){if(!u)return;
  const url=location.origin&&location.origin.startsWith('http')?location.origin+location.pathname.replace(/index\.html$/,''):'https://acopios.paisminero.com/';
  const txt=`Hola ${String(u.nombre||'').split(/\s+/)[0]}. Ya tienes acceso a la App de acopio de ${(AC&&AC.empresas&&AC.empresas.nombre)||'carbón'}.\n\nEntra aquí: ${url}\nCorreo: ${u.email||''}\nContraseña: te la envío en otro mensaje (la puedes cambiar en "Mi cuenta").\n\nVerás ${QUE_VE[u.rol]||'las pantallas de tu rol'}.\nPara tenerla como aplicación: en el celular abre el enlace en Chrome y toca ⋮ > "Agregar a la pantalla principal" (en iPhone, Safari > Compartir > "Agregar a inicio").`;
  modal(`<div class="row" style="justify-content:space-between"><h2 style="margin:0">${nuevo?'Usuario creado: ':''}enviar acceso</h2><button data-close>Cerrar</button></div>
  <p class="mut">Mensaje para ${esc(u.nombre)} (${esc(nombreRol(u.rol))}). No lleva la contraseña: envíala aparte.</p>
  <textarea id="txAcceso" rows="9" style="width:100%" aria-label="Mensaje de acceso">${esc(txt)}</textarea>
  <div class="row" style="margin-top:8px"><button class="pri" id="lnkWa" data-wa="https://wa.me/?text=${encodeURIComponent(txt)}">Enviar por WhatsApp</button><button data-copiar="txAcceso">Copiar mensaje</button></div>`)}

/* ============ Portal del proveedor (rol "minero" en la base) ============
   v2.12 (decisiones de Carlos, 20-12-2026): el proveedor es otra empresa, distinta de la compradora. Ve lo que pasó por báscula
   (entrada, salida y neto con sus horas), la calidad de cada viaje con su castigo o rechazo, el precio por tonelada y el valor
   (estimado desde el análisis, definitivo al liquidar) y, si le vende a varios acopios de la misma empresa, todo junto. */
let minR='30',minAc='',MIN={info:null,vs:[],liqs:[]};
const fMill=v=>v>=1e6?'$ '+(v/1e6).toLocaleString('es-CO',{maximumFractionDigits:1})+' M':fCOP(v),fDia=d=>d?String(d).slice(8,10)+'/'+String(d).slice(5,7)+'/'+String(d).slice(0,4):'';
const TIPO_N={BV:'Bajo volátil',MV:'Medio volátil',AV:'Alto volátil',TE:'Térmico'};
async function rpcs(ns,args){const r=await Promise.all(ns.map((n,i)=>sb.rpc(n,args[i]||undefined)));const e=r.find(x=>x.error);if(e)throw e.error;return r.map(x=>x.data)}
async function cargarMinero(){const desde=addDays(hoy(),-(+minR-1));
  try{const [i,v,l]=await rpcs(['proveedor_info','proveedor_viajes','proveedor_liquidaciones'],[null,{p_desde:desde},null]);MIN={info:(i||[])[0]||null,vs:v||[],liqs:l||[]}}
  catch(e){if(sinRed(e.message||'')){toast('Sin conexión con el servidor: revisa la señal e inténtalo otra vez.');MIN={info:null,vs:[],liqs:[]};return}
    // Supabase todavía sin v2.12: se usa lo de v2.11 (un acopio, solo el neto, valor solo al liquidar)
    try{const [i,v,l]=await rpcs(['minero_info','minero_viajes','minero_liquidaciones'],[null,{p_desde:desde},null]);const I=(i||[])[0]||null;
      MIN={info:I&&{...I,acopios:[I.acopio]},vs:(v||[]).map(x=>({...x,acopio:I&&I.acopio,estimado:false,precio_ton:x.valor!=null?x.precio_ton:null})),liqs:(l||[]).map(x=>({...x,acopio:I&&I.acopio}))}}
    catch(e2){MIN={info:null,vs:[],liqs:[]}}}}
function estadoMin(v){if(v.semaforo==='R')return['Rechazado','c-bad'];if(v.neto_kg==null)return['En el acopio','c-info'];if(!v.semaforo)return['Esperando laboratorio','c-info'];
  if(v.liquidacion)return[v.pagada?'Pagado':'Liquidado, por pagar',v.pagada?'c-money':'c-val'];return['Analizado, por liquidar','c-val']}
function cabeceraProveedor(){const I=MIN.info;if(!I)return;
  const ini=String(I.proveedor||'P').split(/\s+/).filter(w=>w.length>2).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'P';
  $('#logoBox').textContent=ini;$('#logoBox').classList.add('prov');$('#empNombre').textContent=I.proveedor||'Proveedor';
  const s=$('header .sub');if(s)s.textContent='Proveedor de '+(I.empresa||'la empresa compradora')}
function tarjetaViaje(v,variosAc){const [e,c]=estadoMin(v),hora=x=>x?fFH(x).slice(6):'';
  const cal=v.semaforo==='R'?`<b>Rechazado:</b> ${esc(v.motivo||'fuera de especificación')}`:v.semaforo==='A'?`<b>Castigo ${String(+v.castigo_pct).replace('.',',')} %:</b> ${esc(v.motivo||'')}`:v.semaforo==='V'?'<b>Cumple</b> la especificación':'<span class="mut">El laboratorio aún no lo analiza</span>';
  return`<article class="tv">
   <div class="tv-h"><span class="pla">${esc(v.placa)}</span><span class="d"><b>${esc(fFH(v.hora_entrada))}</b><span class="mut">${esc(v.mina||'')}${variosAc?' · '+esc(v.acopio||''):''}</span></span></div>
   <div class="tv-b"><div><span>Entrada</span><b>${v.entrada_kg!=null?fKg(v.entrada_kg):'—'}</b><em>${hora(v.hora_entrada)}</em></div>
    <div><span>Salida (tara)</span><b>${v.salida_kg!=null?fKg(v.salida_kg):'—'}</b><em>${v.salida_kg!=null?hora(v.hora_salida):'aún adentro'}</em></div>
    <div class="n"><span>Neto</span><b>${v.neto_kg!=null?fT(v.neto_kg):'—'}</b><em>${v.tipo_real?esc(TIPO_N[v.tipo_real]||v.tipo_real):'declarado '+esc(v.tipo_declarado||'')}</em></div></div>
   <p class="tv-q">${cal}</p>
   <div class="tv-v"><span class="l"><span class="chip ${c}">${e}</span><span class="${v.precio_ton!=null?'val':'mut'}">${v.precio_ton!=null?fCOP(+v.precio_ton)+' / t':'Sin precio todavía'}</span><span class="tv-id mut">${esc(v.id)}${v.liquidacion?' · '+esc(v.liquidacion):''}</span></span>
    <span class="r">${v.valor!=null?`<b>${fCOP(+v.valor)}</b>${v.estimado&&v.semaforo!=='R'?'<span class="chip c-val">Estimado</span>':''}`:'<b class="mut">—</b>'}</span></div>
  </article>`}
function vMina(){
  const I=MIN.info;if(!I){$('#view').innerHTML='<div class="card"><h3>Sin datos</h3><p>Tu usuario no tiene un proveedor asignado o el acopio está suspendido. Comunícate con el administrador de la empresa compradora.</p></div>';return}
  cabeceraProveedor();
  const acs=(I.acopios||[]).filter(Boolean),varios=acs.length>1;if(minAc&&!acs.includes(minAc))minAc='';
  const vs=minAc?MIN.vs.filter(v=>v.acopio===minAc):MIN.vs,lq=minAc?MIN.liqs.filter(l=>l.acopio===minAc):MIN.liqs,sum=(a,f)=>a.reduce((s,x)=>s+(+f(x)||0),0);
  const kg=sum(vs,v=>v.neto_kg),re=vs.filter(v=>v.semaforo==='R'),ca=vs.filter(v=>v.semaforo==='A'),cv=vs.filter(v=>v.valor!=null),
    val=sum(cv,v=>v.valor),est=sum(cv.filter(v=>v.estimado),v=>v.valor),liq=val-est,pag=sum(cv.filter(v=>v.pagada),v=>v.valor),
    ok=cv.filter(v=>v.semaforo!=='R'),kgOk=sum(ok,v=>v.neto_kg),prom=kgOk?val/(kgOk/1000):0,sinA=vs.filter(v=>!v.semaforo&&v.neto_kg!=null),adentro=vs.filter(v=>v.neto_kg==null).length;
  const G={};ok.forEach(v=>{const k=v.tipo_real||'?',g=G[k]||(G[k]={n:0,kg:0,val:0,cas:0});g.n++;g.kg+=+v.neto_kg||0;g.val+=+v.valor||0;g.cas+=(+v.castigo_pct||0)*(+v.neto_kg||0)});
  const filas=Object.entries(G).sort((a,b)=>b[1].kg-a[1].kg);
  $('#view').innerHTML=`<div class="cab"><div><h1>Mis viajes</h1><div class="mut">${I.mina?esc(I.mina)+(I.titulo?' (título '+esc(I.titulo)+')':''):'Todas tus minas'} · vendido a ${esc(I.empresa||'')}${varios?', '+acs.length+' acopios':acs[0]?', '+esc(acs[0]):''}</div></div>
    <div class="cab-acc"><div class="seg" role="group" aria-label="Periodo">${[['7','7 días'],['30','30 días'],['90','90 días']].map(([k,l])=>`<button data-mr="${k}" class="${minR===k?'on':''}" aria-pressed="${minR===k}">${l}</button>`).join('')}</div>
    ${varios?`<select id="minAc" aria-label="Acopio" style="width:auto;min-height:48px"><option value="">Todos los acopios</option>${acs.map(a=>`<option ${a===minAc?'selected':''}>${esc(a)}</option>`).join('')}</select>`:''}</div></div>
  <div class="tab">
   <div class="hero s5 anim" style="display:block"><div class="l">Valor de tu carbón, últimos ${minR} días</div>
    <div class="big" style="font-size:clamp(40px,10vw,60px)">${cnt(val,'cop',fMill(val))}</div>
    <div class="ln"><span>Liquidado <b>${fCOP(liq)}</b>, pagado <b class="pag">${fCOP(pag)}</b></span><span>Estimado sin liquidar <b class="est">${fCOP(est)}</b></span>${sinA.length?`<span>${sinA.length} viaje${sinA.length===1?'':'s'} (${fT(sum(sinA,v=>v.neto_kg))}) esperando laboratorio</span>`:''}</div></div>
   <div class="kp s7 anim" style="align-content:start">
    <div class="k"><div class="v">${cnt(vs.length,'n',vs.length)}</div><div class="t">Viajes, ${fT(kg)} netas${adentro?`, ${adentro} adentro`:''}</div></div>
    <div class="k tone-val"><div class="v">${prom?fCOP(Math.round(prom)):'—'}</div><div class="t">Precio promedio por t</div></div>
    <div class="k ${ca.length?'tone-val':''}"><div class="v">${cnt(ca.length,'n',ca.length)}</div><div class="t">Con castigo por calidad</div></div>
    <div class="k ${re.length?'tone-bad':''}"><div class="v">${cnt(re.length,'n',re.length)}</div><div class="t">Rechazados, ${fT(sum(re,v=>v.neto_kg))}</div></div></div>
   <div class="card s12 anim" style="margin:0"><h3>Acumulado por calidad</h3>${filas.length||re.length?`<div class="cq">
    ${filas.map(([k,g])=>`<div><span class="n"><span class="sw t${k.toLowerCase()}"></span>${esc(TIPO_N[k]||k)}</span><b>${fCOP(g.val)}</b>
      <span class="mut">${g.n} viaje${g.n===1?'':'s'} · ${fT(g.kg)} · ${g.kg?fCOP(Math.round(g.val/(g.kg/1000)))+' / t':'—'} · castigo ${g.kg?String(Math.round(g.cas/g.kg*10)/10).replace('.',','):0} %</span></div>`).join('')}
    ${re.length?`<div class="x"><span class="n">Rechazados</span><b>$ 0</b><span class="mut">${re.length} viaje${re.length===1?'':'s'} · ${fT(sum(re,v=>v.neto_kg))}</span></div>`:''}</div>`:'<p class="vacio">Todavía no hay viajes analizados en este periodo.</p>'}
    <p class="demo">El precio es el del tipo de carbón el día del análisis, menos el castigo por calidad. Es estimado hasta que se liquida; un viaje rechazado vale $ 0.</p></div>
  </div>
  <div class="card anim" style="margin-top:16px"><h3>Liquidaciones (${lq.length})</h3>${lq.length?`<div class="cq">
   ${lq.map(l=>`<div><span class="n">${esc(l.numero)} ${l.estado==='pagada'?`<span class="chip c-money">Pagada ${l.pagado_en?esc(fFH(l.pagado_en).slice(0,5)):''}</span>`:'<span class="chip c-val">Por pagar</span>'}</span><b class="${l.estado==='pagada'?'money':'val'}">${fCOP(+l.valor)}</b>
     <span class="mut">${esc(fDia(l.desde))} a ${esc(fDia(l.hasta))} · ${l.viajes} viajes · ${fT(+l.toneladas*1000)}${varios?' · '+esc(l.acopio||''):''}${I.mina?' · solo tu mina':''}</span></div>`).join('')}</div>`:'<p class="vacio">Aún no hay liquidaciones.</p>'}</div>
  <h2 class="anim" style="margin:24px 2px 16px">Viajes, últimos ${minR} días (${vs.length})</h2>
  ${vs.length?`<div class="tvs">${vs.map(v=>tarjetaViaje(v,varios)).join('')}</div>`:'<div class="card"><p class="vacio">Sin viajes en este periodo.</p></div>'}`;
  entrada($('#view'));
}

/* ============ Vista consolidada de la empresa ============ */
let empR='hoy';
async function vEmpresa(){
  const emp=AC.empresas||{},acs=ACOPIOS.filter(a=>a.empresa_id===AC.empresa_id);
  cargando('Consolidando '+(emp.nombre||'la empresa')+'…');
  const t=hoy(),desde=empR==='hoy'?t:addDays(t,empR==='7'?-6:-29);let vs=[],es=[];
  try{[vs,es]=await Promise.all([todas(()=>sb.from('viajes').select('id,acopio_id,fecha,peso_entrada_kg,peso_salida_kg,analisis_lab(semaforo,castigo_pct,tipo_real,precio_ton)').in('acopio_id',acs.map(a=>a.id)).gte('fecha',desde).order('id')),
    q(sb.from('especificaciones').select('acopio_id,tipo_id,precio_ton').in('acopio_id',acs.map(a=>a.id)))])}catch(e){return}
  if(vistaActual()!=='empresa')return;
  const R=acs.map(a=>{const mine=vs.filter(v=>v.acopio_id===a.id);let kg=0,val=0,rech=0,proc=0;
    mine.forEach(v=>{const l=Array.isArray(v.analisis_lab)?v.analisis_lab[0]:v.analisis_lab;const n=v.peso_salida_kg!=null?v.peso_entrada_kg-v.peso_salida_kg:0;kg+=n;
      if(l&&l.semaforo==='R')rech++;if(v.peso_salida_kg==null||!l)proc++;
      if(l&&n){const pr=l.precio_ton!=null?+l.precio_ton:((es.find(e=>e.acopio_id===a.id&&e.tipo_id===l.tipo_real)||{}).precio_ton||0);val+=n/1000*pr*(1-Math.min(100,+l.castigo_pct)/100)}});
    return{a,n:mine.length,kg,val,rech,proc}});
  const tot=R.reduce((s,r)=>({n:s.n+r.n,kg:s.kg+r.kg,val:s.val+r.val,rech:s.rech+r.rech,proc:s.proc+r.proc}),{n:0,kg:0,val:0,rech:0,proc:0}),mx=Math.max(...R.map(r=>r.kg),1);
  $('#view').innerHTML=`<div class="cab"><div><h1>${esc(emp.nombre||'Empresa')}: ${fT(tot.kg)} ${empR==='hoy'?'hoy':'en '+empR+' días'}</h1>
   <div class="mut">NIT ${esc(emp.nit||'—')}, ${acs.length} acopio${acs.length===1?'':'s'}</div></div>
   <div class="cab-acc"><div class="seg" role="group" aria-label="Periodo">${[['hoy','Hoy'],['7','7 días'],['30','30 días']].map(([k,l])=>`<button data-er="${k}" class="${empR===k?'on':''}" aria-pressed="${empR===k}">${l}</button>`).join('')}</div></div></div>
  <div class="kpis emp anim"><div class="kpi hero"><div class="l">Toneladas netas</div><div class="v">${cnt(tot.kg,'t1',(tot.kg/1000).toLocaleString('es-CO',{maximumFractionDigits:1}))}</div></div>
   <div class="kpi"><div class="l">Viajes</div><div class="v">${cnt(tot.n,'n',tot.n)}</div></div><div class="kpi"><div class="l">En proceso</div><div class="v" style="color:${tot.proc?'var(--warn)':'inherit'}">${cnt(tot.proc,'n',tot.proc)}</div></div>
   <div class="kpi"><div class="l">Rechazados</div><div class="v" style="color:${tot.rech?'var(--bad)':'inherit'}">${cnt(tot.rech,'n',tot.rech)}</div></div>
   <div class="kpi"><div class="l">Valor a pagar</div><div class="v vcop">${cnt(tot.val,'cop',fCOP(tot.val))}</div></div></div>
  <div class="dos"><div class="card anim" style="margin:0"><h3>Toneladas por acopio</h3><div class="mzc">${dona(R.filter(r=>r.kg).map(r=>[r.a.nombre,r.kg]),tot.kg||1,(tot.kg/1000).toLocaleString('es-CO',{maximumFractionDigits:0}),'t netas')}<div class="leg">${R.map((r,i)=>`<div><i class="${COLS[i%5]}"></i><span>${esc(r.a.nombre)}</span><b>${fT(r.kg)}</b><em>${tot.kg?Math.round(r.kg/tot.kg*100):0} %</em></div>`).join('')}</div></div></div>
  <div class="card anim" style="margin:0"><h3>Valor a pagar por acopio</h3><div class="pbars">${R.map(r=>`<div><span class="n">${esc(r.a.nombre)}</span><span class="t2"><i class="gx" style="width:${(r.val/Math.max(...R.map(x=>x.val),1)*100).toFixed(1)}%"></i></span><b>${fCOP(r.val)}</b></div>`).join('')}</div></div></div>
  <div class="card anim" style="margin-top:16px"><div class="scroll" tabindex="0"><table class="stack"><thead><tr><th>Acopio</th><th>Código</th><th class="num">Viajes</th><th class="num">Toneladas</th><th class="num">En proceso</th><th class="num">Rechazos</th><th class="num">Valor a pagar</th><th></th></tr></thead><tbody>
  ${R.map(r=>`<tr><td>${esc(r.a.nombre)}${r.a.activo?'':' <span class="chip c-bad">Suspendido</span>'}</td><td>${esc(r.a.codigo)}</td><td class="num">${r.n}</td><td class="num">${fT(r.kg)}</td><td class="num">${r.proc}</td><td class="num">${r.rech}</td><td class="num">${fCOP(r.val)}</td><td><button data-entrar="${r.a.id}">Abrir</button></td></tr>`).join('')}
  </tbody></table></div><p class="demo">Valor a pagar con los precios y castigos de cada acopio; solo viajes con peso neto y análisis.</p></div>`;
}

/* ============ Acopios y empresas (superadministrador) ============ */
async function vAcopios(){
  cargando('Cargando acopios…');
  let us=[],vh=[],emps=[];
  try{[ACOPIOS,emps,us,vh]=await Promise.all([leerAcopios(),q(sb.from('empresas').select('*').order('nombre')),q(sb.from('perfiles').select('acopio_id,empresa_id,activo')),q(sb.from('viajes').select('acopio_id').eq('fecha',hoy()))])}catch(e){return}
  if(vistaActual()!=='acopios')return;
  pintarCabecera();
  const cu=id=>us.filter(u=>u.acopio_id===id&&u.activo).length,cv=id=>vh.filter(v=>v.acopio_id===id).length;
  $('#view').innerHTML=`<div class="cab"><div><h1>Empresas y acopios</h1><div class="mut">Cada empresa (NIT) puede tener varios acopios. Los datos de cada acopio solo los ve su gente y los usuarios de su empresa. Tú los ves todos.</div></div></div>
  ${emps.map(e=>{const acs=ACOPIOS.filter(a=>a.empresa_id===e.id);return`<div class="card anim"><div class="row" style="justify-content:space-between"><div><h3 style="margin:0">${esc(e.nombre)}</h3><div class="mut">NIT ${esc(e.nit||'—')}, ${us.filter(u=>u.empresa_id===e.id&&u.activo).length} usuario(s) de empresa</div></div>
   <div class="row">${e.activo?'<span class="chip c-ok">Activa</span>':'<span class="chip c-bad">Suspendida</span>'}${'modulo_hornos' in e?`<button data-hmod="${e.id}" aria-pressed="${!!e.modulo_hornos}">${svg('hornos')}${e.modulo_hornos?'Hornos: activo':'Activar hornos'}</button>`:''}<button data-esusp="${e.id}">${e.activo?'Suspender empresa':'Reactivar empresa'}</button></div></div>
   <div class="acs">${acs.map(a=>`<div class="ac ${a.activo?'':'off'}"><div class="row" style="justify-content:space-between"><span class="cod">${esc(a.codigo)}</span>${a.activo?'<span class="chip c-ok">Activo</span>':'<span class="chip c-bad">Suspendido</span>'}</div>
    <b>${esc(a.nombre)}</b><span class="mut">${esc(a.municipio||'')}</span>
    <div class="ns"><div><b>${cnt(cv(a.id),'n',cv(a.id))}</b><span class="mut">viajes hoy</span></div><div><b>${cnt(cu(a.id),'n',cu(a.id))}</b><span class="mut">usuarios</span></div></div>
    <div class="row"><button class="pri" data-entrar="${a.id}">Entrar</button><button data-susp="${a.id}">${a.activo?'Suspender':'Reactivar'}</button></div></div>`).join('')||'<p class="vacio">Sin acopios.</p>'}</div></div>`}).join('')||'<div class="card"><p class="mut">Aún no hay empresas. Crea la primera abajo.</p></div>'}
  <div class="card anim"><h3>Nuevo acopio</h3><form id="fA"><div class="f2">
   <div><label>NIT de la empresa</label><input name="nit" id="aNit" required inputmode="numeric" placeholder="Ej. 900.123.456-7" list="dlNit"><datalist id="dlNit">${emps.map(e=>`<option value="${esc(e.nit||'')}">${esc(e.nombre)}</option>`).join('')}</datalist></div>
   <div><label>Razón social (solo si la empresa es nueva)</label><input name="razon" id="aRazon" aria-label="Razón social"></div>
   <div><label>Nombre del acopio</label><input name="nombre" required aria-label="Nombre del acopio"></div><div><label>Municipio</label><input name="municipio" required placeholder="Ej. Samacá"></div></div>
   <p class="mut" id="aNitInfo" style="margin:8px 0 0"></p>
   <h3 class="sec">Administrador</h3><div class="f2">
   <div><label>Tipo</label><select name="atipo" aria-label="Tipo de administrador"><option value="admin">Del acopio (solo este acopio)</option><option value="admin_empresa">De la empresa (todos sus acopios)</option><option value="">No crear ahora</option></select></div>
   <div><label>Nombre</label><input name="anombre" aria-label="Nombre del administrador"></div><div><label>Correo</label><input name="aemail" type="email" autocomplete="off" aria-label="Correo del administrador"></div>
   <div><label>Contraseña inicial (mín. 8)</label><input name="aclave" type="text" minlength="8" autocomplete="off" aria-label="Contraseña inicial del administrador"></div></div>
   <button class="pri" style="margin-top:16px">Crear acopio</button></form>
   <p class="demo">Si el NIT ya existe, el acopio se agrega a esa empresa. El código se genera solo con las 3 primeras letras del municipio y un consecutivo (Samacá → SAM01) y no se puede cambiar. Se cargan precios, especificaciones y pilas iniciales que el administrador puede ajustar.</p></div>`;
  const info=()=>{const n=normNit($('#aNit').value),e=emps.find(x=>x.nit===n);$('#aNitInfo').textContent=!n?'':e?'Empresa existente: '+e.nombre+' ('+ACOPIOS.filter(a=>a.empresa_id===e.id).length+' acopio(s)). El nuevo acopio se agregará a ella.':'Empresa nueva: escribe su razón social.';$('#aRazon').required=!!n&&!e;$('#aRazon').disabled=!!e};
  $('#aNit').addEventListener('input',info);
}
const normNit=t=>String(t||'').split('-')[0].replace(/[^0-9]/g,'');
async function crearAcopio(x){
  const nit=normNit(x.get('nit'));if(nit.length<5){toast('NIT no válido');return}
  let e=(await q(sb.from('empresas').select('*').eq('nit',nit))).at?.(0);
  if(!e){const razon=String(x.get('razon')||'').trim();if(!razon){toast('Escribe la razón social de la empresa nueva');return}
    e=await q(sb.from('empresas').insert({nit,nombre:razon}).select().single())}
  const nuevo=await q(sb.from('acopios').insert({empresa_id:e.id,nombre:String(x.get('nombre')).trim(),municipio:String(x.get('municipio')).trim(),nit:nit}).select().single());
  const tipo=String(x.get('atipo')||'');let msg='Acopio '+nuevo.codigo+' creado en '+e.nombre;
  if(tipo){const nombre=String(x.get('anombre')||'').trim(),email=String(x.get('aemail')||'').trim().toLowerCase(),clave=String(x.get('aclave')||'');
    if(!nombre||!email){toast(msg+'. Falta nombre o correo del administrador: créalo luego en Usuarios.');return}
    try{await crearUsuario(tipo==='admin'?{acopioId:nuevo.id,nombre,email,clave,rol:'admin'}:{empresaId:e.id,nombre,email,clave,rol:'admin_empresa'});msg+=' con su administrador'}
    catch(err){toast(msg+', pero no el administrador: '+err.message);return}}
  toast(msg);
}

/* ============ Eventos ============ */
window.addEventListener('hashchange',()=>{cerrarLateral();window.scrollTo(0,0);render()});
document.addEventListener('click',async e=>{
  if(e.target.id==='latVelo'||e.target.closest('#latC a.on')){cerrarLateral();return}
  const b=e.target.closest('button,[data-v],[data-pp],[data-amp],[data-fx]');if(!b)return;const d=b.dataset;
  if(d.back!==undefined&&PREV){const p=PREV;PREV=null;modal(p.html,p.full);return}
  if(b.id==='salir'){await sb.auth.signOut();location.reload();return}
  if(b.id==='verClave'){const i=$('#lgP'),v=i.type==='password';i.type=v?'text':'password';b.textContent=v?'Ocultar':'Mostrar';b.setAttribute('aria-pressed',String(v));return}
  if(b.id==='olvide'){vOlvide();return}
  if(d.uclave){const u=USUARIOS.find(x=>x.id===d.uclave);if(!u)return;const sug=Array.from(crypto.getRandomValues(new Uint8Array(9)),n=>'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n%55]).join('');
    modal(`<div class="row" style="justify-content:space-between"><h2 style="margin:0">Contraseña nueva</h2><button data-close>Cerrar</button></div>
    <p class="mut">Para <b>${esc(u.nombre)}</b> (${esc(u.email||'')}). Su contraseña anterior deja de servir. Entrégasela en persona o por un mensaje aparte; puede cambiarla luego en "Mi cuenta".</p>
    <form id="fNC" method="post" action="#" data-u="${u.id}"><label for="ncP">Contraseña nueva (mínimo 8)</label><input id="ncP" name="clave" type="text" minlength="8" required autocomplete="off" value="${sug}">
    <button class="pri" style="width:100%;margin-top:16px">Asignar contraseña</button></form>`);return}
  if(d.reintentar!==undefined){clearTimeout(reintentoT);iniciarSesion();return}
  if(b.id==='btnCuenta'){if(YO)vCuenta();return}
  if(d.entrar){location.hash='#inicio';await entrarAcopio(d.entrar);return}
  if(b.id==='btnMas'){abrirLateral();return}
  if(d.lat){accionLateral(d.lat);return}
  if(d.vidrio){LS('menu_vidrio',d.vidrio);pintarLateral();return}
  if(d.latal!==undefined){leerAlerta(d.latal,d.viaje);return}
  if(b.id==='guardarMarca'){guardarMarca();return}
  if(b.id==='quitarLogo'){marcaTmp.logo=null;pintarLogoPrev();return}
  if(d.mz){mezcla=d.mz;vInicio();return}
  if(d.fx){e.preventDefault();cerrarLateral();const x=document.getElementById(d.fx);if(x){if(x.tagName==='DETAILS')x.open=true;x.scrollIntoView({behavior:MOV?'smooth':'auto',block:'start'})}return}
  if(d.lf){if(LV){LV.f=d.lf;pintarLista()}return}
  if(d.amp){ampliar(d.amp);return}
  if(d.ampg){const g=GRUPOS.find(x=>x.k===d.ampg);if(g)listaViajes(g.n,g.vs,g.sub);return}
  if(d.cerrar){confirmarCierre(d.cerrar);return}
  if(d.cerrarok){if(ocupado)return;ocupado=true;cerrar();cargando('Cerrando liquidación…');try{const id=await q(sb.rpc('cerrar_liquidacion',{ac:ACID(),prov:d.cerrarok,p_desde:d.desde,p_hasta:d.hasta}));await cargarViajes();toast('Liquidación cerrada');ocupado=false;await vPagos();verLiquidacion(id)}catch(e){ocupado=false;vPagos()}finally{ocupado=false}return}
  if(d.pagar){if(ocupado)return;ocupado=true;try{await q(sb.rpc('marcar_liquidacion_pagada',{liq:d.pagar}));toast('Liquidación marcada como pagada')}catch(e){}finally{ocupado=false}vPagos();return}
  if(d.liq){verLiquidacion(d.liq);return}
  if(d.er){empR=d.er;vEmpresa();return}
  if(d.sal){formSalida(d.sal);return}
  if(d.tpila){origenPila(d.tpila);return}
  if(d.tcar){origenCargue(d.tcar);return}
  if(d.tsal){origenSalida(d.tsal);return}
  if(d.cargar){formCargue(d.cargar);return}
  if(d.agregar){const c=DB.cargues.find(x=>x.id===d.agregar);if(c)formCargue(c.horno,c.id);return}
  if(d.deshornar){formDeshorne(d.deshornar);return}
  if(d.anular){anularSalida(d.anular);return}
  if(d.anularok){if(ocupado)return;ocupado=true;try{await q(sb.from('salidas_pila').delete().eq('id',d.anularok));toast('Salida anulada: el carbón volvió a la pila')}catch(e){}finally{ocupado=false}cerrar();await cargarPatio();render();return}
  if(d.hmod){if(ocupado)return;ocupado=true;try{const e=(await q(sb.from('empresas').select('*').eq('id',d.hmod)))[0],era=!!e.modulo_hornos;await q(sb.from('empresas').update({modulo_hornos:!era}).eq('id',e.id));toast('Módulo de hornos '+(era?'apagado':'activado')+' para '+e.nombre);
    ACOPIOS=await leerAcopios();if(AC){AC=ACOPIOS.find(a=>a.id===AC.id)||AC;await cargarPatio()}}catch(e){}finally{ocupado=false}render();return}
  if(d.esusp){if(ocupado)return;ocupado=true;try{const e=(await q(sb.from('empresas').select('*').eq('id',d.esusp)))[0];await q(sb.from('empresas').update({activo:!e.activo}).eq('id',e.id));toast(e.nombre+(e.activo?' suspendida':' reactivada'))}catch(e){}finally{ocupado=false}vAcopios();return}
  if(d.susp){if(ocupado)return;const a=ACOPIOS.find(x=>x.id===d.susp);ocupado=true;try{await q(sb.from('acopios').update({activo:!a.activo}).eq('id',a.id));toast(a.nombre+(a.activo?' suspendido':' reactivado'))}catch(e){}finally{ocupado=false}vAcopios();return}
  if(d.wa){window.open(d.wa,'_blank','noopener');return}
  if(d.copiar){const x=$('#'+d.copiar);try{await navigator.clipboard.writeText(x.value);toast('Mensaje copiado')}catch(e){x.select();toast('Selecciona y copia el mensaje')}return}
  if(d.uenv){enviarAcceso(USUARIOS.find(x=>x.id===d.uenv));return}
  if(d.mr){minR=d.mr;await cargarMinero();vMina();return}
  if(d.uact){if(ocupado)return;const u=USUARIOS.find(x=>x.id===d.uact);ocupado=true;try{await q(sb.from('perfiles').update({activo:!u.activo}).eq('id',u.id));toast(u.nombre+(u.activo?' desactivado':' activado'))}catch(e){}finally{ocupado=false}vUsuarios();return}
  if(b.id==='borrarDatos'){modal(`<h2>¿Borrar los datos de ${esc(AC.nombre)}?</h2><p>Se eliminan todos los viajes, análisis, proveedores, minas y vehículos de este acopio. Se conservan usuarios, pilas, precios y especificaciones. No se puede deshacer.</p><div class="row"><button class="peligro" id="borrarOk">Sí, borrar</button><button data-close>Cancelar</button></div>`);return}
  if(b.id==='borrarOk'){if(ocupado)return;ocupado=true;cerrar();cargando('Borrando…');try{await q(sb.rpc('borrar_datos_acopio',{ac:ACID()}));toast('Datos borrados')}catch(e){}finally{ocupado=false}await entrarAcopio(ACID());return}
  if(d.r){rango=d.r;vInicio()}
  else if(b.id==='btnWa')resumenWa();
  else if(d.v)fichaViaje(d.v);
  else if(d.m){bState.modo=d.m;bState.salidaId=null;BasculaSimulada.bajar();vBascula()}
  else if(b.id==='btnPl'){const pl=$('#inPl').value.toUpperCase().replace(/[^A-Z0-9]/g,'');
    // Placa que no está en la lista: puede que el administrador de la empresa la acabe de registrar; se vuelve a leer la lista una vez
    if(pl&&!V(pl)){try{DB.vehiculos=(await q(sb.from('vehiculos').select('*').eq('acopio_id',ACID()).order('placa'))).map(mapVeh)}catch(e){}}
    identificar($('#inPl').value)}
  else if(b.id==='simLl'){
    if(bState.modo==='salida'){const dentro=DB.viajes.filter(v=>v.ps==null&&V(v.placa));if(!dentro.length){toast('No hay camiones dentro');return}const v=pick(dentro);bState.salidaId=v.id;BasculaSimulada.subir(Math.round((V(v.placa).tara+(rnd()*2-1)*80)/10)*10);vBascula()}
    else{if(!DB.vehiculos.length){toast('No hay vehículos registrados. Ve a Fichas.');return}const libres=DB.vehiculos.filter(v=>!DB.viajes.some(x=>x.ps==null&&x.placa===v.placa));identificar(pick(libres.length?libres:DB.vehiculos).placa)}}
  else if(b.id==='simBaj')BasculaSimulada.bajar();
  else if(d.tipo){bState.tipo=d.tipo;bState.cert=($('#inCert')||{}).value||'';vBascula()}
  else if(b.id==='capE')crearViaje();
  else if(b.id==='capS')cerrarSalida();
  else if(b.id==='regV')formVehiculo(bState.placa);
  else if(b.id==='addV')formVehiculo('');
  else if(b.id==='simLab'){const v=DB.viajes.find(x=>x.id===labSel),l=labSimulado(rnd()<.85?v.tipoDecl:pick(['BV','MV','AV','TE']));for(const k in l)$('#l_'+k).value=l[k];revisarLab()}
  else if(d.lab){labSel=d.lab;vLab();const f=$('#fL');if(f&&matchMedia('(max-width:899px)').matches)f.scrollIntoView({behavior:MOV?'smooth':'auto',block:'center'})}
  else if(d.asig){if(ocupado)return;const v=DB.viajes.find(x=>x.id===d.asig),pila=document.querySelector('select[data-pila="'+d.asig+'"]').value;ocupado=true;
    const antes=v.pila;try{await q(sb.from('viajes').update({pila_id:pila}).eq('id',v.id));v.pila=pila;await cargarPatio();toast(v.id+(antes?' movido a ':' descargado en ')+PI(pila).nombre);vPatio()}catch(e){}finally{ocupado=false}}
  else if(d.pr){pagoR=d.pr;vPagos()}
  else if(d.qrv){const v=V(d.qrv);modal(`<h2>Sticker del camión ${esc(v.placa)}</h2><p class="mut">Se pega en el parabrisas. Sirve para todos los viajes de este camión.</p><div class="ticket"><div class="qr">${qrSvg('VEH:'+v.placa)}</div><dl class="kv" style="flex:1"><dt>Placa</dt><dd>${esc(v.placa)}</dd><dt>Proveedor</dt><dd>${esc(P(v.prov).nombre)}</dd><dt>Mina</dt><dd>${esc(M(v.mina).nombre)}</dd></dl></div><button class="pri" data-close style="margin-top:16px">Cerrar</button>`)}
  else if(b.id==='seed'&&!ocupado)seedFichas();
  else if(b.id==='simDia'&&!ocupado)simularDia(20);
});
document.addEventListener('change',async e=>{
  const t=e.target,d=t.dataset;
  try{
    if(t.id==='minAc'){minAc=t.value;vMina();return}
    if(t.id==='inLogo'){try{marcaTmp.logo=await leerLogo(t.files[0]);pintarLogoPrev();toast('Logo listo: pulsa Guardar marca')}catch(err){toast(err.message)}t.value='';return}
    if(t.name==='tema'&&marcaTmp){marcaTmp.tema=t.value;document.documentElement.dataset.theme=t.value;return}
    if(t.id==='selAcopio'){location.hash='#inicio';await entrarAcopio(t.value)}
    else if(t.id==='selMina'){bState.mina=t.value;bState.tipo=null;vBascula()}
    else if(t.id==='selSal'){bState.salidaId=t.value||null;const v=DB.viajes.find(x=>x.id===t.value);if(v&&V(v.placa))BasculaSimulada.subir(Math.round((V(v.placa).tara+(rnd()*2-1)*80)/10)*10);vBascula()}
    else if(t.id==='selLab'){labSel=t.value||null;vLab()}
    else if(d.rv){await q(sb.from('proveedores').update({rucom_vence:t.value}).eq('id',d.rv));P(d.rv).rucomVence=t.value;toast('Fecha actualizada');vMaestros()}
    else if(t.name==='destino'&&t.closest('#fSal')){destinoSal();return}
    else if(d.hcap){const v=Number(t.value);if(!(v>0)){toast('La capacidad debe ser mayor que cero');return}await q(sb.from('hornos').update({capacidad_t:v}).eq('id',d.hcap));await cargarPatio();toast('Capacidad guardada')}
    else if(d.hact){await q(sb.from('hornos').update({activo:t.checked}).eq('id',d.hact));await cargarPatio();toast(H(d.hact).nombre+(t.checked?' en servicio':' fuera de servicio'));vMaestros()}
    else if(d.pcap){const v=Number(t.value);if(!(v>0)){toast('La capacidad debe ser mayor que cero');return}await q(sb.from('pilas').update({capacidad_t:v}).eq('id',d.pcap));await cargarMaestros();toast('Capacidad guardada')}
    else if(d.tv){await q(sb.from('minas').update({titulo_vence:t.value}).eq('id',d.tv));M(d.tv).tituloVence=t.value;toast('Fecha actualizada');vMaestros()}
    else if(d.tp){await q(sb.from('especificaciones').update({[d.k]:Number(t.value)}).eq('acopio_id',ACID()).eq('tipo_id',d.tp));await cargarMaestros();toast('Guardado')}
    else if(t.id==='uProv'){$('#uMina').innerHTML='<option value="">Todas sus minas</option>'+DB.minas.filter(m=>m.prov===t.value).map(m=>`<option value="${m.id}">${esc(m.nombre)}</option>`).join('')}
    else if(d.urol){const u=USUARIOS.find(x=>x.id===d.urol);await q(sb.from('perfiles').update({rol:t.value}).eq('id',u.id));u.rol=t.value;toast(u.nombre+': '+nombreRol(t.value))}
    else if(t.id==='inMeta'){const v=Math.max(1,Number(t.value)||1);await q(sb.from('configuracion').upsert({acopio_id:ACID(),clave:'meta_diaria_t',valor:v}));DB.meta=v;toast('Meta guardada')}
  }catch(err){}
});
document.addEventListener('input',e=>{if(!e.target.closest)return;if(e.target.closest('#fCargue'))totalCargue();else if(e.target.closest('#fL'))revisarLab()});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('section[data-amp]')){e.preventDefault();ampliar(e.target.dataset.amp);return}if(e.key==='Enter'&&e.target.id==='inPl'){e.preventDefault();$('#btnPl').click()}if(e.key==='Escape')cerrar()});
document.addEventListener('submit',async e=>{
  const f=e.target;e.preventDefault();if(ocupado)return;
  if(f.id==='fL')return guardarLab(e);
  const x=new FormData(f),btn=f.querySelector('button.pri,button.dark');if(btn)btn.disabled=true;ocupado=true;
  try{
    if(f.id==='fLogin'){const em=String(x.get('email')||'').trim(),pw=String(x.get('pass')||'');errLogin('');
      if(!em||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)){errLogin('Escribe tu correo completo, por ejemplo nombre@empresa.com');$('#lgE').focus();return}
      if(!pw){errLogin('Escribe tu contraseña');$('#lgP').focus();return}
      const bt=$('#lgBtn');bt.setAttribute('aria-busy','true');bt.textContent='Ingresando…';
      try{Object.keys(sessionStorage).filter(k=>k.startsWith('datos_')).forEach(k=>sessionStorage.removeItem(k))}catch(e){}
      const{error}=await sb.auth.signInWithPassword({email:em,password:pw});
      if(error){bt.removeAttribute('aria-busy');bt.textContent='Ingresar al sistema';errLogin(msgAuth(error));$('#lgP').select();return}
      bt.textContent='Acceso correcto, cargando…';ocupado=false;await iniciarSesion();return}
    if(f.id==='fNC'){const clave=String(x.get('clave')||'');const{error}=await sb.rpc('restablecer_clave',{p_usuario:f.dataset.u,p_clave:clave});
      if(error){toast(/restablecer_clave|function/i.test(error.message)&&/find|exist|schema cache/i.test(error.message)?'Falta correr en Supabase el SQL v2.14':'No se pudo: '+error.message);return}
      const u=USUARIOS.find(z=>z.id===f.dataset.u)||{};$('#mbox').innerHTML=`<h2>Contraseña asignada</h2><p>Entrégale a <b>${esc(u.nombre||'')}</b> esta contraseña en persona o por un mensaje aparte:</p><p style="font-size:24px;font-weight:800;letter-spacing:.04em;user-select:all">${esc(clave)}</p><button class="pri" data-close>Listo</button>`;return}
    if(f.id==='fOlv'){const em=String(x.get('email')||'').trim();const bt=f.querySelector('button');bt.setAttribute('aria-busy','true');
      const{error}=await sb.auth.resetPasswordForEmail(em,{redirectTo:location.origin+location.pathname});bt.removeAttribute('aria-busy');
      if(error&&sinRed(error.message)){toast('No hay conexión con el servidor. Inténtalo otra vez.');return}
      $('#mbox').innerHTML='<h2>Revisa tu correo</h2><p>Si <b>'+esc(em)+'</b> está registrado, te enviamos un enlace para crear una contraseña nueva. Ábrelo en este mismo equipo.</p><p class="demo">Si no llega en 10 minutos, pide al administrador de tu empresa una contraseña nueva.</p><button class="pri" data-close>Entendido</button>';return}
    if(f.id==='fPass'){if(x.get('p1')!==x.get('p2')){toast('Las contraseñas no coinciden');return}const{error}=await sb.auth.updateUser({password:String(x.get('p1'))});if(error){toast('Error: '+error.message);return}cerrar();toast('Contraseña actualizada');return}
    if(f.id==='fUP'){try{const nu=await crearUsuario({acopioId:ACID(),nombre:String(x.get('nombre')).trim(),email:String(x.get('email')).trim().toLowerCase(),clave:String(x.get('clave')),rol:'minero',proveedorId:String(x.get('proveedor')||'')||null,minaId:String(x.get('mina')||'')||null,telefono:celular(x.get('telefono'))});toast('Acceso de proveedor creado');ocupado=false;await vUsuarios();enviarAcceso(nu,true)}catch(err){toast(err.message)}return}
    if(f.id==='fU'){if(!x.get('rol')){toast('Elige el rol');return}const rol=String(x.get('rol')),emp=rol in ROLES_EMP;try{const nu=await crearUsuario({acopioId:emp?null:ACID(),empresaId:emp?AC.empresa_id:null,nombre:String(x.get('nombre')).trim(),email:String(x.get('email')).trim().toLowerCase(),clave:String(x.get('clave')),rol,proveedorId:String(x.get('proveedor')||'')||null,minaId:String(x.get('mina')||'')||null});toast('Usuario creado');ocupado=false;await vUsuarios();enviarAcceso(nu,true)}catch(err){toast(err.message)}return}
    if(f.id==='fA'){try{await crearAcopio(x)}catch(err){}ocupado=false;await vAcopios();return}
    if(f.id==='fReglas'){const v={};for(const[k,val]of x.entries())v[k]=Number(val);await q(sb.from('configuracion').upsert({acopio_id:ACID(),clave:'reglas_calidad',valor:v}));DB.reglas=v;toast('Reglas guardadas');return}
    if(f.id==='fSal'){if(await guardarSalida(x))render();return}
    if(f.id==='fCargue'){if(await guardarCargue(x))render();return}
    if(f.id==='fDesh'){if(await guardarDeshorne(x))render();return}
    if(f.id==='fHorno'){await q(sb.from('hornos').insert({acopio_id:ACID(),nombre:String(x.get('nombre')).trim(),capacidad_t:Number(x.get('cap'))}));await cargarPatio();toast('Horno agregado');vMaestros();return}
    if(f.id==='fPila'){await q(sb.from('pilas').insert({acopio_id:ACID(),nombre:String(x.get('nombre')).trim(),tipo_id:x.get('tipo'),capacidad_t:Number(x.get('cap'))}));await cargarMaestros();toast('Pila agregada');vMaestros()}
    if(f.id==='fP'){await q(sb.from('proveedores').insert({acopio_id:ACID(),nombre:x.get('nombre'),nit:x.get('nit'),rucom:x.get('rucom'),rucom_vence:x.get('vence')}));await cargarMaestros();toast('Proveedor agregado');vMaestros()}
    if(f.id==='fM'){const tipos=x.getAll('tipos');let def=String(x.get('def'));if(!tipos.includes(def))tipos.push(def);
      await q(sb.from('minas').insert({acopio_id:ACID(),proveedor_id:x.get('prov'),nombre:x.get('nombre'),titulo:x.get('titulo'),municipio:x.get('municipio'),titulo_vence:x.get('vence'),tipos,tipo_defecto:def}));await cargarMaestros();toast('Mina agregada');vMaestros()}
    if(f.id==='fV'){const placa=String(x.get('placa')).toUpperCase().replace(/[^A-Z0-9]/g,'');if(V(placa)){toast('Esa placa ya existe');return}const mi=M(x.get('mina'));
      await q(sb.from('vehiculos').insert({acopio_id:ACID(),placa,proveedor_id:mi.prov,mina_id:mi.id,tara_kg:Number(x.get('tara')),clase:String(x.get('clase'))}));await cargarMaestros();cerrar();toast('Vehículo '+placa+' registrado');
      ocupado=false;if(vistaActual()==='bascula')identificar(placa);else render()}
  }catch(err){}finally{ocupado=false;if(btn&&document.body.contains(btn))btn.disabled=false}
});
/* ============ Movimiento: cifras que suben, barras que crecen, entrada escalonada ============ */
const MOV=!matchMedia('(prefers-reduced-motion: reduce)').matches;let ULT='';
const FMT={t:fT,cop:fCOP,n:x=>Math.round(x).toLocaleString('es-CO'),t1:x=>(x/1000).toLocaleString('es-CO',{minimumFractionDigits:1,maximumFractionDigits:1}),pct:x=>Math.round(x)+' %'};
function contar(root){root.querySelectorAll('.cnt[data-to]').forEach(el=>{const to=+el.dataset.to,f=FMT[el.dataset.f]||FMT.n,fin=el.textContent;if(!to)return;const t0=performance.now(),dur=1000;
  const paso=now=>{if(!el.isConnected)return;const p=Math.min(1,(now-t0)/dur),k=1-Math.pow(1-p,3);el.textContent=p<1?f(to*k):fin;if(p<1)requestAnimationFrame(paso)};requestAnimationFrame(paso)})}
function entrada(el){if(!MOV)return;el.classList.remove('entra');void el.offsetWidth;let i=0;el.querySelectorAll('.anim').forEach(x=>x.style.setProperty('--i',Math.min(i++,10)));el.classList.add('entra');contar(el);clearTimeout(entrada.t);entrada.t=setTimeout(()=>el.classList.remove('entra'),2200)}
new MutationObserver(()=>{const v=$('#view'),k=vistaActual()+'|'+rango+'|'+pagoR+'|'+empR+'|'+(labSel||'')+'|'+(AC&&AC.id);if(k!==ULT&&v.querySelector('.anim')){ULT=k;entrada(v)}}).observe($('#view'),{childList:true});
sb.auth.onAuthStateChange((ev)=>{if(ev==='SIGNED_OUT'){YO=null;render()}if(ev==='PASSWORD_RECOVERY')setTimeout(vClaveNueva,600)});
iniciarSesion();
}
