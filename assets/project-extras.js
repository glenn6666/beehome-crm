'use strict';
function extraClone(x){return JSON.parse(JSON.stringify(x))}
function extraId(){return 'r-'+crypto.randomUUID()}
function extraScope(){return apiUrl()+'\n'+localStorage.getItem(K_TOK)}
function extraState(id){
  var scope=extraScope();
  if(!S.extras||S.extras.caseId!==id||S.extras.scope!==scope)S.extras={caseId:id,scope:scope,revision:0,data:null,pending:null,error:'',dirty:false,saving:false,uploading:false};
  return S.extras;
}
function extraLoad(id,force){
  var x=extraState(id);if(x.pending)return x.pending;if(x.data&&!force)return Promise.resolve(x);
  if(x.dirty&&!confirm('重新讀取會捨棄尚未儲存的成本與材料修改，確定繼續？'))return Promise.resolve(x);
  x.error='';x.pending=callApi('getProjectExtras',[id],true).then(function(r){
    if(extraScope()!==x.scope||S.extras!==x)return x;
    if(!r||!r.data||!Array.isArray(r.data.costs)||!Array.isArray(r.data.materials)||!Number.isInteger(r.revision))throw Error('成本與材料資料格式不完整');
    x.data=extraClone(r.data);x.revision=r.revision;x.updatedAt=r.updatedAt||'';x.dirty=false;x.requestId=null;x.selectedCosts=[];
    return x;
  }).catch(function(e){x.error=e.message||String(e);throw e}).finally(function(){x.pending=null});return x.pending;
}
function extraCostAmount(c){return Math.round((Number(c.qty)*Number(c.unitCost)+1e-9)*100)/100}
function extraPaid(c){return Math.round(c.payments.reduce(function(n,p){return n+Number(p.amount)},0)*100)/100}
function extraTotals(costs){return costs.reduce(function(t,c){var a=extraCostAmount(c),p=extraPaid(c);t.cost+=a;t.paid+=p;t.due+=a-p;return t},{cost:0,paid:0,due:0})}
function extraMoney(n){return Number(n).toLocaleString('en-US',{minimumFractionDigits:0,maximumFractionDigits:2})}
function extraDirty(){var x=extraState(S.caseId);x.dirty=true;x.requestId=null}
function extraBusy(){var x=extraState(S.caseId);return x.saving||x.uploading}
function extraLeave(){var x=extraState(S.caseId);if(extraBusy())return toast('處理中，請稍候');if(S.extraForm||x.dirty){if(!confirm('返回案件？尚未儲存的成本與材料修改將捨棄。'))return;x.data=null;x.dirty=false;S.extraForm=null}S.view='case';render()}
function openExtras(tab){
  S.extraTab=tab||'costs';S.extraForm=null;S.view='extras';render();
  var id=S.caseId;extraLoad(id).catch(function(){}).finally(function(){if(S.view==='extras'&&S.caseId===id)vExtras()});
}
function extraTab(tab){if(extraBusy())return;if(S.extraForm&&!confirm('切換分頁會捨棄目前表單，確定繼續？'))return;S.extraForm=null;S.extraTab=tab;vExtras()}
function extraField(key,label,value,type,options){
  var input=type==='suggest'?'<input data-extra="'+key+'" id="ex-'+key+'" list="extra-'+key+'-options" maxlength="100" placeholder="選擇或自行輸入工程類別" value="'+esc(value||'')+'"><datalist id="extra-'+key+'-options">'+options.map(function(o){return '<option value="'+esc(o)+'"></option>'}).join('')+'</datalist>':options?'<select data-extra="'+key+'" id="ex-'+key+'">'+options.map(function(o){return '<option value="'+esc(o)+'"'+(o===value?' selected':'')+'>'+esc(o)+'</option>'}).join('')+'</select>':type==='textarea'?'<textarea data-extra="'+key+'" id="ex-'+key+'">'+esc(value||'')+'</textarea>':'<input data-extra="'+key+'" id="ex-'+key+'" type="'+(type||'text')+'"'+(type==='number'?' min="0" step="any"':'')+' value="'+esc(value==null?'':value)+'">';
  return '<div class="kv"><label for="ex-'+key+'">'+label+'</label>'+input+'</div>';
}
function extraFormValues(){var o={};document.querySelectorAll('[data-extra]').forEach(function(e){o[e.dataset.extra]=e.value});return o}
function extraPhotoField(v,isCost){
  return '<div class="kv"><label for="extraImage">'+(isCost?'成本照片／單據（選填）':'材料照片')+'（JPG、PNG、WebP，最多 15 MB）</label><input id="extraImage" type="file" accept="image/jpeg,image/png,image/webp" onchange="extraUpload(this.files)"><p class="muted">'+(isCost?'每筆成本可附一張照片，自動縮圖後隨案件儲存，僅供後台查閱。':'自動縮圖後隨案件儲存，報價單會列出這張照片。')+'</p><div id="extraImagePreview">'+(v.image?'<img class="extra-upload-preview" src="'+esc(v.image)+'" alt="目前'+(isCost?'成本':'材料')+'照片">':'尚未選擇圖片')+'</div><button type="button" class="s" onclick="extraClearPhoto()">移除照片</button></div>';
}
function extraClearPhoto(){if(extraBusy()||!S.extraForm)return;Object.assign(S.extraForm.value,extraFormValues());S.extraForm.value.image='';vExtras()}
function extraViewPhoto(id){
  var c=extraState(S.caseId).data.costs.find(function(c){return c.id===id});if(!c||!c.image)return;
  var d=document.createElement('dialog');d.className='extra-photo-dialog';d.setAttribute('aria-label','成本照片：'+c.item);d.innerHTML='<div><b>'+esc(c.item)+'・成本照片</b><button type="button" class="s" autofocus>關閉</button></div><img src="'+esc(c.image)+'" alt="'+esc(c.item)+'成本照片">';
  d.querySelector('button').onclick=function(){d.close()};d.addEventListener('close',function(){d.remove()},{once:true});document.body.appendChild(d);d.showModal();
}
function extraCostPhoto(c){return c.image?'<button type="button" class="extra-cost-photo" onclick="extraViewPhoto(\''+c.id+'\')" aria-label="查看'+esc(c.item)+'成本照片"><img src="'+esc(c.image)+'" alt="'+esc(c.item)+'成本照片"><span>查看照片</span></button>':''}
function extraCats(){var q=latestTradeQuote(D,S.caseId),ls=q&&(S.quoteCache||{})[q['報價ID']]||[];return tradeCats(ls).concat(extraState(S.caseId).data.costs.map(function(c){return c.trade}),extraState(S.caseId).data.materials.map(function(m){return m.trade})).filter(function(v,i,a){return v&&a.indexOf(v)===i})}
function extraStart(kind,id){if(extraBusy())return;var x=extraState(S.caseId),list=kind==='material'?x.data.materials:x.data.costs,r=list.find(function(r){return r.id===id});S.extraForm={kind:kind,id:id||'',value:extraClone(r||{})};vExtras();var form=document.getElementById('extraForm');if(form)form.scrollIntoView({block:'start',behavior:'smooth'})}
function extraFormHtml(){
  var f=S.extraForm;if(!f)return '';var v=f.value,kind=f.kind,h='<div class="card extra-form" id="extraForm"><h3>'+(kind==='payment'?'新增已匯款紀錄':kind==='material'?(f.id?'修改材料':'新增材料圖片'):(f.id?'修改成本':'新增成本'))+'</h3><div class="grid">';
  if(kind==='payment'){
    var c=extraState(S.caseId).data.costs.find(function(c){return c.id===f.id});
    h+='<div class="kv"><label>成本項目</label><div>'+esc(c.trade+'／'+c.item+'／'+c.supplier)+'</div><p>尚未付款 NT$ '+extraMoney(extraCostAmount(c)-extraPaid(c))+'</p></div>';
    h+=extraField('date','匯款日期',D.today,'date')+extraField('amount','本次已匯金額（NT$）','','number')+extraField('method','付款方式','匯款','text',['匯款','現金','其他'])+extraField('reference','交易末五碼／憑證編號','')+extraField('note','匯款備註','','textarea');
  }else{
    h+=extraField('trade','工程類別',v.trade||'','suggest',extraCats())+extraField('item',kind==='material'?'報價項目／材料名稱':'成本項目',v.item);
    if(kind==='cost')h+=extraField('supplier','廠商／收款對象',v.supplier)+extraField('date','成本日期',v.date||D.today,'date')+extraField('qty','數量',v.qty==null?1:v.qty,'number')+extraField('unit','單位',v.unit||'式')+extraField('unitCost','成本單價（NT$）',v.unitCost,'number')+extraField('note','內部備註',v.note,'textarea');
    else h+=extraField('brand','品牌',v.brand)+extraField('model','型號／規格',v.model)+extraField('color','色號／表面處理',v.color)+extraField('status','確認狀態',v.status||'待確認','text',['待確認','已確認'])+extraField('confirmedDate','確認日期（已確認時必填）',v.confirmedDate||'','date')+extraField('note','客戶可見說明',v.note,'textarea');
    h+=extraPhotoField(v,kind==='cost');
  }
  return h+'</div><div class="row acts"><button type="button" class="p" onclick="extraApply()"'+(extraBusy()?' disabled':'')+'>加入待儲存資料</button><button type="button" class="s" onclick="if(!extraBusy()){S.extraForm=null;vExtras()}">取消</button></div></div>';
}
function extraValidDate(s){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s}
function extraNumber(s,positive){var n=Number(String(s).replace(/,/g,''));if(String(s).trim()===''||!Number.isFinite(n)||n<0||(positive&&n===0)||n>1e10)throw Error('請填寫有效的數量或金額');return n}
function extraApply(){
  if(extraBusy())return toast('處理中，請稍候');var x=extraState(S.caseId),f=S.extraForm;if(!f)return;
  try{
    var v=extraFormValues(),r;
    if(f.kind==='payment'){
      r=x.data.costs.find(function(c){return c.id===f.id});var amount=extraNumber(v.amount,true);
      if(!extraValidDate(v.date))throw Error('請填有效的匯款日期');
      if(Math.round((extraPaid(r)+amount)*100)>Math.round(extraCostAmount(r)*100))throw Error('已匯金額不可超過此筆成本');
      r.payments.push({id:extraId(),date:v.date,amount:amount,method:v.method,reference:v.reference.trim(),note:v.note.trim()});
    }else{
      v.trade=v.trade.trim();if(!v.trade||!v.item.trim())throw Error('請填寫工程及項目名稱');
      if(f.kind==='cost'){
        if(!extraValidDate(v.date))throw Error('請填有效的成本日期');
        r={id:f.id||extraId(),trade:v.trade,item:v.item.trim(),supplier:v.supplier.trim(),date:v.date,qty:extraNumber(v.qty,true),unit:v.unit.trim(),unitCost:extraNumber(v.unitCost,false),note:v.note.trim(),payments:f.value.payments||[]};
        if(f.value.image)r.image=f.value.image;
        if(extraCostAmount(r)>1e10||Math.round(extraPaid(r)*100)>Math.round(extraCostAmount(r)*100))throw Error('成本金額不可低於已匯金額');
      }else{
        if(!f.value.image)throw Error('請先上傳材料圖片');
        if(v.status==='已確認'&&!extraValidDate(v.confirmedDate)||v.confirmedDate&&!extraValidDate(v.confirmedDate))throw Error('請填有效的確認日期');
        r={id:f.id||extraId(),trade:v.trade,item:v.item.trim(),brand:v.brand.trim(),model:v.model.trim(),color:v.color.trim(),status:v.status,confirmedDate:v.confirmedDate,note:v.note.trim(),image:f.value.image};
      }
      var list=f.kind==='cost'?x.data.costs:x.data.materials,i=list.findIndex(function(a){return a.id===f.id});if(i<0)list.push(r);else list[i]=r;
    }
    extraDirty();S.extraForm=null;vExtras();
  }catch(e){alert(e.message||e)}
}
function extraSelectedCosts(){
  var x=extraState(S.caseId),ids=x.selectedCosts||[];
  x.selectedCosts=x.data?x.data.costs.filter(function(c){return ids.includes(c.id)}).map(function(c){return c.id}):[];
  return x.selectedCosts;
}
function extraSelectCost(id,checked){
  if(extraBusy())return;var x=extraState(S.caseId),ids=extraSelectedCosts();
  if(!x.data.costs.some(function(c){return c.id===id}))return;
  x.selectedCosts=checked?ids.filter(function(v){return v!==id}).concat(id):ids.filter(function(v){return v!==id});extraSelectionControls();
}
function extraSelectAllCosts(checked){
  if(extraBusy())return;var x=extraState(S.caseId);x.selectedCosts=checked?x.data.costs.map(function(c){return c.id}):[];extraSelectionControls();
}
function extraSelectionControls(){
  var x=extraState(S.caseId),ids=extraSelectedCosts(),all=document.getElementById('extraCostAll'),count=document.getElementById('extraCostSelected'),remove=document.getElementById('extraCostRemoveSelected');
  if(all){all.checked=!!ids.length&&ids.length===x.data.costs.length;all.indeterminate=!!ids.length&&ids.length<x.data.costs.length;all.disabled=extraBusy()}
  if(count)count.textContent='已勾選 '+ids.length+' / '+x.data.costs.length+' 筆';
  if(remove)remove.disabled=extraBusy()||!ids.length;
  document.querySelectorAll('[data-cost-select]').forEach(function(e){e.checked=ids.includes(e.dataset.costSelect);e.disabled=extraBusy()});
}
function extraRemoveSelectedCosts(){
  if(extraBusy())return;var x=extraState(S.caseId),ids=extraSelectedCosts();if(!ids.length)return;
  if(S.extraForm)return alert('請先完成或取消目前表單，再移除所選成本');
  var selected=x.data.costs.filter(function(c){return ids.includes(c.id)}),payments=selected.reduce(function(n,c){return n+c.payments.length},0);
  if(!confirm('移除所選 '+selected.length+' 筆成本（NT$ '+extraMoney(extraTotals(selected).cost)+'）'+(payments?'，以及其下 '+payments+' 筆已匯款紀錄':'')+'？\n儲存到雲端後才會生效；尚未儲存前可用「重新讀取」取消。'))return;
  x.data.costs=x.data.costs.filter(function(c){return !ids.includes(c.id)});x.selectedCosts=[];extraDirty();vExtras();toast('已移除 '+selected.length+' 筆，請儲存到雲端');
}
function extraRemove(kind,id,pid){
  if(extraBusy())return;if(!confirm('移除此筆'+(pid?'匯款紀錄':kind==='cost'?'成本及其匯款紀錄':'材料圖片')+'？儲存後才會更新雲端。'))return;
  var x=extraState(S.caseId),list=kind==='cost'?x.data.costs:x.data.materials;
  if(pid){var c=list.find(function(c){return c.id===id});c.payments=c.payments.filter(function(p){return p.id!==pid})}else x.data[kind==='cost'?'costs':'materials']=list.filter(function(r){return r.id!==id});
  extraDirty();vExtras();
}
async function extraSave(){
  var x=extraState(S.caseId);if(extraBusy()||!x.data)return;if(S.extraForm)return alert('請先完成或取消目前表單');if(!x.dirty)return toast('目前沒有未儲存的修改');
  x.saving=true;x.error='';x.requestId=x.requestId||extraId();vExtras();
  try{
    var r=await callApi('saveProjectExtras',[x.caseId,x.revision,x.requestId,x.data],true);
    if(S.extras!==x||extraScope()!==x.scope)return;
    x.data=extraClone(r.data);x.revision=r.revision;x.updatedAt=r.updatedAt;x.dirty=false;x.requestId=null;toast('成本與材料已儲存到雲端');
  }catch(e){x.error=(e.message||String(e))+'；目前輸入仍保留，可重試或下載備份。'}finally{x.saving=false;if(S.view==='extras')vExtras()}
}
function extraDownload(){var x=extraState(S.caseId);if(!x.data)return;var blob=new Blob([JSON.stringify({caseId:x.caseId,revision:x.revision,data:x.data},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='工程成本與材料-'+x.caseId+'.json';a.click();setTimeout(function(){URL.revokeObjectURL(url)},1000)}
async function extraUpload(files){
  var f=files&&files[0],x=extraState(S.caseId),form=S.extraForm;if(!f||!form||extraBusy())return;
  // Preserve all typed metadata when the asynchronous image finishes.
  Object.assign(form.value,extraFormValues());
  if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>15*1024*1024)return alert('請選擇 15 MB 以內的 JPG、PNG 或 WebP 圖片');
  x.uploading=true;var box=document.getElementById('extraImagePreview');box.textContent='正在處理照片…';
  var url=URL.createObjectURL(f);
  try{
    var img=await new Promise(function(resolve,reject){var i=new Image();i.onload=function(){resolve(i)};i.onerror=function(){reject(Error('圖片無法讀取，請換一張圖片'))};i.src=url});
    var scale=Math.min(1,1000/Math.max(img.naturalWidth,img.naturalHeight)),cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(img.naturalWidth*scale));cv.height=Math.max(1,Math.round(img.naturalHeight*scale));
    var ct=cv.getContext('2d');ct.fillStyle='#fff';ct.fillRect(0,0,cv.width,cv.height);ct.drawImage(img,0,0,cv.width,cv.height);var result=cv.toDataURL('image/jpeg',.8);
    for(var quality=.7;result.length>280000&&quality>=.3;quality-=.1)result=cv.toDataURL('image/jpeg',quality);
    if(result.length>280000)throw Error('圖片細節過多，請裁切後重新上傳');
    if(S.extraForm!==form||S.extras!==x||extraScope()!==x.scope)return;form.value.image=result;
    box.innerHTML='<img class="extra-upload-preview" src="'+esc(result)+'" alt="上傳的'+(form.kind==='cost'?'成本':'材料')+'照片">';
  }catch(e){box.textContent=e.message||String(e)}finally{URL.revokeObjectURL(url);x.uploading=false}
}
function vExtras(){
  screenIsForm=true;var x=extraState(S.caseId),k=kase(S.caseId),h='<div class="card"><div class="card-hd"><h3>'+esc(k['案名']||S.caseId)+'・成本與材料</h3><div class="acts"><button class="s" onclick="extraLeave()">返回案件</button></div></div><div class="row"><button class="'+(S.extraTab==='costs'?'p':'s')+'" onclick="extraTab(\'costs\')">成本／已匯款</button><button class="'+(S.extraTab==='materials'?'p':'s')+'" onclick="extraTab(\'materials\')">材料圖片確認</button></div></div>';
  if(!x.data){h+='<div class="card" role="status">'+(x.error?esc(x.error)+'<p>後端需要支援成本與材料功能，請確認 Apps Script 已更新。</p><button class="s" onclick="openExtras(S.extraTab)">重新讀取</button>':'正在讀取成本與材料…')+'</div>';$('#app').innerHTML=h;return}
  h+='<div class="card extra-status"><div role="status">'+(x.saving?'正在儲存到雲端…':x.uploading?'正在處理圖片…':x.dirty?'尚有未儲存修改':'已儲存到雲端')+(x.updatedAt?' <small>上次儲存：'+esc(x.updatedAt)+'</small>':'')+'</div><div class="row"><button class="p" onclick="extraSave()"'+(extraBusy()||!x.dirty?' disabled':'')+'>儲存到雲端</button><button class="s" onclick="extraDownload()">下載備份</button><button class="s" onclick="extraReload()"'+(extraBusy()?' disabled':'')+'>重新讀取</button></div>'+(x.error?'<p class="bad" role="alert">'+esc(x.error)+'</p>':'')+'</div>';
  if(S.extraTab==='costs'){
    var t=extraTotals(x.data.costs),q=latestTradeQuote(D,S.caseId),ls=q&&(S.quoteCache||{})[q['報價ID']],estimate=ls?bhCalcQuote(ls.map(function(l){return{category:l['工程類別'],qty:l['換算數量'],cost:l['成本價'],price:l['報價單價']}}),0):null,contract=bhNum(k['合約總價']);
    h+='<div class="extra-metrics">'+[['預估成本（報價明細）',estimate?'NT$ '+extraMoney(estimate.cost)+(estimate.missingCost?'（尚有缺成本項目）':''):'報價明細尚未載入'],['實際成本','NT$ '+extraMoney(t.cost)],['已匯成本','NT$ '+extraMoney(t.paid)],['未付成本','NT$ '+extraMoney(t.due)]].map(function(m){return '<div class="card"><span>'+m[0]+'</span><strong>'+m[1]+'</strong></div>'}).join('')+'</div>';
    h+='<p class="muted">實際成本＝數量 × 成本單價；已匯款只扣抵未付，不重複計入成本。'+(contract?'合約總價減實際成本：NT$ '+extraMoney(contract-t.cost)+'（依目前已登錄成本估算）。':'')+'</p><div class="card"><div class="card-hd"><h3>廠商成本明細</h3><button class="p" onclick="extraStart(\'cost\')"'+(extraBusy()?' disabled':'')+'>＋新增成本</button></div>';
    var selectedCosts=extraSelectedCosts();
    h+=x.data.costs.length?'<div class="extra-cost-bulk"><label><input type="checkbox" id="extraCostAll" onchange="extraSelectAllCosts(this.checked)">全選成本</label><span id="extraCostSelected" role="status"></span><button type="button" class="s extra-remove-selected" id="extraCostRemoveSelected" onclick="extraRemoveSelectedCosts()">移除所選</button><span class="muted">移除後請按「儲存到雲端」</span></div><div class="scroll"><table><thead><tr><th class="extra-cost-check">勾選</th><th>工程／項目</th><th>廠商／日期</th><th>數量 × 單價</th><th>實際成本</th><th>已匯</th><th>未付</th><th>操作</th></tr></thead><tbody>'+x.data.costs.map(function(c){return '<tr><td class="extra-cost-check"><input type="checkbox" data-cost-select="'+esc(c.id)+'" aria-label="選取成本：'+esc(c.trade+'／'+c.item)+'" onchange="extraSelectCost(this.dataset.costSelect,this.checked)"'+(selectedCosts.includes(c.id)?' checked':'')+'></td><td>'+esc(c.trade)+'<br><b>'+esc(c.item)+'</b>'+extraCostPhoto(c)+'</td><td>'+esc(c.supplier)+'<br>'+esc(c.date)+'</td><td>'+extraMoney(c.qty)+' '+esc(c.unit)+' × '+extraMoney(c.unitCost)+'</td><td>'+extraMoney(extraCostAmount(c))+'</td><td>'+extraMoney(extraPaid(c))+'</td><td>'+extraMoney(extraCostAmount(c)-extraPaid(c))+'</td><td><div class="extra-actions"><button class="s" onclick="extraStart(\'cost\',\''+c.id+'\')">修改</button><button class="p" onclick="extraStart(\'payment\',\''+c.id+'\')">＋已匯款</button><button class="s" onclick="extraRemove(\'cost\',\''+c.id+'\')">移除</button></div></td></tr>'}).join('')+'</tbody></table></div>':'<p class="muted">尚未登錄成本。新增廠商支出後，即可記錄分次匯款。</p>';
    h+='</div><div class="card"><h3>已匯款紀錄</h3><div class="scroll"><table><tr><th>日期</th><th>工程／成本項目</th><th>收款廠商</th><th>金額</th><th>方式／憑證</th><th>備註</th><th></th></tr>'+x.data.costs.map(function(c){return c.payments.map(function(p){return '<tr><td>'+esc(p.date)+'</td><td>'+esc(c.trade+'／'+c.item)+'</td><td>'+esc(c.supplier)+'</td><td>'+extraMoney(p.amount)+'</td><td>'+esc(p.method)+'<br>'+esc(p.reference)+'</td><td>'+esc(p.note)+'</td><td><button class="s" onclick="extraRemove(\'cost\',\''+c.id+'\',\''+p.id+'\')">移除</button></td></tr>'}).join('')}).join('')+'</table></div><p class="muted">這裡只登錄已完成的付款，不會執行銀行匯款。</p></div>';
  }else{
    h+='<div class="card"><div class="card-hd"><h3>材料圖片確認</h3><button class="p" onclick="extraStart(\'material\')"'+(extraBusy()?' disabled':'')+'>＋新增材料圖片</button></div><p class="muted">依工程選擇材料、品牌、型號與色號。客戶報價單可附上目前選材圖片；歷史報價也使用此案件目前的選材資料。</p><div class="extra-material-grid">'+x.data.materials.map(function(m){return '<article class="extra-material"><img src="'+esc(m.image)+'" alt="'+esc(m.item)+'"><div><span class="tag">'+esc(m.trade)+'／'+esc(m.status)+'</span><h4>'+esc(m.item)+'</h4><p>'+esc([m.brand,m.model,m.color].filter(Boolean).join('／'))+'</p>'+(m.confirmedDate?'<p>確認日期：'+esc(m.confirmedDate)+'</p>':'')+'<p>'+esc(m.note)+'</p><div class="row"><button class="s" onclick="extraStart(\'material\',\''+m.id+'\')">修改</button><button class="s" onclick="extraRemove(\'material\',\''+m.id+'\')">移除</button></div></div></article>'}).join('')+'</div>'+(x.data.materials.length?'':'<p class="muted">尚未加入材料圖片。可上傳板材、磁磚、五金或設備照片。</p>')+'</div>';
  }
  h+=extraFormHtml();$('#app').innerHTML=h;if(S.extraTab==='costs')extraSelectionControls();
}
function extraReload(){if(extraBusy())return;var id=S.caseId;if(S.extraForm&&!confirm('重新讀取會捨棄目前表單，確定繼續？'))return;S.extraForm=null;extraLoad(id,true).catch(function(){}).finally(function(){if(S.view==='extras'&&S.caseId===id)vExtras()})}
function extraCaseButtons(){return '<button class="s" onclick="openExtras(\'costs\')">成本／已匯款</button><button class="s" onclick="openExtras(\'materials\')">材料圖片確認</button>'}
function extraPrintControls(){return '<label class="extra-print-option"><input type="checkbox" id="includeMaterials"'+(S.printMaterials!==false?' checked':'')+' onchange="S.printMaterials=this.checked;extraRenderPrint()">附上目前選材圖片</label>'}
function extraMaterialPrintHtml(materials,trade,trades){
  var selected=materials.filter(function(m){return trades?trades.has(m.trade):!trade||m.trade===trade});if(!selected.length)return '';
  return '<section class="quote-materials"><h3>材料圖片確認附件</h3><p>本附件為案件目前選材，對應上列工程項目；圖片色澤以實品樣本為準。</p><div class="quote-material-grid">'+selected.map(function(m,i){return '<figure><img src="'+esc(m.image)+'" alt="'+esc(m.item)+'"><figcaption><b>'+(i+1)+'. '+esc(m.trade)+'／'+esc(m.item)+'</b><div>'+esc([m.brand,m.model,m.color].filter(Boolean).join('／'))+'</div><div>確認狀態：'+esc(m.status)+(m.confirmedDate?'　日期：'+esc(m.confirmedDate):'')+'</div><p>'+esc(quotePublicSpec(m.note))+'</p></figcaption></figure>'}).join('')+'</div><div class="material-sign">業主選材確認：________________　日期：________________</div></section>';
}
function extraRenderPrint(){
  var box=document.getElementById('quoteMaterialAttachment'),status=document.getElementById('quoteMaterialStatus');if(!box||!status)return;
  if(S.printMaterials===false){box.innerHTML='';status.textContent='本次不附材料圖片';return}
  var id=S.caseId,trade=S.printTrade,trades=S.printTrades,view=S.view;status.textContent='正在讀取材料圖片…';
  return extraLoad(id).then(function(x){if(S.view!==view||view!=='print'||S.caseId!==id||S.printTrades!==trades||S.printTrade!==trade||S.printMaterials===false)return;
    var publicMaterials=x.data.materials;box.innerHTML=extraMaterialPrintHtml(publicMaterials,trade,trades);status.textContent=x.dirty?'附件含此分頁尚未儲存的選材，請先返回案件儲存。':box.innerHTML?'已附上此案件目前選材圖片':'此工程尚未設定材料圖片';
  }).catch(function(e){if(S.view==='print'&&S.caseId===id)status.textContent='材料圖片讀取失敗：'+(e.message||e)+'。可重試，或取消附圖後列印。'});
}
async function extraPrint(){
  if(S.printingExtras)return;var id=S.caseId,quote=S.qid,trade=S.printTrade,trades=S.printTrades;S.printingExtras=true;
  try{
    if(S.printMaterials!==false){var x=await extraLoad(S.caseId);if(x.dirty)throw Error('材料尚未儲存，請先到材料圖片確認頁儲存到雲端');await extraRenderPrint();}
    var images=Array.from(document.querySelectorAll('.qdoc img'));
    await Promise.all(images.map(function(img){if(img.complete)return img.naturalWidth?Promise.resolve():Promise.reject(Error('報價圖片載入失敗'));return new Promise(function(resolve,reject){var timer=setTimeout(function(){reject(Error('圖片載入逾時，請重試'))},15000);img.addEventListener('load',function(){clearTimeout(timer);resolve()},{once:true});img.addEventListener('error',function(){clearTimeout(timer);reject(Error('圖片載入失敗，請重試'))},{once:true})})}));
    if(S.view==='print'&&S.caseId===id&&S.qid===quote&&S.printTrade===trade&&S.printTrades===trades)window.print();
  }catch(e){alert(e.message||e)}finally{S.printingExtras=false}
}
window.addEventListener('beforeunload',function(e){var x=S.extras;if(x&&x.scope===extraScope()&&(x.dirty||x.saving||x.uploading||S.extraForm)){e.preventDefault();e.returnValue=''}});
