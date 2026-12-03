// Replace the existing saveSchedule function in Code.gs with this file’s functions.
var BH_TW_HOLIDAYS={"2026-01-01":"元旦","2026-02-15":"小年夜","2026-02-16":"除夕","2026-02-17":"春節初一","2026-02-18":"春節初二","2026-02-19":"春節初三","2026-02-20":"春節補假","2026-02-27":"和平紀念日補假","2026-02-28":"和平紀念日","2026-04-03":"兒童節補假","2026-04-04":"兒童節","2026-04-05":"清明節","2026-04-06":"清明節補假","2026-05-01":"勞動節","2026-06-19":"端午節","2026-09-25":"中秋節","2026-09-28":"教師節","2026-10-09":"國慶日補假","2026-10-10":"國慶日","2026-10-25":"臺灣光復紀念日","2026-10-26":"光復紀念日補假","2026-12-25":"行憲紀念日","2027-01-01":"元旦","2027-02-04":"小年夜","2027-02-05":"除夕","2027-02-06":"春節初一","2027-02-07":"春節初二","2027-02-08":"春節初三","2027-02-09":"春節補假","2027-02-10":"春節補假","2027-02-28":"和平紀念日","2027-03-01":"和平紀念日補假","2027-04-04":"兒童節","2027-04-05":"清明節","2027-04-06":"兒童節補假","2027-04-30":"勞動節補假","2027-05-01":"勞動節","2027-06-09":"端午節","2027-09-15":"中秋節","2027-09-28":"教師節","2027-10-10":"國慶日","2027-10-11":"國慶日補假","2027-10-25":"臺灣光復紀念日","2027-12-24":"行憲紀念日補假","2027-12-25":"行憲紀念日","2027-12-31":"次年元旦補假"};
function bhScheduleDates(rows,start,skip,hol){
  hol=(hol||[]).concat(Object.keys(BH_TW_HOLIDAYS));
  function valid(s){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&bhD(s)&&bhDs(bhD(s))===s&&s>='1900-01-01'&&s<='2200-12-31'}
  if(!valid(start))throw new Error('請填寫有效開工日');
  var prevS=null,prevE=null,first=null,last=null;
  var out=rows.map(function(r){
    var n=Math.max(1,Math.round(bhNum(r.days)||1));if(n>3660)throw new Error('工程天數不可超過3660天');
    var s=r.start||((r.par&&prevS)?prevS:(prevE?bhNextWork(bhDayAfter(prevE),skip,hol):bhNextWork(start,skip,hol)));
    if(!valid(s))throw new Error('請填寫有效開始日期');
    var e=r.end||bhAddWork(s,n,skip,hol);if(!valid(e)||e<s)throw new Error('結束日期不可早於開始日期');
    if((bhD(e)-bhD(s))/864e5>3660)throw new Error('工程日期範圍不可超過3660天');
    if(r.start&&r.end){n=0;for(var d=bhD(s);bhDs(d)<=e;d.setUTCDate(d.getUTCDate()+1)){if(bhIsWork(bhDs(d),skip,hol))n++}n=n||Math.round((bhD(e)-bhD(s))/864e5)+1}
    var o={cat:r.cat,days:n,par:!!r.par,note:r.note||'',start:s,end:e};prevS=s;prevE=(prevE&&r.par&&prevE>e)?prevE:e;
    if(!first||s<first)first=s;if(!last||e>last)last=e;return o;
  });
  first=first||start;last=last||start;var cal=Math.round((bhD(last)-bhD(first))/864e5)+1;if(cal>3660)throw new Error('整體工期不可超過3660天');
  var wd=0;for(var d=bhD(first);bhDs(d)<=last;d.setUTCDate(d.getUTCDate()+1)){if(bhIsWork(bhDs(d),skip,hol))wd++}
  return {rows:out,start:first,end:last,calendarDays:rows.length?cal:0,workDays:rows.length?wd:0};
}

function saveSchedule(caseId, quoteId, start, rows, note){
  var lock=LockService.getScriptLock(); lock.waitLock(10000);
  try{
    var st=settings_(), hol=rows_('假日').map(function(h){return h['日期'];});
    var r=bhScheduleDates(rows.map(function(x){return {cat:x['工程類別'],days:x['天數'],par:x['與上項同時']===true||x['與上項同時']==='是',note:x['備註'],start:x['開始']||'',end:x['結束']||''};}), start, st['工期休息日']||'六日', hol);
    var ver=rows_('工期').filter(function(s){return s['案件ID']===caseId;}).length+1, sid=caseId+'-S'+ver;
    upsert_('工期',{'工期ID':sid,'案件ID':caseId,'版本':ver,'報價ID':quoteId||'','開工日':r.start,'完工日':r.end,'工作天數':r.workDays,'日曆天數':r.calendarDays,'日期':today_(),'備註':note||''});
    var out=r.rows.map(function(x,i){return [sid,i+1,x.cat,x.days,x.par?'是':'',x.start,x.end,x.note];});
    if(out.length) sh_('工期明細').getRange(sh_('工期明細').getLastRow()+1,1,out.length,out[0].length).setValues(out);
    return {scheduleId:sid, result:r};
  } finally { lock.releaseLock(); }
}
