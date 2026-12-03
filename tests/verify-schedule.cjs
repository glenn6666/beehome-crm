const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const html=fs.readFileSync(__dirname+'/../index.html','utf8'),elements=new Map();
const ctx={console,setTimeout(){},window:{scrollTo(){}},document:{getElementById:()=>({}),querySelector(s){if(!elements.has(s))elements.set(s,{value:'',innerHTML:'',classList:{toggle(){}}});return elements.get(s)},querySelectorAll:()=>[]},localStorage:{getItem:()=>''},alerts:[],alert(s){ctx.alerts.push(s)}};
vm.createContext(ctx);vm.runInContext(html.match(/<script>([\s\S]*)<\/script>/)[1].replace(/boot\(\);\s*$/,''),ctx);
ctx.D={settings:{},holidays:[],schedules:[]};ctx.S={caseId:'CASE',sv:{start:'2026-12-03',qid:'Q',rows:[{cat:'保護工程',days:2},{cat:'拆除工程',days:3},{cat:'泥作工程',days:5}]}};
const auto=JSON.parse(JSON.stringify(ctx.schedCalc()));
ctx.schedEdit(0,'start','2026-11-26');ctx.schedEdit(0,'end','2026-11-27');ctx.S.sv.rows[0].note='已完成';
const priorQuery=ctx.document.querySelectorAll;ctx.document.querySelectorAll=()=>[{querySelectorAll:()=>[{value:'保護工程'},{value:'2'},{checked:false},{value:'2026-11-26'},{value:'2026-11-27'},{value:'已完成'}]}];ctx.S.sv.rows[0].note='';ctx.schedReadRows();assert.equal(ctx.S.sv.rows[0].note,'已完成','save captures an edited field even before change/blur');ctx.document.querySelectorAll=priorQuery;
let r=ctx.schedCalc();assert.equal(r.rows[0].start,'2026-11-26');assert.equal(r.rows[0].end,'2026-11-27');assert.equal(r.rows[0].days,2);assert.equal(r.start,'2026-11-26');assert.equal(r.rows[1].start,auto.rows[1].start,'other trades must not move');assert.equal(r.rows[2].end,auto.rows[2].end);
ctx.schedEdit(0,'end','2026-11-25');assert.equal(ctx.alerts.length,1);assert.equal(ctx.schedCalc().rows[0].end,'2026-11-27');
assert.throws(()=>ctx.bhScheduleDates([{days:1,start:'2026-02-30'}],'2026-12-03','六日',[]),/有效/);
assert.throws(()=>ctx.bhScheduleDates([{days:99999}],'2026-12-03','六日',[]),/3660/);
assert.equal(ctx.bhScheduleDates([{days:1,start:'2026-11-28',end:'2026-11-28'}],'2026-12-03','六日',[]).rows[0].start,'2026-11-28');
const backend={...ctx,LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},settings_:()=>({}),rows_:()=>[],today_:()=> '2026-12-03',upsert_:(s,v)=>backend.saved=v,sh_:()=>({getLastRow:()=>1,getRange:()=>({setValues(v){backend.savedRows=v}})})};vm.createContext(backend);vm.runInContext(fs.readFileSync(__dirname+'/../backend/ScheduleDates.gs','utf8'),backend);
let out=backend.saveSchedule('CASE','Q','2026-12-03',ctx.S.sv.rows.map(r=>({'工程類別':r.cat,'天數':r.days,'與上項同時':r.par,'備註':r.note,'開始':r.start,'結束':r.end})),'');
assert.equal(out.result.rows[0].start,'2026-11-26');assert.equal(backend.saved['開工日'],'2026-11-26');assert.equal(backend.savedRows[0][6],'2026-11-27');assert.equal(backend.savedRows[0][7],'已完成');assert.equal(backend.savedRows[1][5],auto.rows[1].start);
ctx.D.quotes=[];ctx.D.schedules=[{'工期ID':'S1','開工日':'2026-11-26','報價ID':'Q'}];ctx.api=async(fn)=>fn==='getQuoteLines'?[{'工程類別':'冷氣工程'},{'工程類別':'自訂窗簾工程'}]:backend.savedRows.map(r=>({'工程類別':r[2],'天數':r[3],'與上項同時':r[4],'開始':r[5],'結束':r[6],'備註':r[7]}));ctx.render=()=>{};ctx.kase=()=>({});
ctx.openSched('S1').then(()=>{assert.equal(ctx.S.sv.rows[0].start,'2026-11-26');assert.equal(ctx.S.sv.rows[0].note,'已完成');assert.equal(ctx.schedCalc().rows[1].start,auto.rows[1].start);assert(ctx.schedCategories().includes('自訂窗簾工程'));assert(ctx.schedCategories().includes('冷氣工程'));assert.equal(ctx.schedCategories().filter(x=>x==='保護工程').length,1);console.log('PASS: independent manual dates, completed historical dates, invalid-range guard, weekend dates, server persistence and copy/reopen');}).catch(e=>{console.error(e);process.exitCode=1});


