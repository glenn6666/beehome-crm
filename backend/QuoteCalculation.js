// Replace bhCalcQuote in the existing Apps Script Logic.gs with this function.
function bhCalcQuote(lines, feeRate){
  feeRate = feeRate==null?BH.DESIGN_FEE_RATE:feeRate;
  var byCat={}, sub=0, workSubtotal=0, mainSubtotal=0, procurementSubtotal=0, discount=0, cost=0, missingCost=0;
  lines.forEach(function(l){
    var q=bhNum(l.qty), s=bhRound(q*bhNum(l.price),0);
    var c=s<0?0:bhRound(q*bhNum(l.cost),0);
    if(s<0) discount-=s;
    else {workSubtotal+=s;if(/^代購/.test(String(l.category==null?'':l.category).trim()))procurementSubtotal+=s;else mainSubtotal+=s;if(l.cost===''||l.cost==null) missingCost++;}
    byCat[l.category]=(byCat[l.category]||0)+s; sub+=s; cost+=c;
  });
  var fee=bhRound(mainSubtotal*feeRate,0), total=sub+fee;
  var margin=total-cost;
  return {byCat:byCat, subtotal:sub, workSubtotal:workSubtotal, mainSubtotal:mainSubtotal, procurementSubtotal:procurementSubtotal, feeBase:mainSubtotal, discount:discount, fee:fee, total:total, cost:cost, margin:margin,
          marginPct: total>0? bhRound(margin/total*100,1):0, missingCost:missingCost};
}
