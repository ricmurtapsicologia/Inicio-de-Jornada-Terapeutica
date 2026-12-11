(()=>{
'use strict';
const VERSION='screening-bridge-v3.1';
const TRANSPORT_URL='https://ricmurtapsicologia.github.io/Inicio-de-Jornada-Terapeutica/assets/screening-transport-v3.json';
const HUB='https://ricmurtapsicologia.github.io/Inicio-de-Jornada-Terapeutica/';
const REPOS={
  'Rastreioclinico':'geral','rastreioTDAH':'tdah','tab-bateria-integrada':'bipolar','Inventario-de-Tracos-Borderline':'borderline','bateria.narcisismo':'narcisismo','Rastreio-de-Impulsividade':'impulsividade','rastreio.de.esquemas':'esquemas','rastreiomodosesquematicos':'modos','Escala-de-Necessidades-Emocionais':'necessidades','Escala-de-Co-Depenpencia-Emocional':'codependencia','ICAPS':'icaps','TriagemRiscoSuicidio':'risco'
};
const MONITOR_COUNTS={humor:21,ansiedade:14,autoestima:10};
const startedAt=Date.now();
let pendingId='',pendingButton=null,pendingTimer=null,transportConfig=null,specCache=Object.create(null);
let retryEnvelope=null, completed=false;

function instrumentId(){
  const seg=location.pathname.split('/').filter(Boolean)[0]||'';
  if(seg==='Inicio-de-Jornada-Terapeutica') {const id=new URLSearchParams(location.search).get('instrument')||'';return Object.hasOwn(MONITOR_COUNTS,id)||Object.values(REPOS).includes(id)?id:'';}
  return Object.hasOwn(REPOS,seg)?REPOS[seg]:'';
}
function today(){const d=new Date();const local=new Date(d.getTime()-d.getTimezoneOffset()*60000);return local.toISOString().slice(0,10);}
function uuid(){return globalThis.crypto?.randomUUID?globalThis.crypto.randomUUID():'rm-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12);}
function blank(v){return v==null||(Array.isArray(v)?v.length===0:String(v).trim()==='');}

async function loadSpec(id){
  if(specCache[id]) return specCache[id];
  if(Object.prototype.hasOwnProperty.call(MONITOR_COUNTS,id)) {
    return specCache[id]={mode:'field_card_order',formSelector:'#clinical-form',expectedCount:MONITOR_COUNTS[id]};
  }
  if(id==='icaps') {
    const r=await fetch('https://ricmurtapsicologia.github.io/ICAPS/data/icaps-v2.json',{cache:'no-store'});
    if(!r.ok) throw new Error('ICAPS_SPEC_'+r.status);
    const d=await r.json();
    const keys=(d.dimensions||[]).flatMap(x=>(x.items||[]).map(i=>i.id));
    if(keys.length!==60) throw new Error('ICAPS_SPEC_COUNT');
    return specCache[id]={mode:'named_controls',formSelector:'#icaps-form',expectedCount:60,keys};
  }
  const r=await fetch(HUB+'audits/mirror-specs/'+encodeURIComponent(id)+'.json',{cache:'no-store'});
  if(!r.ok) throw new Error('SPEC_'+id+'_'+r.status);
  const d=await r.json();
  const keys=(d.questions||[]).map(q=>String(q.name||'').trim());
  if(!keys.length||keys.some(k=>!k)||new Set(keys).size!==keys.length||keys.length!==d.questionCount) throw new Error('SPEC_CONTRACT_'+id);
  return specCache[id]={mode:'named_controls',formSelector:d.selector,expectedCount:d.questionCount,keys};
}

function valueForControlSet(form,key){
  const els=[...form.elements].filter(el=>el&&el.name===key);
  if(!els.length){const byId=document.getElementById(key);if(byId&&form.contains(byId))els.push(byId);}
  if(!els.length) throw new Error('CONTROL_NOT_FOUND:'+key);
  const type=String(els[0].type||'').toLowerCase();
  if(type==='radio'){const x=els.find(e=>e.checked);return x?x.value:'';}
  if(type==='checkbox'){
    const checked=els.filter(e=>e.checked).map(e=>e.value);
    return els.length===1?(checked[0]||''):checked;
  }
  return els[0].value??'';
}
function valueForCard(card){
  const checked=[...card.querySelectorAll('input[type="radio"]:checked,input[type="checkbox"]:checked')];
  if(checked.length>1)return checked.map(el=>el.value);
  if(checked.length===1)return checked[0].value;
  const control=card.querySelector('input:not([type="hidden"]):not([type="radio"]):not([type="checkbox"]),select,textarea');
  return control?control.value:'';
}
function collectResponses(form,spec){
  if(spec.mode==='field_card_order'){
    // Os cards de identificação não fazem parte da matriz de respostas clínicas.
    const cards=[...form.querySelectorAll('fieldset.field-card')];
    if(cards.length!==spec.expectedCount) throw new Error('CARD_COUNT:'+cards.length+':'+spec.expectedCount);
    return cards.map(valueForCard);
  }
  const values=spec.keys.map(k=>valueForControlSet(form,k));
  if(values.length!==spec.expectedCount) throw new Error('RESPONSE_MAP_COUNT');
  return values;
}

function setBusy(button,busy){if(!button)return;button.disabled=busy;if(busy)button.setAttribute('aria-busy','true');else button.removeAttribute('aria-busy');}
function showError(form,message){
  let box=form.querySelector('.rm-v3-submit-error');
  if(!box){box=document.createElement('div');box.className='rm-v3-submit-error';box.setAttribute('role','alert');(form.querySelector('.form-footer,.actions')||form).prepend(box);}
  box.textContent=message||'Não foi possível confirmar o registro. Tente novamente.';
}
function ensureSink(){
  let sink=document.getElementById('rm-screening-v3-sink');
  if(!sink){sink=document.createElement('iframe');sink.id='rm-screening-v3-sink';sink.name='rm-screening-v3-sink';sink.hidden=true;document.body.appendChild(sink);}
  return sink;
}
function postOrdered(form,id,responses){
  if(pendingId||completed)return;
  pendingButton=form.querySelector('button[type="submit"],input[type="submit"]');
  const rawIdentity=window.RMScreeningUI?.getIdentity?.()||{};
  const identity={
    name:String(rawIdentity.name||'').trim(),
    birthDate:String(rawIdentity.birthDate||'').trim(),
    applicationDate:String(rawIdentity.applicationDate||today()).trim()
  };
  if(!identity.name||(!Object.hasOwn(MONITOR_COUNTS,id)&&!identity.birthDate)){
    showError(form,'Complete os dados de identificação antes de enviar.');return;
  }
  const snapshot=JSON.stringify({identity,responses});
  if(retryEnvelope&&(retryEnvelope.snapshot!==snapshot||Date.now()-retryEnvelope.createdAt>300000)){
    showError(form,'O registro anterior ainda não foi confirmado. Antes de iniciar outro envio, confirme a situação com o profissional responsável.');return;
  }
  if(!retryEnvelope)retryEnvelope={id:uuid(),snapshot,createdAt:Date.now()};
  pendingId=retryEnvelope.id;
  setBusy(pendingButton,true);
  form.querySelector('.rm-v3-submit-error')?.remove();
  const payload={version:VERSION,instrumentId:id,submissionId:pendingId,startedAt,submittedAt:Date.now(),identity,responses};
  const sink=ensureSink();
  const transport=document.createElement('form');
  transport.method='post';transport.action=transportConfig.bridgeUrl;transport.target=sink.name;transport.hidden=true;
  const input=document.createElement('input');input.type='hidden';input.name='payload';input.value=JSON.stringify(payload);transport.appendChild(input);
  document.body.appendChild(transport);
  try{transport.submit();}catch(error){pendingId='';setBusy(pendingButton,false);showError(form,'Não foi possível iniciar o envio. Tente novamente com as mesmas respostas.');return;}finally{transport.remove();}
  clearTimeout(pendingTimer);
  pendingTimer=setTimeout(()=>{
    if(!pendingId)return;
    pendingId='';setBusy(pendingButton,false);showError(form,'O envio não pôde ser confirmado. Verifique sua conexão e tente novamente sem alterar as respostas.');
  },25000);
}

window.addEventListener('message',event=>{
  const data=event.data;
  const sink=document.getElementById('rm-screening-v3-sink');
  if(!sink||event.source!==sink.contentWindow)return;
  if(!data||data.type!=='RM_SCREENING_SUBMIT_RESULT'||!pendingId||data.submissionId!==pendingId)return;
  const id=instrumentId();
  if(data.instrumentId&&data.instrumentId!==id)return;
  clearTimeout(pendingTimer);
  const spec=specCache[id];
  const form=spec?document.querySelector(spec.formSelector):null;
  if(data.ok===true){
    const confirmed=pendingId;pendingId='';retryEnvelope=null;completed=true;
    window.RMScreeningUI?.confirmDelivery?.({instrumentId:id,submissionId:confirmed,receipt:'apps_script_ordered_v31',processing:data.processing||'complete'});
    return;
  }
  pendingId='';setBusy(pendingButton,false);if(form)showError(form,'Não foi possível confirmar o registro. Tente novamente sem alterar as respostas.');
});

Promise.all([
  fetch(TRANSPORT_URL,{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error('TRANSPORT_CONFIG_'+r.status);return r.json();}),
  Promise.resolve(instrumentId()).then(async id=>({id,spec:id?await loadSpec(id):null}))
]).then(([cfg,loaded])=>{
  transportConfig=cfg;
  if(!loaded.id||!loaded.spec)return;
  if(!cfg.enabled||cfg.version!==VERSION||!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec(?:\?.*)?$/i.test(String(cfg.bridgeUrl||'')))return;
  const form=document.querySelector(loaded.spec.formSelector);
  if(!form)return;
  document.addEventListener('submit',event=>{
    if(event.target!==form)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(pendingId||completed)return;
    if(window.RMScreeningUI?.canSubmit?.()!==true){showError(form,'O envio deste instrumento não está liberado ou ainda está sendo preparado.');return;}
    if(!form.checkValidity()){form.reportValidity();return;}
    try{
      const responses=collectResponses(form,loaded.spec);
      if(responses.length!==loaded.spec.expectedCount||responses.some(blank))throw new Error('RESPONSE_COLLECTION_INVALID');
      postOrdered(form,loaded.id,responses);
    }catch(err){setBusy(pendingButton,false);showError(form,'Revise as respostas antes de concluir o rastreio.');console.error('SCREENING_V3_COLLECT:'+String(err&&err.message||err));}
  },true);
  window.RM_SCREENING_TRANSPORT_READY=true;
  window.dispatchEvent(new CustomEvent('rm:screening-transport-ready',{detail:{instrumentId:loaded.id,version:VERSION}}));
}).catch(err=>console.error('SCREENING_V3_CLIENT:'+String(err&&err.message||err)));
})();
