'use strict';
function newCustomPay(){
  var caseId=S.caseId,requestId=extraId(),lastPayload='',saving=false;
  form('新增自訂收款',[['收款名稱'],['應收金額'],['應收日期'],['已收金額'],['收款日']],{'已收金額':0},async function(o){
    if(saving)return;
    try{
      var due=extraNumber(o['應收金額'],true),received=extraNumber(o['已收金額'],false),name=o['收款名稱'].trim();
      if(!name||name.length>100||/^[=+@-]/.test(name))throw Error('請填寫有效的收款名稱（100 字以內，不能以 =、+、-、@ 開頭）');
      if(received>due)throw Error('已收金額不可超過應收金額');
      if(o['應收日期']&&!extraValidDate(o['應收日期'])||o['收款日']&&!extraValidDate(o['收款日']))throw Error('請填寫有效日期');
      if(received>0&&!o['收款日'])throw Error('已收款時請填寫收款日期');
      var payload={name:name,due:due,received:received,dueDate:o['應收日期'],paidDate:o['收款日']},key=JSON.stringify(payload);
      if(lastPayload&&lastPayload!==key)requestId=extraId();lastPayload=key;saving=true;
      var buttons=Array.from(document.querySelectorAll('#app button'));buttons.forEach(function(b){b.disabled=true});
      var status=document.getElementById('customPayStatus');status.textContent='正在儲存到雲端…';
      try{await callApi('addCustomPayment',[caseId,requestId,payload],true);toast('自訂收款已儲存到雲端');if(S.caseId===caseId){S.view='case';await load()}}
      catch(e){status.textContent=(e.message||String(e))+'；輸入已保留，可重新儲存。'}
      finally{saving=false;buttons.forEach(function(b){b.disabled=false})}
    }catch(e){alert(e.message||e)}
  });
  document.querySelectorAll('[data-k]').forEach(function(e){var k=e.dataset.k;if(k==='應收日期'||k==='收款日')e.type='date';if(k==='應收金額'||k==='已收金額'){e.type='number';e.min='0';e.step='0.01'}if(k==='收款名稱'){e.maxLength=100;e.placeholder='例如：追加工程款、材料訂金、第二次進度款'}});
  var status=document.createElement('p');status.id='customPayStatus';status.className='muted';status.setAttribute('role','status');status.textContent='可新增任意收款期別，以固定金額登錄；會與案件一起儲存到雲端。';document.querySelector('#app .card').appendChild(status);
}
