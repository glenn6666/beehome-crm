const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {data,lines}=require('./quote-fixture.cjs'),clone=x=>JSON.parse(JSON.stringify(x));
const html=fs.readFileSync(__dirname+'/../index.html','utf8'),elements=new Map();
function el(){return {value:'',textContent:'',innerHTML:'',style:{},disabled:false,classList:{toggle(){}},querySelectorAll:()=>[],setCustomValidity(s){this.validationMessage=s}}}
const ctx={console,setTimeout(){},window:{scrollTo(){}},document:{querySelector(s){if(!elements.has(s))elements.set(s,el());return elements.get(s)},querySelectorAll:()=>[],getElementById:el},localStorage:{getItem:()=>''},alert:s=>ctx.alerts.push(s),alerts:[]};
vm.createContext(ctx);vm.runInContext(html.match(/<script>([\s\S]*)<\/script>/)[1].replace(/boot\(\);\s*$/,''),ctx);
let serverLines=clone(lines),saved;ctx.D=clone(data);ctx.S={view:'case',caseId:'DEMO-K'};ctx.load=async()=>{};
ctx.api=async(fn,...args)=>{if(fn==='getQuoteLines')return clone(serverLines);if(fn==='getAll')return clone(data);if(fn==='saveQuote'){saved=clone(args);serverLines=clone(args[1]);return {quoteId:'MULT-Q'}}throw Error(fn)};
const flush=()=>new Promise(r=>setImmediate(r));
(async()=>{
 await ctx.openEditor('DEMO-Q1','木作工程');assert.equal(ctx.S.lines[0].multiplier,ctx.quotePriceMultiplier(ctx.S.lines[0].cost,ctx.S.lines[0].price));
 assert(elements.get('#app').innerHTML.includes('<th>報價乘數</th>'));
 let line=ctx.S.lines[0];line.cost=15000;line.qty=1;line.multiplier='1.2';line.price=18000;
 ctx.upd(0,'multiplier','1.3',1);assert.equal(line.price,19500);assert.equal(elements.get('#s0').textContent,'19,500');
 ctx.upd(0,'cost','16000',1);assert.equal(line.price,20800,'cost changes use the current multiplier');
 ctx.upd(0,'price','24000',1);assert.equal(line.multiplier,'1.5','manual price updates current ratio');
 ctx.upd(0,'qty','2',1);assert.equal(elements.get('#s0').textContent,'48,000');
 ctx.upd(0,'multiplier','',1);ctx.upd(0,'cost','17000',1);assert.equal(line.price,'24000','clearing multiplier preserves manually set price');
 ctx.upd(0,'multiplier','-2',1);assert(ctx.quoteMultiplierError(line));ctx.saveQ();assert(!saved);ctx.previewTrade();assert.equal(ctx.S.view,'editor');
 ctx.upd(0,'multiplier','1.2',1);ctx.upd(0,'cost','',1);assert(ctx.quoteMultiplierError(line));ctx.saveQ();assert(!saved);
 ctx.upd(0,'cost','15000',1);ctx.upd(0,'multiplier','1.3333',1);assert.equal(line.price,20000,'round final unit price to whole dollars');
 ctx.upd(0,'multiplier','0',1);assert.equal(line.price,0,'zero multiplier is a valid free item');
 ctx.upd(0,'multiplier','1.3',1);ctx.previewTrade();let printed=elements.get('#app').innerHTML;assert(printed.includes('19,500'));assert(!printed.includes('報價乘數'));assert(!printed.includes('成本價'));assert(!printed.includes('multiplier'));
 ctx.returnQuotePreview();assert.equal(ctx.S.lines[0].multiplier,'1.3');assert.equal(ctx.S.lines[0].price,19500);
 ctx.saveQ();await flush();await flush();assert(saved);let stored=saved[1].find(l=>l['工程類別']==='木作工程');assert.equal(stored['報價單價'],19500);assert.equal(stored['成本價'],'15000');assert(!Object.keys(stored).some(k=>/乘數|multiplier/.test(k)),'persist prices without adding unsupported backend fields');
 ctx.S.view='case';await ctx.openEditor('MULT-Q','木作工程');assert.equal(ctx.S.lines[0].multiplier,'1.3','reopen reconstructs multiplier from saved cost and price');assert.equal(ctx.S.lines[0].price,19500);
 assert.equal(ctx.quotePriceMultiplier('',100),'');assert.equal(ctx.quotePriceMultiplier(0,100),'');assert.equal(ctx.quotePriceMultiplier('15,000','18,000'),'1.2');
 console.log('PASS: per-item multiplier, live cost/price/quantity recalculation, manual override, invalid-input guards, whole-dollar rounding, save/reopen, draft retention and customer-print privacy');
})().catch(e=>{console.error(e);process.exitCode=1});
