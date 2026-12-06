// Add applyQuoteTotalToCase to the authenticated apiFns_ whitelist.
function applyQuoteTotalToCase(caseId,quoteId,total,expectedCaseTotal){
  bhExtraCase_(caseId);
  if(typeof total!=='number'||!isFinite(total)||total<0||Math.round(total)!==total||typeof expectedCaseTotal!=='number'||!isFinite(expectedCaseTotal))throw Error('議價總額格式不正確');
  var lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    var latest=rows_('報價版本').filter(function(q){return q['案件ID']===caseId&&q['狀態']!=='作廢'}).sort(function(a,b){return Number(b['版本'])-Number(a['版本'])})[0];
    if(!latest||latest['報價ID']!==quoteId)throw Error('案件報價已有更新，請重新開啟最新版後套用');
    var hidden=getTradeVisibility(caseId),rate=settings_()['設計監工費率'];rate=rate===''||rate==null?0.05:Number(rate);
    var lines=getQuoteLines(quoteId).filter(function(l){return hidden.indexOf(l['工程類別'])<0});
    var calc=bhCalcQuote(lines.map(function(l){return {category:l['工程類別'],qty:l['換算數量'],cost:l['成本價'],price:l['報價單價']}}),rate);
    if(calc.total!==total)throw Error('報價金額或隱藏工程已有更新，請重新開啟整案報價');
    var cases=sh_('案件'),cv=cases.getDataRange().getValues(),ci=cv[0].indexOf('案件ID'),ti=cv[0].indexOf('合約總價'),row=-1;
    for(var i=1;i<cv.length;i++)if(cv[i][ci]===caseId){row=i;break}
    if(row<0||ti<0)throw Error('找不到案件金額欄位');
    var current=bhNum(cv[row][ti]);if(current!==expectedCaseTotal&&current!==total)throw Error('案件合約總價已由其他裝置更新，請重新讀取後再套用');
    var payments=sh_('收款'),pv=payments.getDataRange().getValues(),ph=pv[0],idx={};
    ['案件ID','比例%','應收金額','已收金額','收款日','餘額'].forEach(function(k){idx[k]=ph.indexOf(k);if(idx[k]<0)throw Error('收款欄位格式不完整')});
    var proportional=[];
    for(var j=1;j<pv.length;j++)if(pv[j][idx['案件ID']]===caseId&&pv[j][idx['比例%']]!==''&&pv[j][idx['比例%']]!=null&&bhNum(pv[j][idx['比例%']])>0)proportional.push({row:j,pct:bhNum(pv[j][idx['比例%']]),paid:bhNum(pv[j][idx['已收金額']])});
    var sum=proportional.reduce(function(n,p){return n+p.pct},0),allocated=0;
    if(proportional.length&&Math.abs(sum-100)>0.001)throw Error('比例收款合計不是 100%，請先確認收款設定再套用案件金額');
    proportional.forEach(function(p,i){p.due=i===proportional.length-1?total-allocated:Math.round(total*p.pct/100);allocated+=p.due;if(p.due<p.paid)throw Error('議價後分期金額低於已收金額，請先調整收款設定；既有收款尚未更動')});
    // Validate all records before writing; preserve paid amounts, dates, custom fixed amounts and case stage.
    proportional.forEach(function(p){payments.getRange(p.row+1,idx['應收金額']+1).setValue(p.due);payments.getRange(p.row+1,idx['餘額']+1).setValue(Math.round((p.due-p.paid)*100)/100)});
    cases.getRange(row+1,ti+1).setValue(total);SpreadsheetApp.flush();
    return {caseTotal:total,updatedPayments:proportional.length};
  }finally{lock.releaseLock()}
}
