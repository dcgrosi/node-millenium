'use strict';
// GroTeck: Anzahl und Werte der Messungen vor der Zusammenfassung erhalten.
function zusammenfassen(gruppen) {
  const werte = [];
  for (const gruppe of gruppen) {
    for (const wert of gruppe) {
      if (!Number.isFinite(wert) || wert < 0) throw new Error('ungueltiger Messwert');
      werte.push(wert);
    }
  }
  werte.sort((a,b)=>a-b);
  const n=werte.length;
  return {anzahl:n, mittelwert:n?werte.reduce((a,b)=>a+b,0)/n:null,
    p90:n?werte[Math.floor(n*0.9)]:null, maximum:n?werte[n-1]:null};
}
module.exports=zusammenfassen;
if(require.main===module){
  const assert=require('assert');
  assert.deepStrictEqual(zusammenfassen([Array(100).fill(1),[100]]),{anzahl:101,mittelwert:200/101,p90:1,maximum:100});
  assert.deepStrictEqual(zusammenfassen([[],[]]),{anzahl:0,mittelwert:null,p90:null,maximum:null});
  assert.deepStrictEqual(zusammenfassen([[1,2],[3]]),zusammenfassen([[3,1,2]]));
  assert.throws(()=>zusammenfassen([[NaN]]));
  console.log('4 Prüfungen bestanden');
}
