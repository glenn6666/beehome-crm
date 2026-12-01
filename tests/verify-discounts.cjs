const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {data,lines}=require('./quote-fixture.cjs'),clone=x=>JSON.parse(JSON.stringify(x));
const html=fs.readFileSync(__dirname+'/../index.html','utf8'),elements=new Map();
function el(){return {value:'',textContent:'',innerHTML:'',style:{},disabled:false,classList:{toggle(){}},querySelectorAll:()=>[],setCustomValidity(s){this.validationMessage=s}}}
const ctx={console,setTimeout(){},window:{scrollTo(){}},document:{querySelector(s){if(!elements.has(s))elements.set(s,el());return elements.get(s)},querySelectorAll:()=>[],getElementById:el},localStorage:{getItem:()=>''},alert:s=>ctx.alerts.push(s),alerts:[]};
vm.createContext(ctx);vm.runInContext(html.match(/<script>([\s\S]*)<\/script>/)[1].replace(/boot\(\);\s*$/,''),ctx);
const discount={'工程類別':'折扣／折讓','項目':'客變裝修折扣','換算數量':1,'單位':'式','報價單價':-20000,'成本價':'','備註':'客變已約定優惠'};
let serverLines=clone(lines),saved;ctx.D=clone(data);ctx.S={view:'case',caseId:'DEMO-K'};ctx.load=async()=>{};
ctx.api=async(fn,...args)=>{if(fn==='getQuoteLines')return clone(serverLines);if(fn==='getAll')return clone(data);if(fn==='saveQuote'){saved=clone(args);serverLines=clone(args[1]);return {quoteId:'DISCOUNT-Q'}}throw Error(fn)};
const flush=()=>new Promise(r=>setImmediate(r));
(async()=>{
 const input=[{category:'工程',qty:1,price:100000,cost:60000},{category:'折扣',qty:1,price:-20000,cost:''}];
 const r=ctx.bhCalcQuote(input,0.05);assert.equal(r.workSubtotal,100000);assert.equal(r.discount,20000);assert.equal(r.subtotal,80000);assert.equal(r.fee,5000);assert.equal(r.total,85000);assert.equal(r.cost,60000);assert.equal(r.missingCost,0);assert.equal(r.margin,25000);
 assert.equal(ctx.bhCalcQuote(input,0).total,80000);assert.equal(ctx.bhCalcQuote(input,0.1).total,90000);
 const only=ctx.bhCalcQuote([input[1]],0.05);assert.equal(only.total,-20000);assert.equal(only.fee,0);assert.equal(only.missingCost,0);assert.equal(only.marginPct,0);
 const backend={bhNum:ctx.bhNum,bhRound:ctx.bhRound,BH:ctx.BH};vm.createContext(backend);vm.runInContext(fs.readFileSync(__dirname+'/../backend/QuoteCalculation.js','utf8'),backend);assert.equal(backend.bhCalcQuote(input,0.05).total,r.total,'backend quote metadata and frontend agree');
 await ctx.openDiscount();assert.equal(ctx.S.tradeCat,'折扣／折讓');assert.equal(ctx.S.lines[0].item,'客變裝修折扣');assert.equal(ctx.S.lines[0].qty,1);assert.equal(ctx.S.lines[0].unit,'式');
 ctx.upd(0,'price','-20000',1);ctx.sum();assert.equal(ctx.calc().fee,0);assert.equal(ctx.calc().missingCost,0);assert(!elements.get('#sum').innerHTML.includes('缺成本價'));
 ctx.previewTrade();assert.equal(ctx.S.view,'print');let printed=elements.get('#app').innerHTML;assert(printed.includes('-20,000'));assert(printed.includes('不加收設計監工費'));assert(printed.includes('折扣／折讓（不計設計監工費）'));assert(!printed.includes('-21,000'));
 ctx.returnQuotePreview();ctx.saveQ();await flush();await flush();assert(saved);const stored=saved[1].find(l=>l['工程類別']==='折扣／折讓');assert.equal(stored['報價單價'],-20000);assert.equal(stored['成本價'],0);assert.equal(saved[1].filter(l=>l['工程類別']!=='折扣／折讓').length,lines.length,'preserves all existing trades');
 ctx.S.view='case';await ctx.openEditor('DISCOUNT-Q','折扣／折讓');assert.equal(ctx.S.lines[0].price,-20000);assert.equal(ctx.S.lines[0].multiplier,'');
 await ctx.openDiscount();assert.equal(ctx.S.lines.length,1,'opening existing discount does not append duplicate rows');
 ctx.S.view='case';ctx.S.printTrade='';ctx.S.printOrigin='case';ctx.S.printQuote=clone(data.quotes[0]);ctx.S.printWithFee=true;ctx.S.pl=clone(lines).concat(discount);ctx.vPrint();printed=elements.get('#app').innerHTML;assert(printed.includes('1,150'));assert(printed.includes('4,150'));assert(!printed.includes('3,150'));
 ctx.S.view='editor';ctx.S.lines=[{cat:'客變工程',item:'原有折扣',qty:1,price:-20000,cost:'',multiplier:''}];ctx.S.tradeCat='客變工程';ctx.S.baseTrade=ctx.tradeFingerprint(serverLines,'客變工程');ctx.saveQ();await flush();await flush();assert(saved[1].some(l=>l['工程類別']==='客變工程'&&l['報價單價']===-20000));
 ctx.S.view='editor';ctx.S.lines[0].price='invalid';const before=saved;ctx.saveQ();assert.equal(saved,before);assert(ctx.alerts.some(s=>s.includes('有效')));
 console.log('PASS: discount-only and mixed totals, fee exclusion, no missing-cost warning, matching backend calculation, negative-price validation, standalone discount editor, save/reopen, original trade preservation and customer print totals');
})().catch(e=>{console.error(e);process.exitCode=1});