const allCats=['保護工程','水電工程','智能家居工程','冷氣工程','窗簾&防霾捲簾工程','藝術塗料(地板)工程','櫥櫃換色工程','代購工程','折扣／折讓','保護工程'];
const imported=ctx.bhScheduleRowsFromCats(allCats,{});assert.equal(imported.length,8);for(const name of allCats.filter(x=>x!=='折扣／折讓'))assert(imported.some(r=>r.cat===name));
const phases=[{cat:'水電工程',phase:'配管',days:2,start:'2026-12-10',end:'2026-12-11',note:''},{cat:'水電工程',phase:'設備安裝',days:1,start:'2027-01-08',end:'2027-01-08',note:''}];
const merged=ctx.schedMergeRows(phases,['水電工程','水電工程','冷氣工程']);assert.equal(merged.length,3);assert.equal(merged[0].start,'2026-12-10');assert.equal(merged[1].phase,'設備安裝');
const phaseNote=ctx.schedStoredNote({...phases[1],note:'現場確認'});const restored=ctx.schedFromStored({'工程類別':'水電工程','天數':1,'開始':'2027-01-08','結束':'2027-01-08','備註':phaseNote});assert.equal(restored.phase,'設備安裝');assert.equal(restored.note,'現場確認');
assert.equal(ctx.bhScheduleDates([{days:2}],'2026-12-24','六日',[]).end,'2026-12-28');assert.equal(backend.bhScheduleDates([{days:2}],'2026-12-24','六日',[]).end,'2026-12-28');assert.equal(ctx.bhScheduleDates([{days:2}],'2027-02-03','六日',[]).end,'2027-02-11');
const cal=ctx.schedCalendarHtml(phases,'2026-12',false);assert(cal.includes('行憲紀念日'));assert(cal.includes('sc-holiday'));assert(cal.includes('sc-weekend'));assert(cal.includes('水電工程・配管'));
assert(ctx.schedHolidayName('2027-02-09').includes('補假'));assert.equal(ctx.schedHolidayName('2026-12-25'),'行憲紀念日');
console.log('PASS: all case categories, distinct smart/electrical trades, nonduplicate auto-import, repeat site visits, phase persistence, official holidays and calendar print');

const normalized=ctx.schedMergeRows([{cat:'空調(設備)工程',days:2,start:'2026-12-08',end:'2026-12-09'},{cat:'水電/弱電工程',days:2,start:'2026-12-08',end:'2026-12-09'},{cat:'系統櫃工程',days:1,start:'2027-03-09',end:'2027-03-09'},{cat:'系統櫃工程',days:1,start:'2027-03-18',end:'2027-03-18'}],['冷氣工程','水電工程','系統櫃工程','智能家居工程']);assert.equal(normalized.length,5);assert.equal(normalized[0].cat,'冷氣工程');assert.equal(normalized[1].cat,'水電工程');assert.equal(normalized[2].phase,'第1次進場');assert.equal(normalized[3].phase,'第2次進場');assert.equal(normalized[4].start,'2027-03-19');console.log('PASS: legacy trade aliases do not import duplicate work; repeat stages retain dates and remaining work starts after existing work');
