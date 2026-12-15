// Smoke em produção. Nenhum formulário é enviado; toda escrita HTTP é bloqueada.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright';
const base='https://ricmurtapsicologia.github.io/Inicio-de-Jornada-Terapeutica/';
const html=fs.readFileSync('monitoramento.html','utf8');
const marker=html.match(/screening-uniformity-v1\.js\?v=([^"' ]+)/)?.[1];
const release=fs.readFileSync('index.html','utf8').match(/name="journey-release" content="([^"]+)"/)?.[1];
assert.ok(marker&&release);
let published=false;
for(let i=0;i<20;i++){
  try{
    const r=await fetch(base+'monitoramento.html?engineering_qa='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(10000)});
    const home=await fetch(base+'?engineering_qa='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(10000)});
    if(r.ok&&home.ok&&(await r.text()).includes(marker)&&(await home.text()).includes('name="journey-release" content="'+release+'"')){published=true;break}
  }catch{}
  await new Promise(resolve=>setTimeout(resolve,6000));
}
assert.equal(published,true,'commit ainda não disponível em GitHub Pages');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
  const c=await browser.newContext({viewport:{width:390,height:844},locale:'pt-BR'}),errors=[];
  await c.route('**/*',r=>{const q=r.request(),u=q.url();if(!['GET','HEAD'].includes(q.method()))return r.abort();if(u.includes('ric-analytics.js'))return r.fulfill({contentType:'application/javascript',body:''});return r.continue()});
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
  const get=async route=>{const r=await p.goto(base+route,{waitUntil:'domcontentloaded',timeout:30000});assert.equal(r?.status(),200)};
  await get('');
  assert.equal(await p.locator('meta[name="journey-release"]').getAttribute('content'),release);
  assert.equal(await p.locator('.bio-copy p').nth(2).evaluate(el=>getComputedStyle(el).textAlign),'start');
  await p.setViewportSize({width:1280,height:900});
  assert.equal(await p.locator('.bio-copy p').nth(2).evaluate(el=>getComputedStyle(el).textAlign),'justify');
  await p.setViewportSize({width:390,height:844});
  assert.equal(await p.locator('#patientForms a').count(),2);
  assert.equal(await p.locator('#privacidade').count(),0);
  assert.equal(await p.locator('#forms a[href="./privacidade.html"]').count(),1);
  const notice=await c.request.get(base+'privacidade.html');
  assert.equal(notice.status(),200);
  assert.match(await notice.text(),/Informações antes de enviar dados/);
  assert.equal(await p.locator('.service').count(),6);
  const resilienceImage=p.locator('.service').filter({hasText:'Regulação Emocional e Resiliência'}).locator('img');
  assert.equal(await resilienceImage.getAttribute('src'),'https://upload.wikimedia.org/wikipedia/commons/8/8d/Male-tourist-looking-at-mountains.jpg');
  await resilienceImage.scrollIntoViewIfNeeded();
  await p.waitForFunction(()=>{const im=[...document.querySelectorAll('.service img')].find(x=>x.src.includes('Male-tourist-looking-at-mountains.jpg'));return im?.complete&&im.naturalWidth>0},{},{timeout:30000});
  assert.equal(await p.locator('meta[property="og:image"]').getAttribute('content'),'https://i.pinimg.com/originals/8b/f8/ff/8bf8ff364dc447b4e60a9e8d92acbba3.jpg');
  assert.equal(await p.locator('.closing .wrap').evaluate(el=>getComputedStyle(el).textAlign),'center');
  assert.equal(await p.locator('#splash,#obsForm,#screeningCanonicalGrid').count(),0);
  assert.match(await p.locator('#primary-cta').getAttribute('href'),/^https:\/\/api\.whatsapp\.com\/send\?phone=5535984640729/);
  await get('painel-rastreios/');await p.waitForSelector('.card');assert.equal(await p.locator('.card').count(),15);
  await get('anamnese.html');assert.equal(await p.locator('#officialFormFallback').isVisible(),true);
  await get('monitoramento.html?instrument=controle');assert.equal(await p.locator('#clinical-form').getAttribute('target'),'_self');
  for(const [id,count] of Object.entries({humor:21,ansiedade:14,autoestima:10})){
    await get('monitoramento.html?instrument='+id);
    await p.waitForFunction(()=>window.RM_SCREENING_TRANSPORT_READY===true&&!!document.querySelector('.rm-identity [data-rm=name]'),{},{timeout:30000});
    assert.equal(await p.locator('#clinical-form fieldset.field-card').count(),count);
    assert.equal(await p.locator('#clinical-form input[type=email],#clinical-form input[type=tel]').count(),0);
    assert.equal(await p.locator('.rm-completion:not([hidden])').count(),0);
  }
  await get('monitoramento.html?instrument=__proto__');assert.match(await p.locator('#instrument-root').innerText(),/Questionário não encontrado/);
  assert.deepEqual(errors,[]);
  console.log('PRODUCTION_SMOKE_PASS '+JSON.stringify({marker,release,routes:8,externalWrites:0}));
}finally{await browser.close()}
