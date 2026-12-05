'use strict';
var noticeTemplatePromise;
function noticeDate(value){var match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value||''));if(!match)return false;var d=new Date(Date.UTC(+match[1],+match[2]-1,+match[3]));return d.getUTCFullYear()===+match[1]&&d.getUTCMonth()===+match[2]-1&&d.getUTCDate()===+match[3]}
function noticeDefaults(project,schedules,saved){
  var latest=(schedules||[]).filter(function(s){return s['案件ID']===project['案件ID']&&!s['已刪除']}).slice().sort(function(a,b){return Number(b['版本'])-Number(a['版本'])})[0];
  saved=saved&&typeof saved==='object'?saved:{};
  var auto=saved.auto!==false;
  return {auto:auto,start:auto?(latest&&latest['開工日']||''):String(saved.start||''),end:auto?(latest&&latest['完工日']||''):String(saved.end||''),person:typeof saved.person==='string'?saved.person:String(project['負責人']||'林晉安'),phone:typeof saved.phone==='string'?saved.phone:'0980-055-523',scheduleVersion:latest?'S'+latest['版本']:''};
}
function noticeKey(id){var scope=String(apiUrl()),hash=2166136261;for(var i=0;i<scope.length;i++)hash=Math.imul(hash^scope.charCodeAt(i),16777619);return 'beehome.notice.v1.'+(hash>>>0)+'.'+id}
function openNotice(){
  var id=S.caseId,saved;try{saved=JSON.parse(localStorage.getItem(noticeKey(id))||'null')}catch(e){}
  S.notice={caseId:id,value:noticeDefaults(kase(id),D.schedules,saved),busy:false,paint:0};S.view='notice';render();
}
function noticeRead(){
  var n=S.notice;if(!n||n.caseId!==S.caseId)return null;
  ['start','end','person','phone'].forEach(function(k){var e=document.getElementById('notice-'+k);if(e)n.value[k]=e.value.trim()});return n.value;
}
function noticeValid(v){if(!noticeDate(v.start)||!noticeDate(v.end))throw Error('請填寫完整的施工開始與結束日期');if(v.end<v.start)throw Error('施工結束日期不可早於開始日期');if(!v.person||v.person.length>30)throw Error('請填寫現場負責人，最多 30 字');if(!v.phone||v.phone.length>30)throw Error('請填寫聯絡電話，最多 30 字')}
function noticeChange(key){var v=noticeRead();if(!v)return;if(key==='start'||key==='end'){v.auto=false;document.getElementById('notice-auto').checked=false}noticePaint()}
function noticeUseSchedule(checked){
  var v=noticeRead();if(!v)return;v.auto=checked;
  if(checked){var fresh=noticeDefaults(kase(S.caseId),D.schedules,{person:v.person,phone:v.phone});v.start=fresh.start;v.end=fresh.end;v.scheduleVersion=fresh.scheduleVersion;document.getElementById('notice-start').value=v.start;document.getElementById('notice-end').value=v.end}
  noticePaint();
}
function noticeRemember(v,id){try{localStorage.setItem(noticeKey(id||S.notice.caseId),JSON.stringify({auto:v.auto,start:v.start,end:v.end,person:v.person,phone:v.phone}));return true}catch(e){return false}}
function saveNotice(){try{var v=noticeRead();noticeValid(v);toast(noticeRemember(v)?'本案公告設定已儲存':'瀏覽器無法記住設定，仍可下載公告')}catch(e){alert(e.message)}}
function vNotice(){
  var n=S.notice,k=kase(n.caseId),v=n.value;screenIsForm=true;
  $('#app').innerHTML='<div class="notice-layout"><section class="card notice-editor"><div class="card-hd"><h3>'+esc(k['案名']||'本案')+'・裝修公告</h3><button class="s" type="button" onclick="S.view=\'case\';render()">返回案件</button></div><p class="muted">A4 直式單頁，下載後可直接列印張貼。</p><label class="notice-check"><input id="notice-auto" type="checkbox"'+(v.auto?' checked':'')+' onchange="noticeUseSchedule(this.checked)">使用最新工期表日期'+(v.scheduleVersion?'（'+esc(v.scheduleVersion)+'）':'')+'</label>'+
    (!v.scheduleVersion?'<p class="notice-hint">此案件尚無工期表，請先填寫施工期間。</p>':'')+
    '<div class="grid"><div><label for="notice-start">施工開始日期</label><input id="notice-start" type="date" value="'+esc(v.start)+'" oninput="noticeChange(\'start\')"></div><div><label for="notice-end">施工結束日期</label><input id="notice-end" type="date" value="'+esc(v.end)+'" oninput="noticeChange(\'end\')"></div></div><p class="muted">直接修改日期即改用手動期間；勾選上方選項可重新帶入最新工期。</p><div><label for="notice-person">現場負責人</label><input id="notice-person" maxlength="30" value="'+esc(v.person)+'" oninput="noticeChange(\'person\')"></div><div><label for="notice-phone">聯絡電話</label><input id="notice-phone" type="tel" maxlength="30" value="'+esc(v.phone)+'" oninput="noticeChange(\'phone\')"></div><div class="row notice-actions"><button id="notice-download" type="button" class="p" onclick="downloadNotice()">下載 A4 公告 PDF</button><button type="button" class="s" onclick="saveNotice()">儲存本案公告設定</button></div><p class="muted">設定會記住在此瀏覽器，各案件分開保存。</p><p id="notice-status" class="muted" role="status">正在載入公告預覽…</p></section><section class="notice-preview" aria-label="裝修公告預覽"><canvas id="notice-canvas" role="img" aria-label="A4 裝修公告：施工期間與現場負責人預覽"></canvas></section></div>';
  noticePaint();
}
function noticeTemplate(){if(!noticeTemplatePromise)noticeTemplatePromise=new Promise(function(resolve,reject){var img=new Image();img.onload=function(){resolve(img)};img.onerror=function(){noticeTemplatePromise=null;reject(Error('公告底圖載入失敗，請重新整理後再試'))};img.src='assets/renovation-notice.png?v=1'});return noticeTemplatePromise}
function noticeDateLabel(s){return noticeDate(s)?s.split('-').map(function(v,i){return i?String(Number(v)):v}).join('/'):'____/__/__'}
function noticeFitText(ctx,text,x,y,width,height,size){ctx.fillStyle='#292929';ctx.textAlign='center';ctx.textBaseline='middle';do{ctx.font='700 '+size+'px "Microsoft JhengHei", "Noto Sans TC", sans-serif';if(ctx.measureText(text).width<=width-12)break;size--}while(size>10);ctx.fillText(text,x+width/2,y+height/2,width-12)}
function noticeDraw(canvas,img,v){
  canvas.width=2110;canvas.height=2982;var ctx=canvas.getContext('2d');ctx.scale(2,2);ctx.drawImage(img,0,0,1055,1491);
  ctx.fillStyle='#fff';ctx.fillRect(280,1052,690,89);ctx.fillRect(285,1296,690,86);
  noticeFitText(ctx,noticeDateLabel(v.start)+' – '+noticeDateLabel(v.end),285,1055,680,82,55);
  noticeFitText(ctx,(v.person||'現場負責人')+' / '+(v.phone||'聯絡電話'),290,1299,680,80,55);
}
async function noticePaint(){
  var n=S.notice;if(!n)return;var seq=++n.paint,canvas=document.getElementById('notice-canvas'),v=Object.assign({},n.value);
  try{var img=await noticeTemplate();if(S.notice!==n||n.paint!==seq||S.view!=='notice')return;noticeDraw(canvas,img,v);var status=document.getElementById('notice-status');if(status)status.textContent='預覽已更新・A4 直式'}catch(e){var status=document.getElementById('notice-status');if(status)status.textContent=e.message}
}
// A single JPEG image on a fixed A4 media box; all stream lengths and offsets are byte counts.
function noticePdfBytes(jpeg,width,height){
  var chunks=[],length=0,offsets=[0];function add(data){if(typeof data==='string')data=new TextEncoder().encode(data);chunks.push(data);length+=data.length}function obj(i,body){offsets[i]=length;add(i+' 0 obj\n');add(body);add('\nendobj\n')}
  add('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.2756 841.8898] /Resources << /XObject << /Poster 4 0 R >> >> /Contents 5 0 R >>');
  offsets[4]=length;add('4 0 obj\n<< /Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n');add(jpeg);add('\nendstream\nendobj\n');
  var content='q\n595.2756 0 0 841.8898 0 0 cm\n/Poster Do\nQ\n';obj(5,'<< /Length '+new TextEncoder().encode(content).length+' >>\nstream\n'+content+'endstream');var xref=length;add('xref\n0 6\n0000000000 65535 f \n');for(var i=1;i<=5;i++)add(String(offsets[i]).padStart(10,'0')+' 00000 n \n');add('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');var result=new Uint8Array(length),at=0;chunks.forEach(function(c){result.set(c,at);at+=c.length});return result;
}
async function downloadNotice(){
  var n=S.notice;if(!n||n.busy)return;var button=document.getElementById('notice-download'),value=noticeRead();try{noticeValid(value)}catch(e){return alert(e.message)}
  n.busy=true;button.disabled=true;button.textContent='正在製作 PDF…';var snapshot=Object.assign({},value),project=kase(n.caseId);
  try{var img=await noticeTemplate();if(document.fonts&&document.fonts.ready)await document.fonts.ready;var canvas=document.createElement('canvas');noticeDraw(canvas,img,snapshot);var blob=await new Promise(function(resolve){canvas.toBlob(resolve,'image/jpeg',0.96)});if(!blob)throw Error('無法產生公告圖片，請再試一次');var pdf=noticePdfBytes(new Uint8Array(await blob.arrayBuffer()),canvas.width,canvas.height),url=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'})),a=document.createElement('a');a.href=url;a.download=String(project['案名']||n.caseId).replace(/[\\/:*?"<>|]/g,'_')+'_裝修公告_A4.pdf';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url)},60000);noticeRemember(snapshot,n.caseId);toast('裝修公告 PDF 已下載')}
  catch(e){alert(e.message||'公告下載失敗，請再試一次')}
  finally{n.busy=false;button.disabled=false;button.textContent='下載 A4 公告 PDF'}
}
