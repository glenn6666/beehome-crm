// Authenticated API: savePaymentReminder. Existing daily paymentReminder calls bhSendPaymentReminders_.
function bhReminderEmail_(value){var s=String(value||'').trim();if(s&&(!/^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(s)||s.length>254))throw Error('提醒 Email 格式不正確，留空即不寄送');return s}
function savePaymentReminder(caseId,period,p,expected){
  bhExtraCase_(caseId);var email=bhReminderEmail_(p&&p.email),paid=Number(p&&p.received);
  function date(v){if(!v)return '';if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||isNaN(Date.parse(v))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)throw Error('日期不正確');return v}
  var dueDate=date(p.dueDate),paidDate=date(p.paidDate);if(!isFinite(paid)||paid<0||paid>1e10||paid>0&&!paidDate)throw Error('請填有效已收金額及收款日期');
  var lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    var sh=sh_('收款'),v=sh.getDataRange().getValues(),h=v[0],row=-1,ix={};h.forEach(function(k,i){ix[k]=i});
    for(var i=1;i<v.length;i++)if(v[i][ix['案件ID']]===caseId&&v[i][ix['期別']]===period){if(row>=0)throw Error('收款期別重複');row=i}
    if(row<0)throw Error('找不到收款期別');
    function normal(value){return value instanceof Date?Utilities.formatDate(value,'Asia/Taipei','yyyy-MM-dd'):value==null?'':String(value)}
    var current={due:bhNum(v[row][ix['應收金額']]),received:bhNum(v[row][ix['已收金額']]),dueDate:normal(v[row][ix['應收日期']]),paidDate:normal(v[row][ix['收款日']]),email:ix['提醒Email']==null?'':normal(v[row][ix['提醒Email']])};
    var desired={due:current.due,received:paid,dueDate:dueDate,paidDate:paidDate,email:email};
    function same(a,b){return a&&a.due===b.due&&a.received===b.received&&a.dueDate===b.dueDate&&a.paidDate===b.paidDate&&a.email===b.email}
    if(!same(current,expected)&&!same(current,desired))throw Error('CONFLICT：收款已由其他裝置更新，請重新讀取後再修改');
    if(paid>current.due)throw Error('已收金額不可超過應收金額');
    if(ix['提醒Email']==null){ix['提醒Email']=h.length;sh.getRange(1,h.length+1).setValue('提醒Email');h.push('提醒Email')}
    var values=v[row].slice();while(values.length<h.length)values.push('');values[ix['已收金額']]=paid;values[ix['應收日期']]=dueDate;values[ix['收款日']]=paidDate;values[ix['餘額']]=Math.round((current.due-paid)*100)/100;values[ix['提醒Email']]=email;
    sh.getRange(row+1,1,1,h.length).setValues([values]);SpreadsheetApp.flush();return true;
  }finally{lock.releaseLock()}
}
function bhPaymentReminderGroups_(payments,today,soon){
  var groups={};payments.forEach(function(p){var email;try{email=bhReminderEmail_(p['提醒Email'])}catch(e){return}if(!email||bhNum(p['餘額'])<=0||!p['應收日期']||p['應收日期']>soon)return;(groups[email]||(groups[email]=[])).push(p)});return groups;
}
function bhSendPaymentReminders_(){
  var today=today_(),soon=Utilities.formatDate(new Date(Date.now()+3*864e5),'Asia/Taipei','yyyy-MM-dd'),cases={};rows_('案件').forEach(function(k){cases[k['案件ID']]=k});
  var groups=bhPaymentReminderGroups_(rows_('收款'),today,soon);
  Object.keys(groups).forEach(function(email){var list=groups[email],body=list.map(function(p){var k=cases[p['案件ID']]||{};return (p['應收日期']<today?'【逾期】':p['應收日期']===today?'【今日到期】':'【3天內到期】')+' '+(k['案名']||p['案件ID'])+'｜'+p['期別']+'｜應收日 '+p['應收日期']+'｜未收 NT$ '+bhNum(p['餘額']).toLocaleString()}).join('\n');MailApp.sendEmail(email,'蜂宅收款提醒：'+list.length+' 筆待收款',body+'\n\n蜂宅室內裝修有限公司')});
  // Preserve the existing boss notification for pending customer forms, separately from opt-in payment reminders.
  var to=settings_()['老闆Email'],pending=rows_('需求表').filter(function(r){return r['狀態']==='待處理'});if(to&&pending.length)MailApp.sendEmail(to,'蜂宅提醒：'+pending.length+' 筆新需求表','待處理：'+pending.map(function(r){return r['姓名']}).join('、')+'\n'+FRONTEND_URL);
}
