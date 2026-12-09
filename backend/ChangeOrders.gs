// Authenticated API routes: getChangeOrders and saveChangeOrder.
function bhChangeData_(p){
  if(!p||typeof p.title!=='string'||!p.title.trim()||p.title.length>100||typeof p.reason!=='string'||p.reason.length>2000||!['草稿','待確認','已確認'].includes(p.status)||!Array.isArray(p.rows)||!p.rows.length||p.rows.length>100)throw Error('請填寫表單名稱與至少一項追加減工程（最多 100 項）');
  if(typeof p.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||isNaN(Date.parse(p.date))||new Date(p.date+'T00:00:00Z').toISOString().slice(0,10)!==p.date)throw Error('表單日期不正確');
  function text(s,max){if(typeof s!=='string'||s.length>max)throw Error('工程文字內容過長');return s.trim()}
  var rows=p.rows.map(function(r){if(!r||!['追加','減項'].includes(r.kind)||typeof r.qty!=='number'||!isFinite(r.qty)||r.qty<=0||r.qty>1e8||typeof r.price!=='number'||!isFinite(r.price)||r.price<0||r.price>1e10||r.qty*r.price>1e10)throw Error('數量或單價不正確');var o={kind:r.kind,trade:text(r.trade,100),item:text(r.item,300),spec:text(r.spec,500),qty:r.qty,unit:text(r.unit,30),price:r.price};if(!o.trade||!o.item)throw Error('請填寫工程類別與項目');return o});
  var clean={title:p.title.trim(),date:p.date,reason:p.reason.trim(),status:p.status,rows:rows};if(JSON.stringify(clean).length>32000)throw Error('表單內容過大，請分成兩張追加減表單');return clean;
}
function getChangeOrders(caseId){
  bhExtraCase_(caseId);var s=SpreadsheetApp.getActive().getSheetByName('追加減表單');if(!s||s.getLastRow()<2)return [];
  return s.getRange(2,1,s.getLastRow()-1,7).getValues().filter(function(r){return r[0]===caseId}).map(function(r){return {id:String(r[1]),revision:Number(r[2]),data:JSON.parse(String(r[3]).replace(/^~/,'')),updatedAt:String(r[4]||'')}});
}
function saveChangeOrder(caseId,id,revision,requestId,data){
  bhExtraCase_(caseId);var clean=bhChangeData_(data);
  if(typeof id!=='string'||!/^chg-[a-f0-9-]{36}$/.test(id)||!Number.isInteger(revision)||revision<0||typeof requestId!=='string'||!/^[A-Za-z0-9_-]{10,100}$/.test(requestId))throw Error('表單版本資訊不正確');
  var lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    var ss=SpreadsheetApp.getActive(),s=ss.getSheetByName('追加減表單'),found=null;
    if(s&&s.getLastRow()>1){var rows=s.getRange(2,1,s.getLastRow()-1,7).getValues();for(var i=0;i<rows.length;i++)if(rows[i][0]===caseId&&rows[i][1]===id){found={row:i+2,v:rows[i]};break}}
    var serialized='~'+JSON.stringify(clean);
    if(found&&found.v[5]===requestId){if(found.v[6]!==serialized)throw Error('重試表單內容不一致');return {id:id,revision:Number(found.v[2]),data:clean,updatedAt:String(found.v[4])}}
    if((found?Number(found.v[2]):0)!==revision)throw Error('CONFLICT：此表單已由其他裝置修改，輸入已保留，請重新讀取後再修改');
    if(!s){s=ss.insertSheet('追加減表單');s.appendRow(['案件ID','表單ID','版本','表單JSON','更新時間','請求ID','請求內容']);s.setFrozenRows(1)}
    var updatedAt=Utilities.formatDate(new Date(),'Asia/Taipei','yyyy-MM-dd HH:mm:ss'),row=[caseId,id,revision+1,serialized,updatedAt,requestId,serialized];
    if(found)s.getRange(found.row,1,1,7).setValues([row]);else s.appendRow(row);SpreadsheetApp.flush();return {id:id,revision:revision+1,data:clean,updatedAt:updatedAt};
  }finally{lock.releaseLock()}
}
