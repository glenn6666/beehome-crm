const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{data,lines}=require('./quote-fixture.cjs');
const clone=x=>JSON.parse(JSON.stringify(x)),elements=new Map();function el(){return {innerHTML:'',textContent:'',value:'',disabled:false,style:{},classList:{toggle(){}},setAttribute(){},removeAttribute(){}}}
const ctx={console,setTimeout(){},window:{scrollTo(){}},localStorage:{getItem:()=>''},document:{querySelector:s=>{if(!elements.has(s))elements.set(s,el());return elements.get(s)},querySelectorAll:()=>[],getElementById:el},confirm:()=>true,alert:s=>{throw Error(s)}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(__dirname+'/../index.html','utf8').match(/<script>([\s\S]*)<\/script>/)[1].replace(/boot\(\);\s*$/,''),ctx);
let remote=clone(data),ls=clone(lines),hidden=[],saves=[],hideWrites=0,readCalls=0;const original=clone(lines);
function reset(){ctx.D=clone(remote);ctx.S={caseId:'DEMO-K',view:'case',quoteCache:{'DEMO-Q1':clone(original)}}}
ctx.toast=()=>{};ctx.render=()=>{};ctx.drawTradeQuotes=()=>{};ctx.syncState=(s)=>ctx.error=s;
ctx.load=async()=>{ctx.D=clone(remote)};
ctx.api=async(fn,...a)=>{
 if(fn==='getAll'){readCalls++;return clone(remote);}if(fn==='getQuoteLines')return clone(ls);
 if(fn==='setTradeHidden'){hideWrites++;hidden=hidden.filter(c=>c!==a[1]);if(a[2])hidden.push(a[1]);return clone(hidden)}
 if(fn==='saveQuote'){saves.push(clone(a));ls=clone(a[1]);remote.quotes.push({...remote.quotes[0],'報價ID':'NEW-Q','版本':2});return {quoteId:'NEW-Q'}}throw Error(fn);
};
(async()=>{
 reset();let beforeHide=clone(ls);await ctx.removeTrade('木作工程',el(),'hide');assert.equal(saves.length,0,'hiding quoted trades must not save a quote');assert.deepEqual(ls,beforeHide,'hiding preserves all quote lines');assert.equal(readCalls,0,'hiding skips unnecessary quote reload');assert(hidden.includes('木作工程'));assert(ctx.hiddenTradeControls(ls).includes('木作工程'));
 const cards=ctx.tradeQuoteCards(['木作工程'],ls,ctx.bhCalcQuote(ls.map(l=>({category:l['工程類別'],qty:l['換算數量'],price:l['報價單價']}))),{categories:new Set()});assert(cards.includes('data-trade-hide='));assert(cards.includes('data-trade-remove='));
 reset();let b=el();await Promise.all([ctx.removeTrade('木作工程',b),ctx.removeTrade('木作工程',b)]);assert.equal(saves.length,1);assert.equal(saves[0][3],'草稿');assert(saves[0][2].includes('原報價保留'));
 assert.deepEqual(saves[0][1],original.filter(l=>l['工程類別']!=='木作工程'));assert(hidden.includes('木作工程'));assert.equal(b.disabled,false);assert.deepEqual(lines,original,'old fixture/version untouched');
 reset();ctx.S.quoteCache={[ctx.latestTradeQuote(ctx.D,'DEMO-K')['報價ID']]:clone(ls)};let before=saves.length,readsBefore=readCalls;await ctx.removeTrade('保護工程',el());assert.equal(readCalls,readsBefore,'empty removal only writes visibility and avoids whole-case reload');assert.equal(saves.length,before,'unquoted hide must not create a quote version');assert(hidden.includes('保護工程'));
 reset();ctx.confirm=()=>false;before=hideWrites;await ctx.removeTrade('水電工程',el());assert.equal(hideWrites,before,'cancel must not mutate');ctx.confirm=()=>true;
 reset();ls[0]['報價單價']=9999;before=hideWrites;await ctx.removeTrade('水電工程',el());assert.equal(hideWrites,before,'conflict must not hide or delete');assert(ctx.error.includes('已有其他修改'));
 ctx.tradeVisibilityState('DEMO-K').hidden=clone(hidden);assert(ctx.hiddenTradeControls([]).includes('恢復顯示'));assert(ctx.hiddenTradeControls([{'工程類別':'保護工程'},{'工程類別':'木作工程'}]).includes('恢復顯示'),'quoted hidden trades can be restored');
 console.log('PASS: new draft removes only selected trade, old version preserved, empty hide without quote write, duplicate/cancel/conflict guards and restore controls');
})().catch(e=>{console.error(e);process.exitCode=1});
