// Add getTradeVisibility and setTradeHidden to the authenticated apiFns_ whitelist.
function getTradeVisibility(caseId){
  bhExtraCase_(caseId);var s=SpreadsheetApp.getActive().getSheetByName('工程顯示設定');
  if(!s||s.getLastRow()<2)return [];
  var rows=s.getRange(2,1,s.getLastRow()-1,2).getValues();
  var r=rows.filter(function(r){return String(r[0])===caseId})[0];return r?JSON.parse(r[1]||'[]'):[];
}
function setTradeHidden(caseId,category,hidden){
  bhExtraCase_(caseId);
  if(typeof category!=='string'||!category.trim()||category.length>100||typeof hidden!=='boolean')throw new Error('工程名稱或顯示設定不正確');
  var lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    var list=getTradeVisibility(caseId).filter(function(c){return c!==category});
    if(hidden)list.push(category);if(list.length>500)throw new Error('隱藏工程數量超過限制');
    var ss=SpreadsheetApp.getActive(),s=ss.getSheetByName('工程顯示設定');
    if(!s){s=ss.insertSheet('工程顯示設定');s.appendRow(['案件ID','隱藏工程JSON','更新時間']);s.setFrozenRows(1)}
    var ids=s.getRange(1,1,s.getLastRow(),1).getValues().map(function(r){return String(r[0])}),i=ids.indexOf(caseId);
    var row=[caseId,JSON.stringify(list),Utilities.formatDate(new Date(),'Asia/Taipei','yyyy-MM-dd HH:mm:ss')];
    if(i>0)s.getRange(i+1,1,1,3).setValues([row]);else s.appendRow(row);SpreadsheetApp.flush();return list;
  }finally{lock.releaseLock()}
}
