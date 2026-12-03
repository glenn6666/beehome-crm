// In Code.gs getAll: replace schedules:rows_('工期') with schedules:getSchedulesWithArchive_().
// Add setScheduleDeleted to the authenticated Api.gs apiFns_ whitelist.
function getSchedulesWithArchive_(){
  var schedules=rows_('工期'),sheet=SpreadsheetApp.getActive().getSheetByName('工期回收筒'),deleted={};
  if(sheet&&sheet.getLastRow()>1)sheet.getRange(2,1,sheet.getLastRow()-1,2).getValues().forEach(function(r){deleted[String(r[0])]=!!r[1]});
  return schedules.map(function(s){s['已刪除']=!!deleted[s['工期ID']];return s});
}
function setScheduleDeleted(scheduleId,deleted){
  if(typeof scheduleId!=='string'||scheduleId.length>100||typeof deleted!=='boolean')throw new Error('工期版本或操作不正確');
  var lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    var schedule=rows_('工期').filter(function(s){return s['工期ID']===scheduleId})[0];
    if(!schedule)throw new Error('找不到工期表');bhExtraCase_(schedule['案件ID']);
    var ss=SpreadsheetApp.getActive(),sheet=ss.getSheetByName('工期回收筒');
    if(!sheet){sheet=ss.insertSheet('工期回收筒');sheet.appendRow(['工期ID','刪除時間']);sheet.setFrozenRows(1)}
    var ids=sheet.getRange(1,1,sheet.getLastRow(),1).getValues().map(function(r){return String(r[0])}),index=ids.indexOf(scheduleId);
    var record=[scheduleId,deleted?Utilities.formatDate(new Date(),'Asia/Taipei','yyyy-MM-dd HH:mm:ss'):''];
    if(index>0)sheet.getRange(index+1,1,1,2).setValues([record]);else sheet.appendRow(record);
    SpreadsheetApp.flush();return {scheduleId:scheduleId,deleted:deleted};
  }finally{lock.releaseLock()}
}
