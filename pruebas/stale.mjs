import {chromium} from 'playwright';import fs from 'fs';
let mock=fs.readFileSync('/home/claude/tools/mock-supabase.js','utf8');
// stale empty open cargue 9 days ago on H4
mock=mock.replace("  // 30 días de viajes en A1","  D.cargues_horno.push({id:'CX',acopio_id:'A1',horno_id:'H4',numero:'BATERIA4-STALE',inicio:new Date(Date.now()-9*864e5).toISOString(),fin:null,carbon_kg:0,coque_kg:null});\n  // 30 días de viajes en A1");
const b=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()!=='log')errs.push(m.text())});
await p.route(/supabase-js/,r=>r.fulfill({body:mock,contentType:'text/javascript'}));await p.route(/qrcode/,r=>r.fulfill({body:'',contentType:'text/javascript'}));
await p.goto('file:///home/claude/acopio-carbon/index.html?rol=admin#hornos');await p.waitForTimeout(3500);
console.log(await p.evaluate(()=>{const D=window.__D;return{stale:D.cargues_horno.some(c=>c.id==='CX'),abiertos:D.cargues_horno.filter(c=>!c.fin).map(c=>c.numero+' '+c.carbon_kg),vacios:D.cargues_horno.filter(c=>!c.carbon_kg).length,dias:new Set(D.salidas_pila.map(s=>s.fecha.slice(0,10))).size,total:D.cargues_horno.length}}));
console.log('sub',await p.textContent('.cab .mut'),'errs',errs);await b.close();
