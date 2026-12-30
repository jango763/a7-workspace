'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {page:p,get} = require('./page.cjs')('invoice-lab.html');

// Fabricated fragments. No OCR service, network calls or real customer records.
test('no sample document in the form', () => assert.equal(Boolean(get('demo')),false));
test('PDF reading order and column gap', () => {
  const item = (str,x,y) => ({str,transform:[1,0,0,1,x,y],width:25});
  assert.equal(p.layoutText([item('3',0,10),item('2',80,29),item('1',0,30)]),'1   2\n3');
});
test('party columns and goods header', () => {
  const d=p.readDeal('Seller              Buyer\nPlant               Company\nDescription of goods   Qty\nTest                   2');
  assert.equal(d.seller[0].value,'Plant');
  assert.equal(d.buyer[0].value,'Company');
  assert.equal(d.purpose.length,0);
});
const italian='FT VENDITA ESTERO N. 123/A DEL 02/03/2026\nDESTINATARIO\nFirm Test\nRUSSIA\n'+
  'GOODS TOTAL VALUE EUR 1.500,00\nACCONTO DA CLIENTE -500,00\nTOTALE DOCUMENTO EUR 1.000,00';
test('document number and date', () => {
  const d=p.readDeal(italian);
  assert.equal(d.invoiceNo[0].value,'123/A');
  assert.equal(d.invoiceDate[0].value,'02/03/2026');
});
test('conditional advance', () => {
  const brief = p.buildBrief('Grand total: USD 1000\n30% advance payment');
  assert.match(brief,/300,00 USD/);
  assert.match(brief,/700,00 USD/);
  assert.doesNotMatch(p.buildBrief('Grand total: USD 1000'),/300,00 USD/);
});
test('missing dispatch evidence is explicit', () => {
  assert.match(p.buildBrief('Grand total: EUR 450'),/страна отправления[^\n]*не (?:указана|указано|распознана|установлена)/i);
});
test('credited advance, gross and payable stay separate', () => {
  const facts=p.italianInvoiceFacts(italian);
  assert.equal(facts.recipientCountry,'Россия');
  assert.equal(facts.goodsValue,'1.500,00 EUR');
  assert.match(facts.creditedAdvance,/^500,00\b/);
  assert.equal(Number(p.parseInvoice(italian).amount),1000);
});
test('EXW and account geography', () => {
  assert.match(p.handoverLabel('EXW Istanbul'),/Стамбул, Турция/);
  assert.equal(p.handoverLabel('CIF Istanbul'),'');
  assert.equal(p.accountCountry('DE'+'0'.repeat(20)),'Германия');
  assert.equal(p.accountCountry('DE00'),'');
});
test('conflicts and unsupported currencies stay unresolved', () => {
  assert.equal(p.parseInvoice('Grand total: EUR 10\nGrand total: EUR 20').amount,'');
  assert.equal(p.parseInvoice('Grand total: GBP 12').currency,'');
  assert.equal(p.parseInvoice('Grand total: RMB 12').currency,'CNY');
  assert.equal(p.parseInvoice('Grand total: 15%').amount,'');
});
