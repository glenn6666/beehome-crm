// Authenticated routes only: add these two functions to apiFns_ in Api.gs.
// Private data stays in the bound spreadsheet; no public image sharing is used.
function bhExtraSheet_(name, headers, create) {
  var ss=SpreadsheetApp.getActive(), s=ss.getSheetByName(name);
  if(!s&&create){s=ss.insertSheet(name);s.getRange(1,1,1,headers.length).setValues([headers]);s.setFrozenRows(1);}
  return s;
}
function bhExtraCase_(id){
  if(typeof id!=='string'||!id||id.length>100||!rows_('案件').some(function(k){return String(k['案件ID'])===id}))throw new Error('案件不存在');
}
function bhExtraHead_(id){
  var s=bhExtraSheet_('工程附加索引',[],false);if(!s||s.getLastRow()<2)return null;
  var rs=s.getRange(2,1,s.getLastRow()-1,6).getValues();
  for(var i=rs.length-1;i>=0;i--)if(String(rs[i][0])===id)return rs[i];return null;
}
function bhExtraRead_(head){
  if(!head)return {revision:0,data:{costs:[],materials:[]}};
  var s=bhExtraSheet_('工程附加資料',[],false),match=s&&s.getLastRow()>1?s.getRange(2,1,s.getLastRow()-1,1).createTextFinder(String(head[4])).matchEntireCell(true).findNext():null;
  var parts=match?s.getRange(match.getRow(),1,Number(head[5]),3).getValues():[];
  if(parts.some(function(r){return r[0]!==head[4]}))throw new Error('工程資料不完整，請聯絡管理者');
  if(parts.length!==Number(head[5])||parts.some(function(r,i){return Number(r[1])!==i}))throw new Error('工程資料不完整，請聯絡管理者');
  return {revision:Number(head[1]),updatedAt:String(head[3]),data:JSON.parse(parts.map(function(r){return String(r[2]).slice(1)}).join(''))};
}
function getProjectExtras(caseId){bhExtraCase_(caseId);return bhExtraRead_(bhExtraHead_(caseId));}
function bhExtraText_(v,max){if(typeof v!=='string'||v.length>max)throw new Error('文字欄位格式不正確');return v;}
function bhExtraNumber_(v,positive){if(typeof v!=='number'||!isFinite(v)||v<0||(positive&&v===0)||v>1e10)throw new Error('金額或數量格式不正確');return v;}
function bhExtraImage_(v){
  if(typeof v!=='string'||v.length>280000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(v))throw new Error('圖片格式不正確，請重新上傳');return v;
}
function bhExtraDate_(v,optional){
  if(optional&&v==='')return v;
  if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)throw new Error('日期格式不正確');return v;
}
function bhExtraValidate_(data){
  if(!data||!Array.isArray(data.costs)||!Array.isArray(data.materials)||data.costs.length>500||data.materials.length>30)throw new Error('成本或材料筆數超過限制');
  var ids={};function id(v){bhExtraText_(v,100);if(!/^[\w-]+$/.test(v)||ids[v])throw new Error('紀錄編號重複或無效');ids[v]=true;return v;}
  var costs=data.costs.map(function(c){
    if(!c.item||!c.trade||!Array.isArray(c.payments)||c.payments.length>100)throw new Error('請填工程與成本項目');
    var qty=bhExtraNumber_(c.qty,true),unitCost=bhExtraNumber_(c.unitCost,false);
    var payments=c.payments.map(function(p){
      return {id:id(p.id),date:bhExtraDate_(p.date),amount:bhExtraNumber_(p.amount,true),method:bhExtraText_(p.method,30),reference:bhExtraText_(p.reference,100),note:bhExtraText_(p.note,1000)};
    });
    var total=Math.round((qty*unitCost+1e-9)*100)/100,paid=payments.reduce(function(n,p){return n+p.amount},0);
    if(total>1e10||Math.round(paid*100)>Math.round(total*100))throw new Error('已匯金額不可超過此筆成本，請先調整成本金額');
    var result={id:id(c.id),trade:bhExtraText_(c.trade,100),item:bhExtraText_(c.item,300),supplier:bhExtraText_(c.supplier,200),date:bhExtraDate_(c.date),qty:qty,unit:bhExtraText_(c.unit,30),unitCost:unitCost,note:bhExtraText_(c.note,1000),payments:payments};
    if(c.image!=null&&c.image!=='')result.image=bhExtraImage_(c.image);return result;
  });
  var materials=data.materials.map(function(m){
    if(!m.item||!m.trade||['待確認','已確認'].indexOf(m.status)<0)throw new Error('請填工程、材料名稱與確認狀態');
    if(typeof m.image!=='string'||m.image.length>280000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(m.image))throw new Error('材料圖片格式不正確，請重新上傳');
    return {id:id(m.id),trade:bhExtraText_(m.trade,100),item:bhExtraText_(m.item,300),brand:bhExtraText_(m.brand,200),model:bhExtraText_(m.model,200),color:bhExtraText_(m.color,200),status:m.status,confirmedDate:bhExtraDate_(m.confirmedDate,m.status!=='已確認'),note:bhExtraText_(m.note,1000),image:m.image};
  });
  var clean={costs:costs,materials:materials};if(JSON.stringify(clean).length>6000000)throw new Error('圖片總量過大，請減少材料圖片');return clean;
}
function saveProjectExtras(caseId,expectedRevision,requestId,data){
  bhExtraCase_(caseId);bhExtraText_(requestId,100);
  if(!/^[\w-]{10,100}$/.test(requestId)||!Number.isInteger(expectedRevision)||expectedRevision<0)throw new Error('版本資訊不正確');
  var clean=bhExtraValidate_(data),lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    var head=bhExtraHead_(caseId);
    if(head&&head[2]===requestId)return bhExtraRead_(head);
    var revision=head?Number(head[1]):0;
    if(revision!==expectedRevision)throw new Error('CONFLICT：此案件成本或材料已由其他裝置更新，請先備份目前輸入再重新讀取');
    var snapshot=Utilities.getUuid(),raw=JSON.stringify(clean),chunks=[];
    // Prefix every chunk so a leading '=' can never become a sheet formula.
    for(var i=0;i<raw.length;i+=35000)chunks.push([snapshot,chunks.length,'~'+raw.slice(i,i+35000)]);
    var payload=bhExtraSheet_('工程附加資料',['快照ID','區塊序','資料'],true),start=payload.getLastRow()+1;
    if(start+chunks.length-1>payload.getMaxRows())payload.insertRowsAfter(payload.getMaxRows(),start+chunks.length-1-payload.getMaxRows());
    payload.getRange(start,1,chunks.length,3).setValues(chunks);SpreadsheetApp.flush();
    // The final index append commits the snapshot. Partial writes remain invisible.
    var index=bhExtraSheet_('工程附加索引',['案件ID','版本','請求ID','更新時間','快照ID','區塊數'],true);
    var updatedAt=Utilities.formatDate(new Date(),'Asia/Taipei','yyyy-MM-dd HH:mm:ss');
    index.appendRow([caseId,revision+1,requestId,updatedAt,snapshot,chunks.length]);SpreadsheetApp.flush();
    return {revision:revision+1,updatedAt:updatedAt,data:clean};
  }finally{lock.releaseLock();}
}
