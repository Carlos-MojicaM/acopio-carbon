import {chromium} from 'playwright';
const b=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});const errs=[];
for(const w of [390,1280]){const p=await b.newPage({viewport:{width:w,height:w<500?844:800}});p.on('pageerror',e=>errs.push(e.message));
await p.route(/fonts\.g/,r=>r.abort());await p.goto('file:///home/claude/informe-roles/index.html');await p.waitForTimeout(800);
await p.screenshot({path:`/tmp/inf-${w}.png`});const sw=await p.evaluate(()=>document.documentElement.scrollWidth);console.log(w,'scrollWidth',sw);
if(w===390){await p.click('#bascula .ph');await p.waitForTimeout(500);console.log('dialog',await p.evaluate(()=>document.getElementById('lb').open));await p.screenshot({path:'/tmp/inf-lb.png'})}
await p.close()}await b.close();console.log('err',errs)
