/* Mock en memoria de supabase-js para probar la App sin la base real. */
(function(){
  const P=new URLSearchParams(location.search),ROL=P.get('rol')||'admin',TEMA=P.get('tema')||'clara';
  let seed=7;const r=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646};
  const pad=n=>String(n).padStart(2,'0'),ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const hoy=ymd(new Date()),add=(n)=>{const d=new Date();d.setDate(d.getDate()+n);return ymd(d)};
  const uid=()=>'id-'+Math.floor(r()*1e9).toString(36);
  const D={empresas:[{id:'E1',nit:'999999999',nombre:'Coquizadora Boyacá',activo:true,logo:null,tema:TEMA,modulo_hornos:P.get('hornos')!=='0'}],hornos:[],cargues_horno:[],salidas_pila:[],salidas_origen:[],
    acopios:[{id:'A1',empresa_id:'E1',nombre:'Acopio Samacá',codigo:'SAM01',municipio:'Samacá',activo:true},{id:'A2',empresa_id:'E1',nombre:'Acopio Tasco',codigo:'TAS01',municipio:'Tasco',activo:true}],
    tipos_carbon:[{id:'BV',nombre:'Bajo volátil',volatiles_min:14,volatiles_max:22},{id:'MV',nombre:'Medio volátil',volatiles_min:22,volatiles_max:31},{id:'AV',nombre:'Alto volátil',volatiles_min:31,volatiles_max:40},{id:'TE',nombre:'Térmico',volatiles_min:30,volatiles_max:45}],
    especificaciones:[],configuracion:[],proveedores:[],minas:[],vehiculos:[],pilas:[],viajes:[],analisis_lab:[],liquidaciones:[],pesajes_bascula:[],
    perfiles:[{id:'U1',nombre:'Carlos Mojica',email:'carlos@demo.co',rol:ROL,activo:true,acopio_id:['superadmin','admin_empresa','gerente_empresa'].includes(ROL)?null:'A1',empresa_id:['admin_empresa','gerente_empresa'].includes(ROL)?'E1':null},
      {id:'U2',nombre:'Operador Báscula',email:'bascula@demo.co',rol:'bascula',activo:true,acopio_id:'A1',empresa_id:null}]};
  const spec={BV:[520000,8,9,0.8,7],MV:[490000,8,10,0.9,6],AV:[450000,9,11,1.0,4],TE:[300000,10,14,1.2,0]};
  for(const a of ['A1','A2']){
    for(const t in spec){const[pr,h,c,az,f]=spec[t];D.especificaciones.push({acopio_id:a,tipo_id:t,precio_ton:pr,humedad_max:h,cenizas_max:c,azufre_max:az,fsi_min:f})}
    D.configuracion.push({acopio_id:a,clave:'meta_diaria_t',valor:1400},{acopio_id:a,clave:'reglas_calidad',valor:{castigo_humedad_por_punto:1,castigo_cenizas_por_punto:2,castigo_azufre_por_decima:2,castigo_fsi_por_punto:3,castigo_maximo:40,rechazo_cenizas_sobre_max:5,rechazo_azufre_sobre_max:.6}});
    [['Pila MV-1','MV',3000],['Pila AV-1','AV',2000],['Pila BV-1','BV',1500],['Pila TE','TE',1000]].forEach(([n,t,c])=>D.pilas.push({id:uid(),acopio_id:a,nombre:n,tipo_id:t,capacidad_t:c}));
  }
  const provs=[['Carbones del Alto Chicamocha','901234567-1',240],['Minera San Cayetano','900876111-4',18],['Coquizables La Esperanza','901555320-8',400],['Carbones Tópaga','800432900-2',150],['Mineros de Lenguazaque','900111222-5',300],['Minas El Tunal','901999004-0',-6]];
  provs.forEach(([n,nit,d],i)=>D.proveedores.push({id:'P'+i,acopio_id:'A1',nombre:n,nit,rucom:'RUCOM-'+(i+1),rucom_vence:add(d),telefono:''}));
  const minas=[[0,'Mina La Chapa','FHM-081','Socha',900,['MV','BV'],'MV'],[1,'Mina San Cayetano','ECJ-091','Samacá',25,['AV','TE'],'AV'],[2,'Mina La Esperanza','HJL-207','Guachetá',700,['MV','AV'],'MV'],[3,'Mina Las Brisas','DKO-114','Tópaga',500,['MV'],'MV'],[4,'Mina El Volcán','IGQ-330','Lenguazaque',800,['AV','MV'],'AV'],[5,'Mina El Tunal','BJF-045','Tasco',300,['BV','MV'],'BV']];
  minas.forEach(([p,n,ti,mu,d,tp,df],i)=>D.minas.push({id:'M'+i,acopio_id:'A1',proveedor_id:'P'+p,nombre:n,titulo:ti,municipio:mu,titulo_vence:add(d),tipos:tp,tipo_defecto:df}));
  [['TSK412',0,12400,'Doble troque'],['SXT220',0,15600,'Tractomula'],['BXK301',1,12300,'Doble troque'],['UAB560',2,12550,'Doble troque'],['GHP317',3,12450,'Doble troque'],['WDE781',4,15800,'Tractomula'],['WDE233',4,12700,'Doble troque'],['LNZ812',5,12350,'Doble troque']]
    .forEach(([pl,m,ta,cl])=>D.vehiculos.push({acopio_id:'A1',placa:pl,proveedor_id:D.minas[m].proveedor_id,mina_id:D.minas[m].id,tara_kg:ta,clase:cl}));
  // tasco=1: el acopio Tasco (A2) también tiene proveedores, minas y vehículos propios (la demo le llena sus 30 días al entrar como administrador)
  if(P.get('tasco')==='1'){provs.slice(0,4).forEach(([n,nit,d],i)=>D.proveedores.push({id:'Q'+i,acopio_id:'A2',nombre:n+' (Tasco)',nit,rucom:'RUCOM-T'+(i+1),rucom_vence:add(d),telefono:''}));
    minas.slice(0,4).forEach(([p,n,ti,mu,d,tp,df],i)=>D.minas.push({id:'N'+i,acopio_id:'A2',proveedor_id:'Q'+p,nombre:n+' T',titulo:ti+'T',municipio:mu,titulo_vence:add(d),tipos:tp,tipo_defecto:df}));
    [['TTA101',0,12400,'Doble troque'],['TTA102',1,15600,'Tractomula'],['TTA103',2,12300,'Doble troque'],['TTA104',3,12450,'Doble troque']].forEach(([pl,m,ta,cl])=>D.vehiculos.push({acopio_id:'A2',placa:pl,proveedor_id:'Q'+m,mina_id:'N'+m,tara_kg:ta,clase:cl}))}
  const S=(a,t)=>D.especificaciones.find(e=>e.acopio_id===a&&e.tipo_id===t);
  // Igual que evaluar_analisis() del servidor: límites de "especificaciones" y reglas de "configuracion" (reglas_calidad) vigentes al analizar.
  function evaluar(row,v){const tr=row.fsi<3?'TE':row.volatiles<22?'BV':row.volatiles<31?'MV':'AV',e=S(v.acopio_id,tr);
    const rg=(D.configuracion.find(c=>c.acopio_id===v.acopio_id&&c.clave==='reglas_calidad')||{}).valor||{},n=k=>Number(rg[k]);let c=0;
    if(row.humedad>e.humedad_max)c+=(row.humedad-e.humedad_max)*n('castigo_humedad_por_punto');if(row.cenizas>e.cenizas_max)c+=(row.cenizas-e.cenizas_max)*n('castigo_cenizas_por_punto');
    if(row.azufre>e.azufre_max)c+=(row.azufre-e.azufre_max)*10*n('castigo_azufre_por_decima');if(e.fsi_min>0&&row.fsi<e.fsi_min)c+=(e.fsi_min-row.fsi)*n('castigo_fsi_por_punto');c=Math.min(n('castigo_maximo'),c);
    const R=row.cenizas>e.cenizas_max+n('rechazo_cenizas_sobre_max')||row.azufre>e.azufre_max+n('rechazo_azufre_sobre_max');
    Object.assign(row,{tipo_real:tr,castigo_pct:R?100:Math.round(c*100)/100,semaforo:R?'R':c>0?'A':'V',precio_ton:Number(e.precio_ton),acopio_id:v.acopio_id})}
  // El servidor pone la fecha del viaje en hora de Colombia: (now() at time zone 'America/Bogota')::date
  const bogota=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota'}).format(d);
  let cons={};
  function nuevoViaje(o){if(o.peso_salida_kg==null&&!o.__sinRegla){const ad=D.viajes.find(v=>v.acopio_id===o.acopio_id&&String(v.placa).toUpperCase()===String(o.placa).toUpperCase()&&v.peso_salida_kg==null);if(ad)err('El vehículo '+o.placa+' ya está adentro (viaje '+ad.id+'): registra primero su pesaje de salida')}
const f=o.fecha||bogota(o.hora_entrada?new Date(o.hora_entrada):new Date()),ac=D.acopios.find(a=>a.id===o.acopio_id),k=ac.codigo+'-'+f.replace(/-/g,'');cons[k]=(cons[k]||0)+1;
    return Object.assign({id:k+'-'+String(cons[k]).padStart(3,'0'),fecha:f,hora_entrada:new Date().toISOString(),peso_salida_kg:null,pila_id:null,liquidacion_id:null,certificado_origen:null},o)}
  for(let i=1;i<=8;i++)D.hornos.push({id:'H'+i,acopio_id:'A1',nombre:'Batería '+i,capacidad_t:120,activo:true});
  // 30 días de viajes en A1
  const ahora=new Date();
  for(let d=29;d>=0;d--){const n=d===0?18:14+Math.floor(r()*12);for(let i=0;i<n;i++){
    const h=d===0?6+(Math.max(ahora.getHours(),8)-6)*(i/n):6+r()*11,dt=new Date();dt.setDate(dt.getDate()-d);dt.setHours(Math.floor(h),Math.floor((h%1)*60),0,0);
    const ve=D.vehiculos[Math.floor(r()*7)],mi=D.minas.find(m=>m.id===ve.mina_id),tp=mi.tipo_defecto,carga=ve.clase==='Tractomula'?30000+r()*4000:16000+r()*3200;
    const resta=n-i,hoyAbierto=d===0;const v=nuevoViaje({__sinRegla:1,acopio_id:'A1',placa:ve.placa,proveedor_id:ve.proveedor_id,mina_id:mi.id,tipo_declarado:tp,peso_entrada_kg:Math.round((ve.tara_kg+carga)/10)*10,hora_entrada:dt.toISOString(),fecha:ymd(dt),certificado_origen:'CO-'+Math.floor(1e5+r()*9e5)});
    if(!hoyAbierto||resta>3)v.peso_salida_kg=Math.round((ve.tara_kg+(r()*2-1)*80)/10)*10;
    D.viajes.push(v);
    if(!hoyAbierto||resta>5){const e=S('A1',tp),mid={BV:18,MV:26.5,AV:35,TE:36}[tp];const l={id:uid(),viaje_id:v.id,humedad:+(e.humedad_max-2.5+r()*3.2).toFixed(1),cenizas:+(e.cenizas_max-2.5+r()*3.6+(r()<.05?6:0)).toFixed(1),volatiles:+(mid+(r()*2-1)*3+(r()<.08?6:0)).toFixed(1),azufre:+(e.azufre_max-.3+r()*.4).toFixed(2),poder_calorifico:Math.round(7100+r()*700),fsi:Math.round(Math.max(0,e.fsi_min+r()*3-1))};evaluar(l,v);D.analisis_lab.push(l)}
    if(!hoyAbierto||resta>6)v.pila_id=(D.pilas.find(p=>p.acopio_id==='A1'&&p.tipo_id===tp)||{}).id;
  }}
  // liquidaciones: viajes de hace 10+ días por proveedor
  ['P0','P2','P3'].forEach((pv,i)=>{const vs=D.viajes.filter(v=>v.proveedor_id===pv&&v.fecha<=add(-10)&&v.peso_salida_kg!=null&&D.analisis_lab.some(a=>a.viaje_id===v.id));const id='L'+i;let kg=0,b=0,dd=0;
    vs.forEach(v=>{const a=D.analisis_lab.find(x=>x.viaje_id===v.id),n=v.peso_entrada_kg-v.peso_salida_kg;kg+=n;const x=n/1000*a.precio_ton;b+=x;dd+=x*Math.min(100,a.castigo_pct)/100;v.liquidacion_id=id});
    D.liquidaciones.push({id,acopio_id:'A1',proveedor_id:pv,numero:'LIQ-SAM01-'+String(i+1).padStart(4,'0'),desde:add(-29),hasta:add(-10),viajes:vs.length,toneladas:Math.round(kg)/1000,valor_bruto:Math.round(b*100)/100,descuento:Math.round(dd*100)/100,valor_neto:Math.round((b-dd)*100)/100,estado:i===0?'pagada':'cerrada',pagado_en:i===0?add(-3)+'T10:00:00':null,creado_en:add(-8)+'T09:30:00'})});

  const err=m=>{const e=new Error(m);e.mock=1;throw e};
  const netoV=v=>v.peso_salida_kg!=null?v.peso_entrada_kg-v.peso_salida_kg:null;
  const consumido=id=>D.salidas_origen.filter(o=>o.viaje_id===id).reduce((s,o)=>s+o.kg,0);
  const hornosAct=ac=>{const a=D.acopios.find(x=>x.id===ac);const e=a&&D.empresas.find(x=>x.id===a.empresa_id);return!!(e&&e.modulo_hornos)};
  const recalc=cid=>{const c=D.cargues_horno.find(x=>x.id===cid);if(c)c.carbon_kg=D.salidas_pila.filter(s=>s.cargue_id===cid).reduce((a,s)=>a+s.kg,0)};
  function nuevaSalida(o){const row={id:uid(),fecha:new Date().toISOString(),creado_en:new Date().toISOString(),cargue_id:null,cliente:null,remision:null,placa:null,...o};
    if(!D.pilas.some(p=>p.id===row.pila_id&&p.acopio_id===row.acopio_id))err('La pila no pertenece a este acopio');
    if(row.destino==='horno'){if(!row.cargue_id)err('destino_completo');if(!hornosAct(row.acopio_id))err('El módulo de hornos no está activo para esta empresa');const c=D.cargues_horno.find(x=>x.id===row.cargue_id);if(!c)err('El cargue no pertenece a este acopio');if(c.fin)err('Ese cargue ya fue deshornado');if(row.fecha<c.inicio)err('La salida no puede ser antes de la hora de cargue');const h=D.hornos.find(x=>x.id===c.horno_id),ya=D.salidas_pila.filter(x=>x.cargue_id===c.id).reduce((a2,x)=>a2+x.kg,0);if(h&&ya+row.kg>h.capacidad_t*1000)err(h.nombre+' tiene capacidad de '+h.capacidad_t+' t: quedaría en '+((ya+row.kg)/1000).toFixed(1)+' t')}
    else if(!row.cliente||!String(row.cliente).trim())err('violates check constraint "destino_completo"');
    const vs=D.viajes.filter(v=>v.pila_id===row.pila_id&&netoV(v)!=null&&v.hora_entrada<=row.fecha).map(v=>({id:v.id,h:v.hora_entrada,d:netoV(v)-consumido(v.id)})).filter(x=>x.d>0),tot=vs.reduce((a,x)=>a+x.d,0);
    if(tot<row.kg)err('La pila solo tiene '+(tot/1000).toFixed(1)+' t disponibles a esa hora');
    // Igual que repartir_salida() v2.9: primero en entrar, primero en salir (el viaje más viejo primero)
    let falta=row.kg;vs.sort((x,y)=>x.h<y.h?-1:x.h>y.h?1:x.id<y.id?-1:1).forEach(x=>{if(falta<=0)return;const k=Math.min(x.d,falta);D.salidas_origen.push({salida_id:row.id,viaje_id:x.id,kg:k});falta-=k});
    return row}
  function nuevoCargue(o){const h=D.hornos.find(x=>x.id===o.horno_id);if(!h||h.acopio_id!==o.acopio_id)err('El horno no pertenece a este acopio');if(!hornosAct(o.acopio_id))err('El módulo de hornos no está activo para esta empresa');
    const row={id:uid(),inicio:new Date().toISOString(),fin:null,coque_kg:null,humedad_mezcla:null,...o,carbon_kg:0};
    if(!row.fin&&D.cargues_horno.some(c=>c.horno_id===row.horno_id&&!c.fin))err('duplicate key value violates unique constraint "cargues_un_abierto_por_horno"');
    const d=new Date(row.inicio);row.numero=h.nombre.normalize('NFD').replace(/[^A-Za-z0-9]/g,'').toUpperCase()+'-'+ymd(d).replace(/-/g,'')+'-'+pad(d.getHours())+pad(d.getMinutes());return row}
  const comp=rows=>rows.map(v=>{const a=D.analisis_lab.find(x=>x.viaje_id===v.id)||{};return{viaje_id:v.id,fecha:v.fecha,proveedor_id:v.proveedor_id,mina_id:v.mina_id,tipo:a.tipo_real||v.tipo_declarado,cenizas:a.cenizas??null,volatiles:a.volatiles??null,azufre:a.azufre??null,fsi:a.fsi??null}});
  function join(table,rows,sel){if(table==='viajes'&&/analisis_lab/.test(sel))return rows.map(v=>({...v,analisis_lab:D.analisis_lab.filter(a=>a.viaje_id===v.id)}));
    if(table==='acopios'&&/empresas/.test(sel))return rows.map(a=>({...a,empresas:D.empresas.find(e=>e.id===a.empresa_id)}));return rows}
  class Q{constructor(t){this.t=t;this.f=[];this.op='select';this.sel='*';this.one=null;this.ord=null;this.lim=null}
    select(s){if(this.op==='select')this.sel=s||'*';else this.ret=s||'*';return this}
    eq(k,v){this.f.push(x=>x[k]==v);return this}gte(k,v){this.f.push(x=>x[k]>=v);return this}lt(k,v){this.f.push(x=>x[k]<v);return this}
    is(k,v){this.f.push(x=>x[k]===v||(v===null&&x[k]==null));return this}in(k,a){this.f.push(x=>a.includes(x[k]));return this}
    order(k,o){(this.ords=this.ords||[]).push([k,!(o&&o.ascending===false)]);return this}limit(n){this.lim=n;return this}range(a,z){this.rng=[a,z];return this}
    single(){this.one='s';return this}maybeSingle(){this.one='m';return this}
    insert(o){this.op='insert';this.data=o;return this}update(o){this.op='update';this.data=o;return this}upsert(o){this.op='upsert';this.data=o;return this}delete(){this.op='delete';return this}
    run(){try{return this.run2()}catch(e){if(e.mock)return{data:null,error:{message:e.message}};throw e}}
    run2(){if(P.get('sin26')&&(this.t==='pilas_saldo'||/modulo_hornos/.test(this.sel)||['hornos','cargues_horno','salidas_pila'].includes(this.t)))err('column or relation does not exist');const T=this.t==='pilas_saldo'?D.pilas.map(p=>({pila_id:p.id,acopio_id:p.acopio_id,entradas_kg:D.viajes.filter(v=>v.pila_id===p.id&&netoV(v)!=null).reduce((a,v)=>a+netoV(v),0),salidas_kg:D.salidas_pila.filter(s=>s.pila_id===p.id).reduce((a,s)=>a+s.kg,0)})):(D[this.t]||(D[this.t]=[]));let out;
      if(this.op==='select'){out=T.filter(x=>this.f.every(f=>f(x)));if(this.ords)out=out.slice().sort((x,y)=>{for(const[k,a]of this.ords){const c=(x[k]>y[k]?1:x[k]<y[k]?-1:0)*(a?1:-1);if(c)return c}return 0});if(this.lim)out=out.slice(0,this.lim);if(this.rng)out=out.slice(this.rng[0],this.rng[1]+1);out=join(this.t,out,this.sel)}
      else if(this.op==='insert'){const arr=(Array.isArray(this.data)?this.data:[this.data]).map(o=>{let row={...o};
          if(this.t==='viajes')row=nuevoViaje(row);else if(this.t==='analisis_lab'){row.id=uid();evaluar(row,D.viajes.find(v=>v.id===row.viaje_id))}
          else if(this.t==='acopios'){const pre=row.municipio.normalize('NFD').replace(/[^A-Za-z]/g,'').slice(0,3).toUpperCase();row.codigo=pre+String(D.acopios.filter(a=>a.codigo.startsWith(pre)).length+1).padStart(2,'0');row.activo=true;row.id=uid()}
          else if(this.t==='cargues_horno')row=nuevoCargue(row);
          else if(this.t==='salidas_pila'){row=nuevaSalida(row);T.push(row);if(row.cargue_id)recalc(row.cargue_id);return row}
          else if(this.t==='perfiles'&&row.activo==null)row.activo=true;   // igual que el default de la base
          if(!row.id&&this.t!=='vehiculos')row.id=uid();if(this.t!=='salidas_pila')T.push(row);return row});out=join(this.t,arr,this.ret||'*')}
      else if(this.op==='update'){out=T.filter(x=>this.f.every(f=>f(x)));out.forEach(x=>{if(this.t==='viajes'&&'pila_id' in this.data&&this.data.pila_id!==x.pila_id&&x.pila_id){if(x.liquidacion_id)err('El viaje '+x.id+' ya está liquidado: no se puede cambiar de pila');if(D.salidas_origen.some(o=>o.viaje_id===x.id))err('El viaje '+x.id+' ya tiene salidas: no se puede cambiar de pila')}if(this.t==='cargues_horno'&&this.data.fin){const u=D.salidas_pila.filter(s=>s.cargue_id===x.id).reduce((a,s)=>s.fecha>a?s.fecha:a,'');if(u&&new Date(this.data.fin)<=new Date(u))err('El deshorne debe ser después del último carbón agregado')}if(this.t==='cargues_horno'&&this.data.fin&&!x.fin){recalc(x.id);if(!x.carbon_kg)err('No se puede deshornar un cargue sin carbón')}Object.assign(x,this.data)})}
      else if(this.op==='delete'){out=T.filter(x=>this.f.every(f=>f(x)));
        if(this.t==='salidas_pila')out.forEach(s=>{const c=s.cargue_id&&D.cargues_horno.find(x=>x.id===s.cargue_id);if(c&&c.fin)err('No se puede anular: el cargue ya fue deshornado')});
        D[this.t]=T.filter(x=>!out.includes(x));
        if(this.t==='salidas_pila'){const ids=new Set(out.map(x=>x.id));D.salidas_origen=D.salidas_origen.filter(o=>!ids.has(o.salida_id));out.forEach(s=>s.cargue_id&&recalc(s.cargue_id))}
        if(this.t==='cargues_horno'){const ids=new Set(out.map(x=>x.id));const sal=D.salidas_pila.filter(s=>ids.has(s.cargue_id)).map(s=>s.id);D.salidas_pila=D.salidas_pila.filter(s=>!ids.has(s.cargue_id));D.salidas_origen=D.salidas_origen.filter(o=>!sal.includes(o.salida_id))}}
      else if(this.op==='upsert'&&Array.isArray(this.data)){out=this.data.map(o=>{const e=T.find(x=>x.id===o.id);if(e){if(this.t==='cargues_horno'&&o.fin&&!e.fin){recalc(e.id);if(!e.carbon_kg)err('No se puede deshornar un cargue sin carbón')}const{carbon_kg,...r}=o;Object.assign(e,r);return e}T.push({...o});return o})}
      else if(this.op==='upsert'){const o=this.data,e=T.find(x=>x.acopio_id===o.acopio_id&&x.clave===o.clave);if(e)Object.assign(e,o);else T.push({...o});out=[o]}
      if(this.op==='select')window.__filas+=out.length;
      if(P.get('rt')&&this.op!=='select'&&['viajes','analisis_lab','salidas_pila','cargues_horno'].includes(this.t)){const t=this.t,tp=this.op==='insert'?'INSERT':this.op==='delete'?'DELETE':'UPDATE',rows=(out||[]).slice();setTimeout(()=>rows.forEach(x=>window.__emit(t,tp,tp==='DELETE'?{}:x,x)),0)}
      if(this.one){out=out[0]??null;if(this.one==='s'&&!out)return{data:null,error:{message:'No rows'}}}
      return{data:out,error:null}}
    then(ok,ko){return Promise.resolve().then(()=>this.run()).then(ok,ko)}}
  const RT=[];window.__filas=0;
  if(ROL==='minero'){D.perfiles[0].proveedor_id=P.get('prov')||'P2';D.perfiles[0].mina_id=P.get('mina')||null}
  const sesion={user:{id:'U1',email:'carlos@demo.co'}};let logueado=P.get('login')!=='1';
  const rpc=(n,a)=>{let data=null;
    if(n==='cerrar_liquidacion'){const vs=D.viajes.filter(v=>v.acopio_id===a.ac&&v.proveedor_id===a.prov&&v.fecha>=a.p_desde&&v.fecha<=a.p_hasta&&v.peso_salida_kg!=null&&!v.liquidacion_id&&D.analisis_lab.some(x=>x.viaje_id===v.id&&(v.pila_id||x.semaforo==='R')));
      const id=uid();let kg=0,b=0,dd=0;vs.forEach(v=>{const l=D.analisis_lab.find(x=>x.viaje_id===v.id),n=v.peso_entrada_kg-v.peso_salida_kg;kg+=n;const x=n/1000*l.precio_ton;b+=x;dd+=x*Math.min(100,l.castigo_pct)/100;v.liquidacion_id=id});
      D.liquidaciones.unshift({id,acopio_id:a.ac,proveedor_id:a.prov,numero:'LIQ-SAM01-'+String(D.liquidaciones.length+1).padStart(4,'0'),desde:a.p_desde,hasta:a.p_hasta,viajes:vs.length,toneladas:Math.round(kg)/1000,valor_bruto:Math.round(b*100)/100,descuento:Math.round(dd*100)/100,valor_neto:Math.round((b-dd)*100)/100,estado:'cerrada',creado_en:new Date().toISOString()});data=id}
    if(n==='marcar_liquidacion_pagada'){const l=D.liquidaciones.find(x=>x.id===a.liq);l.estado='pagada';l.pagado_en=new Date().toISOString()}
    if(n==='actualizar_marca_empresa'){const e=D.empresas.find(x=>x.id===a.emp);e.logo=a.p_logo;e.tema=a.p_tema}
    if(n==='composicion_pila'){data=comp(D.viajes.filter(v=>v.pila_id===a.p&&netoV(v)!=null&&netoV(v)-consumido(v.id)>0)).map(r=>({...r,kg:netoV(D.viajes.find(v=>v.id===r.viaje_id))-consumido(r.viaje_id)}))}
    if(n==='trazabilidad'){const ss=D.salidas_pila.filter(s=>(a.p_cargue&&s.cargue_id===a.p_cargue)||(a.p_salida&&s.id===a.p_salida)).map(s=>s.id),m={};D.salidas_origen.filter(o=>ss.includes(o.salida_id)).forEach(o=>m[o.viaje_id]=(m[o.viaje_id]||0)+o.kg);
      data=comp(D.viajes.filter(v=>m[v.id])).map(r=>({...r,kg:m[r.viaje_id]}))}
    // v2.11 · funciones del minero (dueño o ingeniero): solo su proveedor y, si tiene, su mina
    if(n.startsWith('minero_')){const yo=D.perfiles[0],ok=yo.rol==='minero'&&yo.activo&&yo.proveedor_id;
      const ne=x=>{x=+x;return String(x===Math.trunc(x)?x:+x.toFixed(2)).replace('.',',')};
      const vsY=!ok?[]:D.viajes.filter(v=>v.acopio_id===yo.acopio_id&&v.proveedor_id===yo.proveedor_id&&(!yo.mina_id||v.mina_id===yo.mina_id));
      const val=(v,l)=>Math.round((v.peso_entrada_kg-v.peso_salida_kg)/1000*l.precio_ton*(1-Math.min(100,l.castigo_pct)/100)*100)/100;
      if(n==='minero_info')data=ok?[{proveedor:(D.proveedores.find(p=>p.id===yo.proveedor_id)||{}).nombre,mina:yo.mina_id?(D.minas.find(m=>m.id===yo.mina_id)||{}).nombre:null,acopio:(D.acopios.find(x=>x.id===yo.acopio_id)||{}).nombre}]:[];
      if(n==='minero_viajes')data=vsY.filter(v=>v.fecha>=a.p_desde).map(v=>{const l=D.analisis_lab.find(x=>x.viaje_id===v.id),q=v.liquidacion_id&&D.liquidaciones.find(x=>x.id===v.liquidacion_id);
        let motivo=null;if(l){const s=D.especificaciones.find(e=>e.acopio_id===v.acopio_id&&e.tipo_id===l.tipo_real)||{},m=[];
          if(l.cenizas>s.cenizas_max)m.push('cenizas '+ne(l.cenizas)+' % (máx. '+ne(s.cenizas_max)+')');if(l.azufre>s.azufre_max)m.push('azufre '+ne(l.azufre)+' % (máx. '+ne(s.azufre_max)+')');
          if(l.semaforo!=='R'&&l.humedad>s.humedad_max)m.push('humedad '+ne(l.humedad)+' % (máx. '+ne(s.humedad_max)+')');if(l.semaforo!=='R'&&s.fsi_min>0&&l.fsi<s.fsi_min)m.push('FSI '+ne(l.fsi)+' (mín. '+ne(s.fsi_min)+')');motivo=m.join('; ')||null}
        return{id:v.id,fecha:v.fecha,hora_entrada:v.hora_entrada,placa:v.placa,mina:(D.minas.find(m=>m.id===v.mina_id)||{}).nombre,tipo_declarado:v.tipo_declarado,neto_kg:v.peso_salida_kg!=null?v.peso_entrada_kg-v.peso_salida_kg:null,
          tipo_real:l?l.tipo_real:null,semaforo:l?l.semaforo:null,castigo_pct:l?l.castigo_pct:null,motivo,precio_ton:q?l.precio_ton:null,valor:q?val(v,l):null,liquidacion:q?q.numero:null,pagada:q?q.estado==='pagada':null}}).sort((x,y)=>String(y.hora_entrada).localeCompare(String(x.hora_entrada)));
      if(n==='minero_liquidaciones')data=D.liquidaciones.filter(q=>ok&&q.acopio_id===yo.acopio_id&&q.proveedor_id===yo.proveedor_id).map(q=>{const vv=vsY.filter(v=>v.liquidacion_id===q.id);if(!vv.length)return null;
        return{numero:q.numero,desde:q.desde,hasta:q.hasta,creado_en:q.creado_en,estado:q.estado,pagado_en:q.pagado_en,viajes:vv.length,toneladas:vv.reduce((x,v)=>x+v.peso_entrada_kg-v.peso_salida_kg,0)/1000,
          valor:Math.round(vv.reduce((x,v)=>x+val(v,D.analisis_lab.find(l=>l.viaje_id===v.id)),0)*100)/100,total_liquidacion:yo.mina_id?null:q.valor_neto}}).filter(Boolean)}
    // v2.12 · portal del proveedor: mismo NIT en los acopios de la empresa (y misma mina por título); báscula completa y valor estimado
    if(n.startsWith('proveedor_')){const yo=D.perfiles[0],ok=yo.rol==='minero'&&yo.activo&&yo.proveedor_id,pr0=D.proveedores.find(p=>p.id===yo.proveedor_id)||{},nit=String(pr0.nit||'').replace(/\D/g,''),
        ac0=D.acopios.find(a=>a.id===yo.acopio_id)||{},mi0=yo.mina_id?D.minas.find(m=>m.id===yo.mina_id):null,emp=D.empresas.find(e=>e.id===ac0.empresa_id)||{};
      const acsE=D.acopios.filter(a=>a.empresa_id===ac0.empresa_id&&a.activo).map(a=>a.id),prs=!ok?[]:D.proveedores.filter(p=>acsE.includes(p.acopio_id)&&(p.id===yo.proveedor_id||(nit&&String(p.nit||'').replace(/\D/g,'')===nit))).map(p=>p.id);
      const mis=mi0?D.minas.filter(m=>prs.includes(m.proveedor_id)&&(m.id===mi0.id||String(m.titulo||'').trim().toUpperCase()===String(mi0.titulo||'').trim().toUpperCase())).map(m=>m.id):null;
      const vsY=D.viajes.filter(v=>prs.includes(v.proveedor_id)&&(!mis||mis.includes(v.mina_id))),acN=id=>(D.acopios.find(a=>a.id===id)||{}).nombre;
      const ne=x=>{x=+x;return String(x===Math.trunc(x)?x:+x.toFixed(2)).replace('.',',')};
      if(n==='proveedor_info')data=ok?[{proveedor:pr0.nombre,nit:pr0.nit,mina:mi0?mi0.nombre:null,titulo:mi0?mi0.titulo:null,empresa:emp.nombre,empresa_nit:emp.nit,acopios:[...new Set(D.proveedores.filter(p=>prs.includes(p.id)).map(p=>acN(p.acopio_id)))].sort()}]:[];
      if(n==='proveedor_viajes')data=vsY.filter(v=>v.fecha>=a.p_desde).map(v=>{const l=D.analisis_lab.find(x=>x.viaje_id===v.id),q=v.liquidacion_id&&D.liquidaciones.find(x=>x.id===v.liquidacion_id),nk=v.peso_salida_kg!=null?v.peso_entrada_kg-v.peso_salida_kg:null;
        let motivo=null;if(l){const s=D.especificaciones.find(e=>e.acopio_id===v.acopio_id&&e.tipo_id===l.tipo_real)||{},m=[];
          if(l.cenizas>s.cenizas_max)m.push('cenizas '+ne(l.cenizas)+' % (máx. '+ne(s.cenizas_max)+')');if(l.azufre>s.azufre_max)m.push('azufre '+ne(l.azufre)+' % (máx. '+ne(s.azufre_max)+')');
          if(l.semaforo!=='R'&&l.humedad>s.humedad_max)m.push('humedad '+ne(l.humedad)+' % (máx. '+ne(s.humedad_max)+')');if(l.semaforo!=='R'&&s.fsi_min>0&&l.fsi<s.fsi_min)m.push('FSI '+ne(l.fsi)+' (mín. '+ne(s.fsi_min)+')');motivo=m.join('; ')||null}
        return{id:v.id,acopio:acN(v.acopio_id),fecha:v.fecha,hora_entrada:v.hora_entrada,hora_salida:v.hora_salida||null,placa:v.placa,mina:(D.minas.find(m=>m.id===v.mina_id)||{}).nombre,tipo_declarado:v.tipo_declarado,
          entrada_kg:v.peso_entrada_kg,salida_kg:v.peso_salida_kg??null,neto_kg:nk,tipo_real:l?l.tipo_real:null,semaforo:l?l.semaforo:null,castigo_pct:l?l.castigo_pct:null,motivo,precio_ton:l?l.precio_ton:null,
          valor:!l||nk==null?null:l.semaforo==='R'?0:Math.round(nk/1000*l.precio_ton*(1-Math.min(100,l.castigo_pct)/100)*100)/100,estimado:!v.liquidacion_id,liquidacion:q?q.numero:null,pagada:q?q.estado==='pagada':null}}).sort((x,y)=>String(y.hora_entrada).localeCompare(String(x.hora_entrada)));
      if(n==='proveedor_liquidaciones')data=D.liquidaciones.filter(q=>prs.includes(q.proveedor_id)).map(q=>{const vv=vsY.filter(v=>v.liquidacion_id===q.id);if(!vv.length)return null;
        return{numero:q.numero,acopio:acN(q.acopio_id),desde:q.desde,hasta:q.hasta,creado_en:q.creado_en,estado:q.estado,pagado_en:q.pagado_en,viajes:vv.length,toneladas:vv.reduce((x,v)=>x+v.peso_entrada_kg-v.peso_salida_kg,0)/1000,
          valor:Math.round(vv.reduce((x,v)=>{const l=D.analisis_lab.find(y=>y.viaje_id===v.id);return x+(l.semaforo==='R'?0:(v.peso_entrada_kg-v.peso_salida_kg)/1000*l.precio_ton*(1-Math.min(100,l.castigo_pct)/100))},0)*100)/100}}).filter(Boolean)}
    if(n==='borrar_datos_acopio'){['viajes','proveedores','minas','vehiculos'].forEach(t=>D[t]=D[t].filter(x=>x.acopio_id!==a.ac))}
    return Promise.resolve({data,error:null})};
  const cliente=()=>({from:t=>new Q(t),rpc,
    auth:{getSession:async()=>({data:{session:logueado?sesion:null}}),signInWithPassword:async(c)=>{if(c&&c.password==='mala')return{error:{message:'Invalid login credentials'}};logueado=true;return{error:null}},resetPasswordForEmail:async()=>({data:{},error:null}),signOut:async()=>{logueado=false;return{}},
      signUp:async({email})=>({data:{user:{id:uid(),identities:[1]}},error:null}),updateUser:async()=>({error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
    channel:()=>{const c={on:(t,cfg,cb)=>{RT.push({c,table:cfg.table,cb});return c},subscribe:cb=>{c.st=cb;if(cb)setTimeout(()=>cb('SUBSCRIBED'),0);return c}};return c},removeChannel:c=>{for(let i=RT.length-1;i>=0;i--)if(RT[i].c===c)RT.splice(i,1)}});
  // Tiempo real del simulador (solo con ?rt=1): avisa los cambios como Supabase (eventType, new, old); window.__emit simula a otro usuario
  window.__emit=(table,type,nw,old)=>RT.filter(h=>h.table===table).forEach(h=>h.cb({eventType:type,table,new:nw||{},old:old||{}}));
  window.__rtEstado=st=>RT.forEach(h=>h.c.st&&h.c.st(st));
  if(P.get('gap')){const g=+P.get('gap'),lim=add(-g);D.viajes=D.viajes.filter(v=>v.fecha<lim);const ids=new Set(D.viajes.map(v=>v.id));D.analisis_lab=D.analisis_lab.filter(a=>ids.has(a.viaje_id))}
  if(P.get('vacio')){D.vehiculos=D.vehiculos.filter(v=>v.acopio_id!=='A1');D.pilas=D.pilas.filter(x=>x.acopio_id!=='A1')}
  window.supabase={createClient:cliente};window.__D=D;
})();
