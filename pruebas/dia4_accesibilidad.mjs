// Día 4 · D) Accesibilidad y diseño: 10 pantallas × 3 plantillas × 390/1280 px con el simulador.
// axe-core (WCAG 2.1 AA), objetivos de toque < 44 px (celular), foco visible con Tab, textos cortados, desborde horizontal
// y contraste de los colores por tipo de carbón (BV, MV, AV, TE) contra el fondo de las tarjetas.
// Uso: cd /home/claude/tools && npm install axe-core && node dia4_accesibilidad.mjs   (capturas en /home/claude/shots/dia4/acc)
import {chromium} from 'playwright';import fs from 'fs';
const EXE=process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',SRC=process.env.APPDIR||'/home/claude/acopio-carbon',OUT='/home/claude/shots/dia4/acc/';fs.mkdirSync(OUT,{recursive:true});
const mock=fs.readFileSync('/home/claude/tools/mock-supabase.js','utf8'),qr=fs.readFileSync('/home/claude/tools/node_modules/qrcode-generator/dist/qrcode.js','utf8'),axe=fs.readFileSync('/home/claude/tools/node_modules/axe-core/axe.min.js','utf8');
const VISTAS=['inicio','empresa','bascula','laboratorio','patio','hornos','pagos','maestros','usuarios','acopios'],TEMAS=(process.env.TEMAS||'clara,gris,oscura').split(','),ANCHOS=[390,1280];
const b=await chromium.launch({executablePath:EXE});const tot={},ej={},tipos={};
const suma=(k,n,e)=>{tot[k]=(tot[k]||0)+n;if(e&&n){ej[k]=ej[k]||new Set();e.forEach(x=>ej[k].size<(process.env.EJ||14)&&ej[k].add(x))}};
for(const tema of TEMAS)for(const w of ANCHOS){
  const p=await b.newPage({viewport:{width:w,height:w<500?844:860},reducedMotion:'reduce'});
  await p.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());await p.route(/supabase-js/,r=>r.fulfill({body:mock,contentType:'text/javascript'}));await p.route(/qrcode/,r=>r.fulfill({body:qr,contentType:'text/javascript'}));
  await p.goto('file://'+SRC+'/index.html?rol=superadmin&tema='+tema);await p.waitForTimeout(3500);
  for(const v of VISTAS){await p.evaluate(h=>location.hash=h,'#'+v);await p.waitForTimeout(1300);
    if(v==='maestros')await p.evaluate(()=>document.querySelectorAll('#view details').forEach(d=>d.open=true));
    await p.screenshot({path:`${OUT}${v}_${tema}_${w}.png`,fullPage:true});
    await p.addScriptTag({content:axe});
    const a=await p.evaluate(async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});return r.violations.map(x=>({id:x.id,n:x.nodes.length,ej:x.nodes.slice(0,3).map(n=>n.target.join(' ')+(n.any[0]&&n.any[0].data&&n.any[0].data.contrastRatio?' ('+n.any[0].data.contrastRatio+':1 '+n.any[0].data.fgColor+' sobre '+n.any[0].data.bgColor+')':''))}))});
    a.forEach(x=>suma('axe:'+x.id,x.n,x.ej.map(e=>v+'/'+tema+'/'+w+': '+e)));
    const m=await p.evaluate(w=>{const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'};
      const nom=e=>(e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(e.className&&typeof e.className==='string'?'.'+e.className.trim().split(/\s+/)[0]:'')+' "'+(e.getAttribute('aria-label')||e.textContent||e.value||'').trim().slice(0,24)+'"');
      const ints=[...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex]:not([tabindex="-1"])')].filter(vis);
      const peq=w<500?ints.filter(e=>{const r=e.getBoundingClientRect();if(e.type==='radio'||e.type==='checkbox'){const l=e.closest('label');if(l){const q=l.getBoundingClientRect();return q.height<44}}return r.height<44||r.width<44}).map(e=>{const r=e.getBoundingClientRect();return nom(e)+' '+Math.round(r.width)+'×'+Math.round(r.height)}):[];
      const cort=[...document.querySelectorAll('#view *, header *, #tabs *')].filter(e=>vis(e)&&e.children.length===0&&e.textContent.trim()&&(e.scrollWidth>e.clientWidth+1)&&['hidden','clip'].includes(getComputedStyle(e).overflowX)).map(e=>nom(e));
      const des=document.documentElement.scrollWidth-innerWidth;
      const anchos=[...document.querySelectorAll('#view *')].filter(e=>{const r=e.getBoundingClientRect();return vis(e)&&r.right>innerWidth+1&&!e.closest('.scroll,[style*="overflow"]')}).slice(0,5).map(nom);
      return{n:ints.length,peq,cort,des,anchos}},w);
    suma('interactivos',m.n);suma('toque<44 (390 px)',m.peq.length,m.peq.map(e=>v+'/'+tema+': '+e));suma('texto cortado',m.cort.length,m.cort.map(e=>v+'/'+tema+'/'+w+': '+e));
    suma('desborde horizontal (px)',Math.max(0,m.des),m.des>0?[v+'/'+tema+'/'+w+': '+m.des+' px '+m.anchos.join(', ')]:null);
    // Foco visible: recorre con Tab los primeros 25 elementos y mira si cambia el contorno o la sombra
    const f=await p.evaluate(async()=>{const r=[];document.activeElement&&document.activeElement.blur();return r});
    let sinFoco=[];for(let i=0;i<25;i++){await p.keyboard.press('Tab');const s=await p.evaluate(()=>{const e=document.activeElement;if(!e||e===document.body)return null;const c=getComputedStyle(e);const vis=(c.outlineStyle!=='none'&&parseFloat(c.outlineWidth)>0)||(c.boxShadow&&c.boxShadow!=='none');return vis?'':(e.tagName.toLowerCase()+(e.className?'.'+String(e.className).split(' ')[0]:'')+' "'+(e.getAttribute('aria-label')||e.textContent||'').trim().slice(0,20)+'"')});if(s)sinFoco.push(s)}
    suma('Tab sin foco visible',sinFoco.length,[...new Set(sinFoco)].map(e=>v+'/'+tema+'/'+w+': '+e));
    await p.evaluate(()=>{document.activeElement&&document.activeElement.blur();window.scrollTo(0,0)});
  }
  // Colores por tipo de carbón contra el fondo de tarjeta y de página (no-texto: 3:1)
  tipos[tema]=await p.evaluate(()=>{const cs=getComputedStyle(document.documentElement),g=k=>cs.getPropertyValue(k).trim();
    const rgb=c=>{const d=document.createElement('i');d.style.color=c;document.body.appendChild(d);const m=getComputedStyle(d).color.match(/[\d.]+/g).map(Number);d.remove();return m};
    const L=c=>{const [r,gg,bb]=rgb(c).map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*r+.7152*gg+.0722*bb};const cr=(a,b)=>{const x=L(a),y=L(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
    const card=getComputedStyle(document.querySelector('.card')||document.body).backgroundColor,pag=getComputedStyle(document.body).backgroundColor;
    const o={card,pag};for(const t of ['tbv','tmv','tav','tte']){const c=g('--'+t);o[t]={c,card:+cr(c,card).toFixed(2),pag:+cr(c,pag).toFixed(2)}}
    const prs=[['tbv','tmv'],['tmv','tte'],['tbv','tav'],['tmv','tav']].map(([a,b])=>a+'/'+b+' '+cr(g('--'+a),g('--'+b)).toFixed(2));o.entre=prs;
    // ¿se usan los mismos colores en todas partes? (swatches .sw y leyendas)
    o.usos=[...new Set([...document.querySelectorAll('.sw.tbv,.sw.tmv,.sw.tav,.sw.tte')].map(e=>e.className+'='+getComputedStyle(e).backgroundColor))].slice(0,8);return o});
  await p.close()}
console.log('=== Totales (10 pantallas × '+TEMAS.length+' plantillas × 2 anchos)');for(const k in tot)console.log(k.padEnd(34),tot[k]);
console.log('\n=== Ejemplos');for(const k in ej){console.log('--',k);[...ej[k]].forEach(x=>console.log('   ',x))}
console.log('\n=== Colores por tipo (contraste contra tarjeta / página; mínimo 3:1 para gráficos)');for(const t in tipos)console.log(t,JSON.stringify(tipos[t]));
await b.close();
