import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const source=fs.readFileSync('assets/screening-submit-v3.js','utf8');
async function harness({allowed=true,answer='0',name='TESTE SINTETICO',id='ansiedade'}={}){
  const posts=[],listeners={},timers=new Map();let serial=0,seq=0,confirmed=0,err='',sink;
  let selected=answer,permitted=allowed;
  const button={disabled:false,setAttribute(){},removeAttribute(){}};
  const card={querySelectorAll(){return selected===null?[]:[{value:selected}]},querySelector(selector){return selector.includes(':not([type="radio"])')?null:{type:'radio',value:'0'}}};
  const form={checkValidity:()=>true,reportValidity(){},querySelectorAll:()=>Array.from({length:14},()=>card),querySelector(q){if(q.startsWith('button'))return button;if(q==='.rm-v3-submit-error')return {set textContent(v){err=v},remove(){err=''}};return null}};
  const win={RMScreeningUI:{canSubmit:()=>permitted,getIdentity:()=>({name}),confirmDelivery(){confirmed++}},addEventListener(n,f){listeners[n]=f},dispatchEvent(){}};
  const document={querySelector:()=>form,getElementById:()=>sink,addEventListener(n,f){listeners[n]=f},body:{appendChild(el){if(el.tag==='iframe')sink=el}},createElement(tag){return {tag,contentWindow:{},appendChild(el){this.input=el},submit(){posts.push(JSON.parse(this.input.value))},remove(){},setAttribute(){}}}};
  const context={window:win,document,location:{pathname:'/Inicio-de-Jornada-Terapeutica/monitoramento.html',search:'?instrument='+id},URLSearchParams,Date,console,crypto:{randomUUID:()=>String(++serial)},CustomEvent:class{},fetch:async()=>({ok:true,json:async()=>({enabled:true,version:'screening-bridge-v3.1',bridgeUrl:'https://script.google.com/macros/s/mock/exec'})}),setTimeout:f=>{timers.set(++seq,f);return seq},clearTimeout:k=>timers.delete(k)};
  vm.runInNewContext(source,context);await new Promise(setImmediate);
  return {posts,button,send(){listeners.submit({target:form,preventDefault(){},stopImmediatePropagation(){}})},timeout(){[...timers.values()].at(-1)?.()},receipt(data,source){listeners.message({data,source:source??sink?.contentWindow})},get confirmed(){return confirmed},get error(){return err},change(v){selected=v},permit(v){permitted=v}};
}
test('nega coleta não liberada',async()=>{const h=await harness({allowed:false});h.send();assert.equal(h.posts.length,0);assert.match(h.error,/não está liberado/);});
test('envio único, reenvio com mesmo identificador e recibo correlacionado',async()=>{const h=await harness();h.send();h.send();assert.equal(h.posts.length,1);h.timeout();h.send();assert.equal(h.posts.length,2);assert.equal(h.posts[0].submissionId,h.posts[1].submissionId);const receipt={type:'RM_SCREENING_SUBMIT_RESULT',submissionId:h.posts[0].submissionId,instrumentId:'ansiedade',ok:true};h.receipt(receipt,{});assert.equal(h.confirmed,0);h.receipt({...receipt,instrumentId:'humor'});assert.equal(h.confirmed,0);h.receipt(receipt);assert.equal(h.confirmed,1);h.send();assert.equal(h.posts.length,2);});
test('não envia respostas alteradas após confirmação inconclusiva',async()=>{const h=await harness();h.send();h.timeout();h.change('1');h.send();assert.equal(h.posts.length,1);assert.match(h.error,/registro anterior/);});
test('campo sem resposta não vira primeira opção',async()=>{const h=await harness({answer:null});h.send();assert.equal(h.posts.length,0);});
test('identidade ausente bloqueia envio',async()=>{const h=await harness({name:''});h.send();assert.equal(h.posts.length,0);});
