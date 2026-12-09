// Internal helper for explicitly authorized receipt reallocation; not exposed through the web API.
function bhAllocateReceipt_(caseId,first,second,source,credit,newAmount,date,requestId){
  bhExtraCase_(caseId);if(!requestId||credit<=0||newAmount<=0)throw Error('收款資訊不正確');
  var lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    var sh=sh_('收款'),v=sh.getDataRange().getValues(),h=v[0],at={};
    ['案件ID','期別','應收金額','已收金額','收款日','餘額','應收日期','備註'].forEach(function(k){at[k]=h.indexOf(k);if(at[k]<0)throw Error('缺少收款欄位 '+k)});
    var marker='收款轉抵記錄：'+requestId,rs=v.map(function(r,i){return {r:r,i:i}}).filter(function(o){return o.i&&o.r[at['案件ID']]===caseId});
    var done=rs.filter(function(o){return String(o.r[at['備註']]||'').includes(marker)});if(done.length===3)return {alreadyRecorded:true,total:credit+newAmount};if(done.length)throw Error('收款轉抵曾中斷，請先核對紀錄');
    function find(name){var a=rs.filter(function(o){return o.r[at['期別']]===name});if(a.length!==1)throw Error('找不到唯一收款期別 '+name);return a[0]}
    var a=find(first),b=find(second),c=find(source),ad=Number(a.r[at['應收金額']]),bd=Number(b.r[at['應收金額']]);
    if(Number(a.r[at['已收金額']])!==0||Number(b.r[at['已收金額']])!==0||Number(c.r[at['已收金額']])!==credit||Number(c.r[at['應收金額']])!==credit||ad+bd!==credit+newAmount||credit>ad)throw Error('收款資料與已確認分配不同，未進行修改');
    function note(o,s){o.r[at['備註']]=[o.r[at['備註']],s,marker].filter(Boolean).join('；')}
    note(a,'本期已收 '+ad+'，含原'+source+'款轉抵 '+credit+' 及 '+date+' 本次匯款 '+(ad-credit)+'；本次合併匯款總額 '+newAmount);
    note(b,date+' 本次合併匯款分配 '+bd+'；合併匯款總額 '+newAmount);
    note(c,'原應收及已收 '+credit+'，原收款日 '+String(c.r[at['收款日']])+'；已全額轉抵'+first+'，不再重複計入已收總額');
    [a,b].forEach(function(o){o.r[at['已收金額']]=Number(o.r[at['應收金額']]);o.r[at['收款日']]=date;o.r[at['餘額']]=0});
    c.r[at['期別']]=source+'（已轉抵'+first+'）';c.r[at['應收金額']]=0;c.r[at['已收金額']]=0;c.r[at['餘額']]=0;
    [a,b,c].forEach(function(o){sh.getRange(o.i+1,1,1,h.length).setValues([o.r])});SpreadsheetApp.flush();
    return {date:date,newReceipt:newAmount,transferredCredit:credit,firstPaid:ad,secondPaid:bd,total:ad+bd};
  }finally{lock.releaseLock()}
}
