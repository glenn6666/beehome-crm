const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {data,lines}=require('./quote-fixture.cjs');
const clone=x=>JSON.parse(JSON.stringify(x));
const image='data:image/jpeg;base64,'+Buffer.from('fixture').toString('base64');
const record={costs:[{id:'cost-1',trade:'木作工程',item:'櫃體',supplier:'測試廠商',date:'2026-11-30',qty:2,unit:'組',unitCost:10000,note:'內部成本計算',payments:[{id:'pay-1',date:'2026-11-30',amount:5000,method:'匯款',reference:'12345',note:'訂金'}]}],materials:[{id:'material-1',trade:'木作工程',item:'櫃體',brand:'樣本品牌',model:'A-01',color:'淺橡木',status:'已確認',confirmedDate:'2026-11-30',note:'木紋方向直向；成本800',image}]};
// Spreadsheet implementation runs the real backend, including commit ordering and locks.
let tables={},locked=false,failIndex=false,reads=[];
function sheet(name){const rows=[];return {rows,getLastRow:()=>rows.length,getMaxRows:()=>10000,setFrozenRows(){},insertRowsAfter(){},appendRow(r){if(failIndex&&name==='工程附加索引')throw Error('simulated commit failure');rows.push(clone(r))},getRange(row,col,n,m){return {getValues(){reads.push({name,row,col,n,m});return Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>(rows[row-1+i]||[])[col-1+j]??''))},setValues(values){values.forEach((r,i)=>{rows[row-1+i]=rows[row-1+i]||[];r.forEach((v,j)=>rows[row-1+i][col-1+j]=v)})},createTextFinder(text){return {matchEntireCell(){return this},findNext(){const i=rows.findIndex((r,i)=>i>=row-1&&i<row-1+n&&r[col-1]===text);return i<0?null:{getRow:()=>i+1}}}}}}}}
const backend={console,Utilities:{getUuid:()=>crypto.randomUUID(),formatDate:()=> '2026-11-30 12:00:00'},rows_:()=>[{'案件ID':'CASE-A'},{'案件ID':'CASE-B'}],SpreadsheetApp:{getActive:()=>({getSheetByName:n=>tables[n],insertSheet:n=>tables[n]=sheet(n)}),flush(){}},LockService:{getScriptLock:()=>({waitLock(){assert(!locked);locked=true},releaseLock(){locked=false}})}};
vm.createContext(backend);vm.runInContext(fs.readFileSync(__dirname+'/../backend/ProjectExtras.gs','utf8'),backend);
assert.equal(backend.getProjectExtras('CASE-A').revision,0);
assert.throws(()=>backend.getProjectExtras('unknown'),/案件不存在/);
let r=backend.saveProjectExtras('CASE-A',0,'request-first-1',record);assert.equal(r.revision,1);assert(!locked);
assert.deepEqual(clone(backend.getProjectExtras('CASE-A').data),record);
assert.equal(backend.getProjectExtras('CASE-B').data.costs.length,0,'case data must be isolated');
assert.equal(backend.saveProjectExtras('CASE-A',0,'request-first-1',record).revision,1,'retry same request must not duplicate a payment');
assert.throws(()=>backend.saveProjectExtras('CASE-A',0,'request-conflict',record),/CONFLICT/);assert(!locked);
let bad=clone(record);bad.costs[0].payments[0].amount=20001;assert.throws(()=>backend.saveProjectExtras('CASE-A',1,'request-overpaid',bad),/已匯金額/);
bad=clone(record);bad.costs[0].qty=-1;assert.throws(()=>backend.saveProjectExtras('CASE-A',1,'request-negative',bad),/格式/);
bad=clone(record);bad.materials[0].image='javascript:alert(1)';assert.throws(()=>backend.saveProjectExtras('CASE-A',1,'request-bad-image',bad),/圖片格式/);
bad=clone(record);bad.materials[0].confirmedDate='2026-02-30';assert.throws(()=>backend.saveProjectExtras('CASE-A',1,'request-bad-date',bad),/日期格式/);
bad=clone(record);bad.costs.push(clone(bad.costs[0]));assert.throws(()=>backend.saveProjectExtras('CASE-A',1,'request-duplicate',bad),/編號重複/);
let withPhoto=clone(record);withPhoto.costs[0].image=image;withPhoto.costs[0].trade='自訂押金費用';
assert.deepEqual(clone(backend.bhExtraValidate_(withPhoto)),withPhoto,'cost photo and custom trade survive backend validation');
bad=clone(withPhoto);bad.costs[0].image='data:image/svg+xml;base64,PHN2Zz4=';assert.throws(()=>backend.bhExtraValidate_(bad),/圖片格式/);
let large=clone(record);large.materials[0].image='data:image/jpeg;base64,'+'A'.repeat(90000);r=backend.saveProjectExtras('CASE-A',1,'request-large-image',large);assert.equal(r.revision,2);assert.deepEqual(clone(backend.getProjectExtras('CASE-A').data),large);
assert(tables['工程附加資料'].rows.slice(1).every(r=>r[2].startsWith('~')&&r[2].length<=35001));
failIndex=true;assert.throws(()=>backend.saveProjectExtras('CASE-A',2,'request-failed-commit',record),/commit failure/);failIndex=false;assert.equal(backend.getProjectExtras('CASE-A').revision,2);assert(!locked,'lock releases after failure');
vm.runInContext(fs.readFileSync(__dirname+'/../backend/TradeVisibility.gs','utf8'),backend);
assert.deepEqual(clone(backend.getTradeVisibility('CASE-A')),[]);
assert.deepEqual(clone(backend.setTradeHidden('CASE-A','木作工程',true)),['木作工程']);
assert.deepEqual(clone(backend.setTradeHidden('CASE-A','木作工程',true)),['木作工程'],'hide retry does not duplicate');
assert.deepEqual(clone(backend.getTradeVisibility('CASE-B')),[],'visibility is isolated per case');
assert.deepEqual(clone(backend.setTradeHidden('CASE-A','木作工程',false)),[],'unhide restores visibility');assert(!locked);
assert.throws(()=>backend.setTradeHidden('unknown','木作工程',true),/案件不存在/);
// Frontend exercises real async load/save and print isolation with a fake API.
const elements=new Map();function el(){return {value:'',innerHTML:'',textContent:'',style:{},classList:{toggle(){}},querySelectorAll(){return []},setAttribute(){},scrollIntoView(){}}}
let token='fixture-token',calls=0,fail=false;const ctx={console,crypto,Blob,URL,setTimeout,clearTimeout,window:{scrollTo(){},addEventListener(){},print(){ctx.prints++}},prints:0,document:{querySelector:s=>{if(!elements.has(s))elements.set(s,el());return elements.get(s)},querySelectorAll:()=>[],getElementById:id=>{if(!elements.has('#'+id))elements.set('#'+id,el());return elements.get('#'+id)}},localStorage:{getItem:()=>token},alert:m=>ctx.alerts.push(m),alerts:[],confirm:()=>true};
vm.createContext(ctx);const html=fs.readFileSync(__dirname+'/../index.html','utf8');vm.runInContext(html.match(/<script>([\s\S]*)<\/script>/)[1].replace(/boot\(\);\s*$/,''),ctx);vm.runInContext(fs.readFileSync(__dirname+'/../assets/project-extras.js','utf8'),ctx);
ctx.D=clone(data);ctx.S={caseId:'DEMO-K',view:'extras',extraTab:'costs'};let remote={revision:1,data:clone(record)};
ctx.callApi=async (fn,args)=>{calls++;if(fail)throw Error('network unavailable');if(fn==='getProjectExtras')return clone(remote);if(fn==='saveProjectExtras'){assert.equal(args[1],remote.revision);remote={revision:remote.revision+1,updatedAt:'2026-11-30',data:clone(args[3])};return clone(remote)}throw Error(fn)};
(async()=>{
 const [a,b]=await Promise.all([ctx.extraLoad('DEMO-K'),ctx.extraLoad('DEMO-K')]);assert.equal(a,b);assert.equal(calls,1,'one in-flight read');
 assert.deepEqual(clone(ctx.extraTotals(a.data.costs)),{cost:20000,paid:5000,due:15000});
 a.data.costs[0].payments.push({id:'pay-2',date:'2026-11-30',amount:3000,method:'匯款',reference:'67890',note:''});ctx.extraDirty();await ctx.extraSave();assert.equal(remote.revision,2);assert.equal(remote.data.costs[0].payments.length,2);assert(!a.dirty);
 a.data.costs[0].note='retry draft';ctx.extraDirty();fail=true;await ctx.extraSave();assert(a.dirty);assert(a.error.includes('network'));assert.equal(a.data.costs[0].note,'retry draft');fail=false;await ctx.extraSave();assert(!a.dirty);
 const publicHtml=ctx.extraMaterialPrintHtml(record.materials,'木作工程');assert(publicHtml.includes(image));assert(publicHtml.includes('A-01'));assert(!publicHtml.includes('成本800'));assert(!publicHtml.includes('12345'));assert(!publicHtml.includes('測試廠商'));assert.equal(ctx.extraMaterialPrintHtml(record.materials,'水電工程'),'');
 const subsetHtml=ctx.extraMaterialPrintHtml([...record.materials,{...record.materials[0],trade:'水電工程',item:'排除圖片'}],'',new Set(['木作工程','保護工程']));
 assert(subsetHtml.includes('A-01'));assert(!subsetHtml.includes('排除圖片'));
 const tradeInput=ctx.extraField('trade','工程類別','自訂押金費用','suggest',['木作工程']);assert(tradeInput.includes('<input'));assert(tradeInput.includes('<datalist'));assert(!tradeInput.includes('<select'));assert(tradeInput.includes('自訂押金費用'));
 ctx.S.extraForm={kind:'cost',id:'',value:withPhoto.costs[0]};let form=ctx.extraFormHtml();assert(form.includes('成本照片／單據'));assert(form.includes(image));assert(form.includes('僅供後台查閱'));assert(ctx.extraCostPhoto(withPhoto.costs[0]).includes('查看照片'));assert.equal(ctx.extraCostPhoto(record.costs[0]),'');ctx.S.extraForm=null;
 ctx.S.view='case';ctx.S.pl=clone(lines);ctx.S.printQuote={'案件ID':'DEMO-K','日期':data.today};ctx.S.printTrade='木作工程';ctx.S.printMaterials=false;ctx.vPrint();assert(elements.get('#app').innerHTML.includes('includeMaterials'));assert(elements.get('#app').innerHTML.includes('quoteMaterialAttachment'));assert.equal(elements.get('#quoteMaterialAttachment').innerHTML,'');
 token='different-login';assert.equal(ctx.extraState('DEMO-K').data,null,'no private record leaks across login scopes');
 assert.throws(()=>ctx.extraNumber('',true));assert.throws(()=>ctx.extraNumber('-1',true));assert(!ctx.extraValidDate('2026-02-30'));
 console.log('PASS: backend persistence, case isolation, CAS conflicts, idempotent retry, failed-commit recovery, image chunks, validation; frontend totals, read deduplication, write retry, authenticated scope and public material privacy');
})().catch(e=>{console.error(e);process.exitCode=1});
