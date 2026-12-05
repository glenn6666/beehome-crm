// Add getProjectNotice and saveProjectNotice to the authenticated apiFns_ whitelist.
function bhNoticeData_(data){
  if(!data||typeof data.auto!=='boolean'||typeof data.person!=='string'||typeof data.phone!=='string')throw Error('公告設定格式不正確');
  function date(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;var p=s.split('-'),d=new Date(Date.UTC(+p[0],+p[1]-1,+p[2]));return d.getUTCFullYear()===+p[0]&&d.getUTCMonth()===+p[1]-1&&d.getUTCDate()===+p[2]}
  if(!date(data.start)||!date(data.end)||data.end<data.start)throw Error('施工日期不正確');
  var person=data.person.trim(),phone=data.phone.trim();if(!person||person.length>30||!phone||phone.length>30)throw Error('負責人與電話需填寫，且不得超過 30 字');
  return {auto:data.auto,start:data.start,end:data.end,person:person,phone:phone};
}
function bhNoticeHead_(caseId){
  var sheet=SpreadsheetApp.getActive().getSheetByName('裝修公告設定');if(!sheet||sheet.getLastRow()<2)return null;
  var rows=sheet.getRange(2,1,sheet.getLastRow()-1,5).getValues();for(var i=0;i<rows.length;i++)if(String(rows[i][0])===caseId)return {sheet:sheet,row:i+2,value:rows[i]};return null;
}
function bhNoticeRead_(head){return head?{revision:Number(head.value[1]),updatedAt:String(head.value[3]||''),data:bhNoticeData_(JSON.parse(String(head.value[2]).replace(/^~/,'')))}:{revision:0,updatedAt:'',data:null}}
function getProjectNotice(caseId){bhExtraCase_(caseId);return bhNoticeRead_(bhNoticeHead_(caseId))}
function saveProjectNotice(caseId,expectedRevision,requestId,data){
  bhExtraCase_(caseId);var clean=bhNoticeData_(data);
  if(!Number.isInteger(expectedRevision)||expectedRevision<0||typeof requestId!=='string'||!/^[A-Za-z0-9_-]{10,100}$/.test(requestId))throw Error('公告版本資訊不正確');
  var lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    var head=bhNoticeHead_(caseId);if(head&&head.value[4]===requestId){if(JSON.stringify(bhNoticeRead_(head).data)!==JSON.stringify(clean))throw Error('公告儲存請求內容不一致');return bhNoticeRead_(head)}
    var revision=head?Number(head.value[1]):0;if(revision!==expectedRevision)throw Error('CONFLICT：公告已由其他裝置更新；目前輸入已保留，請重新讀取雲端後再修改');
    var sheet=head?head.sheet:SpreadsheetApp.getActive().getSheetByName('裝修公告設定');if(!sheet){sheet=SpreadsheetApp.getActive().insertSheet('裝修公告設定');sheet.appendRow(['案件ID','版本','公告JSON','更新時間','請求ID']);sheet.setFrozenRows(1)}
    var updatedAt=Utilities.formatDate(new Date(),'Asia/Taipei','yyyy-MM-dd HH:mm:ss'),row=[caseId,revision+1,'~'+JSON.stringify(clean),updatedAt,requestId];
    if(head)sheet.getRange(head.row,1,1,5).setValues([row]);else sheet.appendRow(row);SpreadsheetApp.flush();return {revision:revision+1,updatedAt:updatedAt,data:clean};
  }finally{lock.releaseLock()}
}
