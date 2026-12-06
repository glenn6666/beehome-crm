// Add addCustomPayment to the authenticated apiFns_ whitelist.
function addCustomPayment(caseId,requestId,p){
  bhExtraCase_(caseId);
  if(typeof requestId!=='string'||!/^[A-Za-z0-9_-]{10,100}$/.test(requestId)||!p)throw Error('收款請求格式不正確');
  var name=String(p.name||'').trim();
  if(!name||name.length>100||/^[=+@-]/.test(name))throw Error('請填寫有效的收款名稱（100 字以內，不能以 =、+、-、@ 開頭）');
  function amount(v){if(v==null||String(v).trim()===''||!isFinite(Number(v))||Number(v)<0||Number(v)>1e10)throw Error('請填寫有效的收款金額');return Math.round(Number(v)*100)/100}
  function date(v){if(!v)return '';if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))throw Error('日期格式不正確');var d=new Date(v+'T00:00:00Z');if(isNaN(d.getTime())||d.toISOString().slice(0,10)!==v)throw Error('日期格式不正確');return v}
  var due=amount(p.due),received=amount(p.received),dueDate=date(p.dueDate),paidDate=date(p.paidDate);
  if(due<=0||received>due)throw Error('應收金額須大於 0，已收金額不可超過應收金額');
  if(received>0&&!paidDate)throw Error('已收款時請填寫收款日期');
  var clean={name:name,due:due,received:received,dueDate:dueDate,paidDate:paidDate},serialized=JSON.stringify(clean);
  var lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    var sh=sh_('收款'),v=sh.getDataRange().getValues();
    if(v[0][9]&&v[0][9]!=='自訂收款請求')throw Error('收款欄位已變更，請先確認後端設定');
    for(var i=1;i<v.length;i++){
      if(String(v[i][0])!==caseId)continue;
      if(String(v[i][9]||'').indexOf('~{')===0){var req=JSON.parse(String(v[i][9]).slice(1));if(req.id===requestId){if(req.payload!==serialized)throw Error('收款重試內容不一致');return true}}
      if(String(v[i][1])===name)throw Error('此案件已有同名收款，請使用不同名稱，例如「追加款第 2 次」');
    }
    if(!v[0][9])sh.getRange(1,10).setValue('自訂收款請求');
    sh.appendRow([caseId,name,'',due,received,paidDate,Math.round((due-received)*100)/100,dueDate,'','~'+JSON.stringify({id:requestId,payload:serialized})]);
    SpreadsheetApp.flush();return true;
  }finally{lock.releaseLock()}
}
