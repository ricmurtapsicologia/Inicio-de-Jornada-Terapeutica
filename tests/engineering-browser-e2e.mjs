// Testes locais: todas as chamadas externas são interceptadas. Nenhum dado clínico real.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright';
const root=process.cwd(), base='http://127.0.0.1:8766/Inicio-de-Jornada-Terapeutica/';
const remote='https://ricmurtapsicologia.github.io/Inicio-de-Jornada-Terapeutica/';
const transport=JSON.parse(fs.readFileSync('assets/screening-transport-v3.json','utf8'));
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const reports=[];
try {
  const context=await browser.newContext({viewport:{width:390,height:844},locale:'pt-BR'});
  const posts=[], unexpected=[], errors=[];
  await context.route('**/*',async route=>{
    const req=route.request(), url=req.url();
    if(req.method()!=='GET'&&req.method()!=='HEAD'){
      if(req.method()==='POST'&&url===transport.bridgeUrl){
        const payload=JSON.parse(new URLSearchParams(req.postData()).get('payload'));
        posts.push({id:payload.instrumentId,count:payload.responses.length,submissionId:payload.submissionId});
        const receipt=JSON.stringify({type:'RM_SCREENING_SUBMIT_RESULT',instrumentId:payload.instrumentId,submissionId:payload.submissionId,ok:true,processing:'complete'});
        await route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><script>setTimeout(()=>parent.postMessage('+receipt+',"*"),200)</script>'});return;
      }
      unexpected.push(req.method());await route.abort();return;
    }
    if(url.startsWith(base))return route.continue();
    if(url.startsWith(remote)){
      const rel=decodeURIComponent(new URL(url).pathname.slice(new URL(remote).pathname.length));
      const p=path.resolve(root,rel);
      if(p.startsWith(root+path.sep)&&fs.existsSync(p)&&fs.statSync(p).isFile()){
        const types={'.js':'application/javascript','.json':'application/json','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.html':'text/html'};
        return route.fulfill({path:p,contentType:types[path.extname(p)]||'application/octet-stream',headers:{'access-control-allow-origin':'*'}});
      }
    }
    // Ignore telemetria, CDNs, fontes e outros serviços externos durante os testes.
    return route.fulfill({status:200,body:'',contentType:req.resourceType()==='script'?'application/javascript':'text/plain'});
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base,{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('#patientForms a').count(),2);
  assert.equal(await page.locator('#privacidade').count(),0);
  assert.equal(await page.locator('#forms a[href="./privacidade.html"]').count(),1);
  assert.equal(await page.locator('#patientForms a').nth(0).getAttribute('href'),'./anamnese.html');
  assert.equal(await page.locator('#patientForms a').nth(1).getAttribute('href'),'./monitoramento.html?instrument=controle');
  assert.equal(await page.locator('.service').count(),6);
  assert.equal(await page.locator('h1').count(),1);
  assert.equal(await page.locator('#splash,#obsForm,#screeningCanonicalGrid').count(),0);
  assert.match(await page.locator('#primary-cta').getAttribute('href'),/^https:\/\/api\.whatsapp\.com\/send\?phone=5535984640729/);
  assert.equal(await page.locator('body').evaluate(el=>el.scrollWidth<=innerWidth),true);
  await page.locator('.service summary').first().click();
  assert.equal(await page.locator('.service details').first().getAttribute('open'),'');
  reports.push('home: dois formulários, seis serviços, CTA, sem splash e sem overflow');
  assert.equal(await page.locator('.bio-copy p').nth(2).evaluate(el=>getComputedStyle(el).textAlign),'start');
  assert.equal(await page.locator('.service details p').first().evaluate(el=>getComputedStyle(el).textAlign),'start');
  for(const width of [320,768,1024,1280]){
    await page.setViewportSize({width,height:900});
    assert.equal(await page.locator('body').evaluate(el=>el.scrollWidth<=innerWidth),true,'overflow at '+width);
  }
  assert.equal(await page.locator('.bio-copy p').nth(2).evaluate(el=>getComputedStyle(el).textAlign),'justify');
  assert.equal(await page.locator('.approach p').first().evaluate(el=>getComputedStyle(el).textAlign),'justify');
  assert.equal(await page.locator('.service details p').first().evaluate(el=>getComputedStyle(el).textAlign),'justify');
  assert.equal(await page.locator('.service').nth(3).evaluate(el=>getComputedStyle(el).gridColumnStart),'span 2');
  await page.locator('.service summary').first().click();
  const rects=await page.locator('.service').evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {top:r.top,width:r.width,bottom:r.bottom}}));
  assert.ok(Math.abs(rects[0].top-rects[2].top)<1&&Math.abs(rects[3].top-rects[4].top)<1&&rects[3].top>rects[0].top);
  assert.ok(rects.every(r=>Math.abs(r.width-rects[0].width)<1));
  assert.ok(Math.abs(rects[3].top-rects[5].top)<1);
  assert.equal(await page.locator('.closing .wrap').evaluate(el=>getComputedStyle(el).textAlign),'center');
  assert.equal(await page.locator('.footer-links').evaluate(el=>getComputedStyle(el).justifyContent),'center');
  assert.equal(await page.locator('meta[property="og:image"]').getAttribute('content'),'https://i.pinimg.com/originals/8b/f8/ff/8bf8ff364dc447b4e60a9e8d92acbba3.jpg');
  assert.equal(await page.locator('.service img').count(),6);
  assert.equal(await page.locator('.service').filter({hasText:'Regulação Emocional e Resiliência'}).locator('img').getAttribute('src'),'https://upload.wikimedia.org/wikipedia/commons/8/8d/Male-tourist-looking-at-mountains.jpg');
  await page.setViewportSize({width:390,height:844});
  reports.push('editorial v4.1: justificação desktop, alinhamento mobile, simetria 3+3 e 4 larguras sem overflow');
  await page.goto(base+'painel-rastreios/',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.card');
  assert.equal(await page.locator('.card').count(),15);
  await page.locator('#search').fill('autoestima');
  assert.equal(await page.locator('.card').count(),1);
  reports.push('painel: pesquisa e catálogo');
  await page.goto(base+'anamnese.html',{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('#officialFormFallback').isVisible(),true);
  reports.push('anamnese: contingência oficial');
  await page.goto(base+'monitoramento.html?instrument=controle',{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('#clinical-form').getAttribute('target'),'_self');
  reports.push('cadastro: confirmação oficial preservada');
  await page.goto(base+'monitoramento.html?instrument=__proto__',{waitUntil:'domcontentloaded'});
  assert.match(await page.locator('#instrument-root').innerText(),/Questionário não encontrado/);
  reports.push('rota inválida: recusada');
  for(const [id,count] of Object.entries({humor:21,ansiedade:14,autoestima:10})){
    await page.goto(base+'monitoramento.html?instrument='+id,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.RM_SCREENING_TRANSPORT_READY===true&&!!document.querySelector('.rm-identity [data-rm=name]'),{},{timeout:20000});
    await page.locator('.rm-identity [data-rm=name]').fill('TESTE SINTETICO');
    await page.waitForFunction(()=>window.RMScreeningUI?.canSubmit?.()===true);
    const fields=page.locator('#clinical-form fieldset.field-card');
    assert.equal(await fields.count(),count);
    for(let i=0;i<count;i++)await fields.nth(i).locator('input[type=radio]').first().evaluate(el=>{el.checked=true;el.dispatchEvent(new Event('change',{bubbles:true}));});
    assert.equal(await page.locator('#clinical-form input[type=email],#clinical-form input[type=tel]').count(),0,id+': metadados legados não devem bloquear coleta');
    const invalid=await page.locator('#clinical-form').evaluate(el=>Array.from(el.querySelectorAll(':invalid')).filter(x=>x.matches('input,select,textarea')).map(x=>({type:x.type,name:x.name,hidden:x.hidden})));assert.deepEqual(invalid,[],id+': controles inválidos');
    assert.equal(await page.locator('#clinical-form').evaluate(el=>el.checkValidity()),true);
    const before=posts.length;
    await page.locator('#clinical-form').evaluate(el=>{el.requestSubmit();el.requestSubmit();});
    await page.waitForSelector('.rm-completion:not([hidden])',{timeout:15000});
    assert.equal(posts.length,before+1);
    assert.equal(posts.at(-1).id,id);assert.equal(posts.at(-1).count,count);
    assert.equal(await page.locator('#clinical-form').isVisible(),false);
    console.log('BROWSER_SCENARIO_PASS '+id);
    reports.push(id+': '+count+' respostas, POST único e confirmação simulada');
  }
  assert.deepEqual(unexpected,[]);
  assert.deepEqual(errors,[]);
  console.log('ENGINEERING_BROWSER_E2E '+JSON.stringify({passed:reports,syntheticPosts:posts.length,externalWrites:0}));
}finally{await browser.close()}
