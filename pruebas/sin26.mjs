import {chromium} from 'playwright';import fs from 'fs';
const mock=fs.readFileSync('/home/claude/tools/mock-supabase.js','utf8');const errs=[];
const b=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});const p=await b.newPage({viewport:{width:390,height:844}});
p.on('pageerror',e=>errs.push(e.message));
await p.route(/supabase-js/,r=>r.fulfill({body:mock,contentType:'text/javascript'}));await p.route(/qrcode/,r=>r.fulfill({body:'',contentType:'text/javascript'}));
await p.goto('file:///home/claude/acopio-carbon/index.html?rol=admin&sin26=1');await p.waitForTimeout(2500);
console.log('menu',await p.$$eval('#tabs a',x=>x.map(a=>a.textContent.trim()).join(',')),'h1',await p.textContent('h1'));
await p.evaluate(()=>location.hash='#patio');await p.waitForTimeout(900);console.log('patio',await p.textContent('h1'),'|',await p.$$eval('.kp .k',x=>x.map(k=>k.innerText.replace(/\n/g,' ')).join(' | ')),'| aviso:',await p.$$eval('.demo',x=>x.map(e=>e.textContent).filter(t=>/v2_6/.test(t)).length));
console.log('toast',await p.textContent('.toast').catch(()=>'none'));console.log('errs',errs);await b.close();
