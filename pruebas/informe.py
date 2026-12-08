import json,html
d=json.load(open('/home/claude/galeria/datos.json'));out=d['out']
ROL={'superadmin':('Superadministrador','Tú. Crea empresas y acopios y ve todo.'),
'admin_empresa':('Administrador de la empresa','Maneja todos los acopios de una empresa.'),
'gerente_empresa':('Gerente de la empresa','Supervisa todos los acopios de una empresa.'),
'admin':('Administrador del acopio','Opera el acopio completo.'),
'gerente':('Gerente del acopio','Supervisa el acopio: reporte y pagos.'),
'bascula':('Báscula','Pesa la entrada y la salida de cada camión.'),
'patio':('Patio','Descarga cada viaje en una pila, registra salidas y maneja los hornos.'),
'laboratorio':('Laboratorio','Analiza y clasifica el carbón.'),
'contabilidad':('Contabilidad','Liquida y paga a los proveedores.')}
ESP={'superadmin':'Gerente,Datos,Empresa,Acopios,Pagos,Báscula,Laboratorio,Patio,Hornos,Usuarios','admin_empresa':'Empresa,Datos,Gerente,Pagos,Báscula,Laboratorio,Patio,Hornos,Usuarios','gerente_empresa':'Empresa,Datos,Gerente,Hornos,Pagos,Usuarios','admin':'Gerente,Datos,Báscula,Laboratorio,Patio,Hornos,Pagos,Usuarios','gerente':'Gerente,Datos,Pagos,Hornos','bascula':'Báscula,Datos','patio':'Patio,Hornos,Datos','laboratorio':'Laboratorio,Datos','contabilidad':'Pagos,Datos,Gerente'}
e=html.escape
nmenu=sum(','.join(o['menu'])==ESP[r] for r,o in out.items())
nprob=sum(1 for o in out.values() if o.get('prohibida'))
nshots=sum(len(o['shots']) for o in out.values())
nerr=len(d['errs'])
nav=''.join(f'<a href="#{r}">{e(ROL[r][0])}</a>' for r in out)
secs=''
for r,o in out.items():
  ok=','.join(o['menu'])==ESP[r]
  pr=f'Al escribir <code>{e(o["prohibida"])}</code> en la dirección, la App lo devuelve a «{e(o.get("cae") or "")}».' if o.get('prohibida') else 'Tiene todas las pantallas; no hay ruta prohibida que probar.'
  cards=''.join(f'<figure class="sc"><button class="ph" data-full="img/{e(s["f"])}" aria-label="Ver {e(s["n"])} completa"><img loading="lazy" src="img/{e(s["v"])}" alt="Pantalla {e(s["n"])} del rol {e(ROL[r][0])}" width="390" height="844"></button><figcaption><b>{e(s["n"])}</b><span>Toca para ver completa</span></figcaption></figure>' for s in o['shots'])
  secs+=f'''<section class="rol band" id="{r}"><header><h2>{e(ROL[r][0])}</h2><p class="mut">{e(ROL[r][1])}</p>
<ul class="chk"><li class="{'ok' if ok else 'bad'}">{'Menú correcto' if ok else 'Menú distinto al esperado'}: {e(', '.join(o['menu']))}</li><li class="ok">{pr}</li></ul></header>
<div class="row" tabindex="0" aria-label="Pantallas de {e(ROL[r][0])}">{cards}</div></section>'''
acc=[('acc-origen-pila','Origen de una pila'),('acc-salida','Registrar salida'),('acc-cargue','Cargar un horno'),('acc-deshorne','Deshornar'),('acc-origen-cargue','Origen de un cargue')]
accion=''.join(f'<figure class="sc"><button class="ph" data-full="img/{k}.jpg" aria-label="Ver {e(n)} completa"><img loading="lazy" src="img/{k}.jpg" alt="{e(n)}" width="390" height="844"></button><figcaption><b>{e(n)}</b><span>Rol administrador</span></figcaption></figure>' for k,n in acc)
secs=f'''<section class="rol band" id="acciones"><header><h2>Salidas y hornos en acción</h2><p class="mut">Lo nuevo de hoy: salidas de pila con trazabilidad y el módulo de hornos.</p></header><div class="row" tabindex="0" aria-label="Pantallas de acciones">{accion}</div></section>'''+secs
nav='<a href="#acciones">Lo nuevo</a>'+nav
tpl=open('/home/claude/tools/informe.tpl').read()
tpl=tpl.replace('@@NAV@@',nav).replace('@@SECS@@',secs).replace('@@M@@',f'{nmenu} de {len(out)}').replace('@@P@@',f'{nprob} de {nprob}').replace('@@S@@',str(nshots)).replace('@@E@@',str(nerr))
open('/home/claude/informe-roles/index.html','w').write(tpl)
print(nmenu,nprob,nshots,nerr)
