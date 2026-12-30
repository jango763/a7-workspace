'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./page.cjs');

function quote(type, amount, basis = 'gross', rate = '1', direction = 'import') {
  const {get} = load('index.html');
  for (const [id,value] of Object.entries({
    vedDirection:direction, vedClientType:type, vedMinBasis:basis, vedAmount:amount, vedRate:rate,
  })) {
    const field = get(id);
    // Pre-minimum versions had only the ordinary import form.
    if (!field && (id === 'vedMinBasis' || id === 'vedDirection')) continue;
    field.value = String(value);
    field.dispatch(id === 'vedAmount' || id === 'vedRate' ? 'input' : 'change');
  }
  return get;
}
const cents = field => Math.round(Number(field.innerText.replace(/[\s₽]/g,'').replace(',','.')) * 100);

for (const [client, threshold, minimum, baseCents, percentageFee] of [
  ['ul',500000,20000,1639344,36600], ['fl',300000,10000,819672,61000], ['agent',500000,30000,2459016,61000],
]) {
  test(client + ' minimum', () => {
    const get = quote(client,threshold);
    assert.equal(cents(get('vCommTotal')),minimum*100);
    assert.equal(cents(get('vCommBase')),baseCents);
    assert.equal(cents(get('vCommVat')),minimum*100-baseCents);
    assert.equal(get('bankCopy').disabled,false);
    assert.equal(quote(client,threshold - 0.01)('bankCopy').disabled,true);
    assert.equal(cents(quote(client,threshold,'net')('vCommTotal')),minimum*122);
  });
  test(client + ' VAT and total', () => {
    const get = quote(client,'100 000','pending','100,00');
    assert.equal(cents(get('vCommTotal')),percentageFee*100);
    assert.equal(cents(get('vCommBase'))+cents(get('vCommVat')),percentageFee*100);
    assert.equal(cents(get('vGrandTotal')),(10000000+percentageFee)*100);
    assert.equal(get('bankCopy').disabled,false);
  });
}
test('block ambiguous minimum even if only net floor applies', () => {
  // 16,500 + 3,630 exceeds the gross floor but not the net floor.
  // This catches a bad VAT rate used only during the minimum comparison.
  const gross = quote('ul',5500000,'gross');
  assert.equal(cents(gross('vCommTotal')),2013000);
  assert.equal(cents(quote('ul',5500000,'net')('vCommTotal')),2440000);
  for (const amount of [500000,5500000,6000000]) {
    const get = quote('ul',amount,'pending');
    for (const id of ['bankCopy','cmpCopy']) assert.equal(get(id).disabled,true);
  }
});
test('fixed export label and read-only quote', () => {
  const { get: control } = load('index.html');
  for (const id of ['vedDirection','vedMinBasis']) assert.ok(control(id),id);
  const get = quote('ul',100000000,'gross','1','export');
  assert.equal(get('vRatePct').innerText,'фиксированная');
  assert.equal(cents(get('vCommTotal')),10000);
  assert.equal(get('bankCopy').disabled,true);
});
test('reject malformed or unsafe amounts', () => {
  for (const amount of ['',0,-1,'1e6','1,0.2','99999999999999999']) {
    const get = quote('ul',amount);
    assert.equal(get('bankCopy').disabled,true);
    assert.doesNotMatch(get('vGrandTotal').innerText,/\d/);
  }
});
test('currency change clears both rates and disables stale quote', () => {
  const get = quote('ul',10000000);
  get('cmpFx').value='99';
  get('vedCurr').value='EUR';
  get('vedCurr').dispatch('change');
  for (const id of ['vedRate','cmpFx']) assert.equal(get(id).value,'');
  assert.equal(get('bankCopy').disabled,true);
});
