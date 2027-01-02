'use strict';
// GroTeck: preserve sample count and values before aggregation.
function summarize(groups) {
  const values = [];
  for (const group of groups) {
    for (const value of group) {
      if (!Number.isFinite(value) || value < 0) throw new Error('invalid tick');
      values.push(value);
    }
  }
  values.sort((a,b)=>a-b);
  const n=values.length;
  return {count:n, mean:n?values.reduce((a,b)=>a+b,0)/n:null,
    p90:n?values[Math.floor(n*0.9)]:null, max:n?values[n-1]:null};
}
module.exports=summarize;
if(require.main===module){
  const assert=require('assert');
  assert.deepStrictEqual(summarize([Array(100).fill(1),[100]]),{count:101,mean:200/101,p90:1,max:100});
  assert.deepStrictEqual(summarize([[],[]]),{count:0,mean:null,p90:null,max:null});
  assert.deepStrictEqual(summarize([[1,2],[3]]),summarize([[3,1,2]]));
  assert.throws(()=>summarize([[NaN]]));
  console.log('4 checks passed');
}
