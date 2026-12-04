const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {data,lines}=require('./quote-fixture.cjs'),clone=x=>JSON.parse(JSON.stringify(x));
const html=fs.readFileSync(__dirname+'/../index.html','utf8'),elements=new Map();
function el(){return {value:'',textContent:'',innerHTML:'',style:{},dataset:{},disabled:false,classList:{toggle(){}},querySelectorAll:()=>[],setCustomValidity(){}}}
const ctx={console,setTimeout(){},window:{scrollTo(){}},document:{querySelector(s){if(!elements.has(s))elements.set(s,el());return elements.get(s)},querySelectorAll:()=>[],getElementById:el},localStorage:{getItem:()=>''},alert:s=>{throw Error(s)}};
vm.createContext(ctx);vm.runInContext(html.match(/<script>([\s\S]*)<\/script>/)[1].replace(/boot\(\);\s*$/,''),ctx);
const input=[{category:'木作工程',qty:1,price:100000,cost:60000},{category:'代購工程',qty:1,price:20000,cost:18000},{category:'折扣／折讓',qty:1,price:-5000,cost:''}];
const result=ctx.bhCalcQuote(input,0.05);
assert.equal(result.workSubtotal,120000);assert.equal(result.mainSubtotal,100000);assert.equal(result.procurementSubtotal,20000);assert.equal(result.feeBase,100000);assert.equal(result.fee,5000);assert.equal(result.total,120000);assert.equal(result.cost,78000);assert.equal(result.margin,42000);assert.equal(result.discount,5000);
assert.equal(ctx.bhCalcQuote(input,0).total,115000);assert.equal(ctx.bhCalcQuote(input,0.1).fee,10000);
for(const category of ['代購','代購工程',' 代購工程－開關 ']){assert(ctx.bhIsProcurementCategory(category));assert.equal(ctx.bhCalcQuote([{category,qty:3,price:737,cost:702}],0.05).total,2211);}
assert(!ctx.bhIsProcurementCategory('非代購工程'));assert.equal(ctx.bhCalcQuote([{category:'水電工程',qty:3,price:737,cost:702}],0.05).fee,111);
const backend={bhNum:ctx.bhNum,bhRound:ctx.bhRound,BH:ctx.BH};vm.createContext(backend);vm.runInContext(fs.readFileSync(__dirname+'/../backend/QuoteCalculation.js','utf8'),backend);
assert.equal(JSON.stringify(backend.bhCalcQuote(input,0.05)),JSON.stringify(result),'save metadata uses the same fee base');
const procurement=[
 {'工程類別':'代購工程','項目':'一開關','換算數量':3,'單位':'個','成本價':702,'報價單價':737,'備註':''},
 {'工程類別':'代購工程','項目':'二開關','換算數量':2,'單位':'個','成本價':792,'報價單價':832,'備註':''},
 {'工程類別':'代購工程','項目':'三開關','換算數量':3,'單位':'個','成本價':882,'報價單價':926,'備註':''},
 {'工程類別':'代購工程','項目':'附接地','換算數量':7,'單位':'個','成本價':612,'報價單價':643,'備註':''}
];
let serverLines=clone(lines).concat(procurement),saved;ctx.D=clone(data);ctx.S={view:'case',caseId:'DEMO-K'};ctx.load=async()=>{};
ctx.api=async(fn,...args)=>{if(fn==='getQuoteLines')return clone(serverLines);if(fn==='getAll')return clone(data);if(fn==='saveQuote'){saved=clone(args);serverLines=clone(args[1]);return {quoteId:'PROC-Q'}}throw Error(fn)};
const flush=()=>new Promise(r=>setImmediate(r));
ctx.loadTradeVisibility=async()=>false;
(async()=>{
 await ctx.openEditor('DEMO-Q1','代購工程');assert.equal(ctx.S.lines.length,4);assert.equal(ctx.calc().fee,0);assert.equal(ctx.calc().total,11154);assert(elements.get('#app').innerHTML.includes('代購工程獨立計價'));
 ctx.sum();assert(elements.get('#sum').innerHTML.includes('代購小計'));assert(elements.get('#sum').innerHTML.includes('11,154'));
 ctx.previewTrade();let printed=elements.get('#app').innerHTML;assert(printed.includes('代購工程報價單'));assert(printed.includes('代購工程不加收設計監工費'));assert(printed.includes('11,154'));assert(!printed.includes('onclick="togglePrintFee()"'));assert(!printed.includes('報價乘數'));
 ctx.togglePrintFee();assert(elements.get('#app').innerHTML.includes('11,154'));
 ctx.returnQuotePreview();ctx.saveQ();await flush();await flush();assert(saved);assert.equal(saved[1].filter(l=>l['工程類別']!=='代購工程').length,lines.length);assert.equal(backend.bhCalcQuote(saved[1].map(l=>({category:l['工程類別'],qty:l['換算數量'],price:l['報價單價'],cost:l['成本價']})),0.05).total,35304);
 ctx.S.view='print';ctx.S.printTrade='';ctx.S.printQuote=clone(data.quotes[0]);ctx.S.printWithFee=true;ctx.S.pl=clone(serverLines);ctx.vPrint();printed=elements.get('#app').innerHTML;assert(printed.includes('主工程金額合計'));assert(printed.includes('代購工程（不計設計監工費）'));assert(printed.includes('設計監工費 5%（僅主工程）'));assert(printed.includes('35,304'));assert(printed.includes('主工程小計（含設計監工費・未稅）'));assert(printed.includes('24,150'));assert(printed.includes('代購工程小計（未稅）'));assert(printed.indexOf('一、主工程報價')<printed.indexOf('二、代購工程報價'));assert(printed.indexOf('二、代購工程報價')<printed.indexOf('報價總計（未稅）'));assert(!printed.includes('35,862'));
 const cards=ctx.tradeQuoteCards(['木作工程','代購工程','水電工程'],serverLines,ctx.bhCalcQuote(serverLines.map(l=>({category:l['工程類別'],qty:l['換算數量'],price:l['報價單價']}))),{categories:new Set()});assert(cards.includes('procurement-section'));assert(cards.indexOf('data-trade-edit="2"')<cards.indexOf('data-trade-edit="1"'),'main cards are grouped without changing their category indices');
 console.log('PASS: procurement-only and mixed fees, aliases, backend parity, separate card groups, customer print totals, no procurement fee toggle and preserving main trades on save');
})().catch(e=>{console.error(e);process.exitCode=1});
const discountLines=[
 {'工程類別':'木作工程','項目':'木作','換算數量':1,'報價單價':100000},
 {'工程類別':'代購工程','項目':'設備','換算數量':1,'報價單價':20000},
 {'工程類別':'折扣／折讓','項目':'客變裝修折讓','換算數量':1,'報價單價':-2000},
 {'工程類別':'折扣／折讓','項目':'介紹獎金','換算數量':1,'報價單價':-3000}
];
const discountBudget=ctx.quoteBudgetHtml(['木作工程','折扣／折讓','代購工程'],result,.05,discountLines);
const mainSection=discountBudget.split('</section>')[0];
assert(!mainSection.includes('折扣／折讓'),'discount is excluded from main engineering');
assert(mainSection.includes('105,000'),'main subtotal before discount');
assert(discountBudget.indexOf('二、折扣／折讓明細')<discountBudget.indexOf('三、代購工程報價'));
assert(discountBudget.includes('客變裝修折讓'));assert(discountBudget.includes('介紹獎金'));assert(discountBudget.includes('-NT$ 2,000'));assert(discountBudget.includes('-NT$ 3,000'));assert(discountBudget.includes('120,000'));
const noProc=discountLines.filter(l=>l['工程類別']!=='代購工程'),noProcResult=ctx.bhCalcQuote(noProc.map(l=>({category:l['工程類別'],qty:l['換算數量'],price:l['報價單價']})),0);
const noProcHtml=ctx.quoteBudgetHtml(['木作工程','折扣／折讓'],noProcResult,0,noProc);assert(noProcHtml.includes('二、折扣／折讓明細'));assert(!noProcHtml.includes('三、代購'));assert(noProcHtml.includes('95,000'));
console.log('PASS: discount details as section two, main subtotal before discount, procurement as section three, unchanged final total and fee-off calculation');

const subtotalDetails=ctx.quoteDetailHtml(discountLines,['木作工程','代購工程','折扣／折讓']);
assert(subtotalDetails.includes('木作工程小計</th><td class="num">NT$ 100,000'));
assert(subtotalDetails.includes('代購工程小計</th><td class="num">NT$ 20,000'));
assert(subtotalDetails.includes('折扣／折讓小計</th><td class="num">NT$ -5,000'));
const protectionTotals=ctx.quoteDetailHtml([{'工程類別':'保護工程','項目':'公共區域地坪','換算數量':1,'報價單價':1000},{'工程類別':'保護工程','項目':'室內地坪','換算數量':1,'報價單價':2000}],['保護工程']);
assert.equal((protectionTotals.match(/保護工程小計/g)||[]).length,1);assert(protectionTotals.includes('NT$ 3,000'));
console.log('PASS: each detail trade has one subtotal, including both protection groups and signed discounts');
