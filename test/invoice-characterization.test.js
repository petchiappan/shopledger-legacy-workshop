var test = require('node:test');
var assert = require('node:assert/strict');

var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var reports = require('../lib/reports');

function orderWith(items, coupon) {
  var totals = pricing.computeTotals(items, coupon);
  return {
    id: 9001,
    date: '01/04/2022',
    customer: 'Characterization Customer',
    paymentMode: 'cash',
    status: 'completed',
    items: items,
    coupon: coupon || '',
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total
  };
}

test('invoice figures match the HSN GST breakdown and total billed to the customer', function () {
  var items = [
    { id: 1, name: 'Rice', hsn: '1006', price: 640, qty: 1 },
    { id: 2, name: 'Coffee', hsn: '0901', price: 310, qty: 1 }
  ];
  var order = orderWith(items, 'SAVE10');
  var expected = pricing.computeTotals(items, 'SAVE10');
  var figures = invoice.computeInvoiceFigures(order);

  assert.deepEqual({
    subtotal: figures.subtotal,
    discount: figures.discount,
    tax: figures.tax,
    cgst: figures.cgst,
    sgst: figures.sgst,
    total: figures.total
  }, {
    subtotal: order.subtotal,
    discount: order.discount,
    tax: order.tax,
    cgst: expected.cgst,
    sgst: expected.sgst,
    total: order.total
  });
});

test('invoice uses HSN GST after coupon discount and matches ledger pricing', function () {
  var items = [
    { id: 1, name: 'Rice', hsn: '1006', price: 640, qty: 1 },
    { id: 2, name: 'Coffee', hsn: '0901', price: 310, qty: 1 }
  ];
  var ledger = pricing.computeTotals(items, 'SAVE10');
  var figures = invoice.computeInvoiceFigures(orderWith(items, 'SAVE10'));

  assert.deepEqual(ledger, {
    subtotal: 950,
    discount: 95,
    taxable: 855,
    tax: 79.02,
    cgst: 39.51,
    sgst: 39.51,
    total: 934.02,
    lines: [
      { id: 1, name: 'Rice', hsn: '1006', gstPercent: 5, gross: 640, discount: 64, taxable: 576, tax: 28.8, net: 604.8 },
      { id: 2, name: 'Coffee', hsn: '0901', gstPercent: 18, gross: 310, discount: 31, taxable: 279, tax: 50.22, net: 329.22 }
    ]
  });
  assert.deepEqual(figures, {
    subtotal: 950,
    discount: 95,
    tax: 79.02,
    cgst: 39.51,
    sgst: 39.51,
    total: 934.02,
    rows: [
      { name: 'Rice', sku: '-', hsn: '1006', qty: 1, price: 640, gstPercent: 5, line: 640, lineTax: 28.8 },
      { name: 'Coffee', sku: '-', hsn: '0901', qty: 1, price: 310, gstPercent: 18, line: 310, lineTax: 50.22 }
    ]
  });
});

test('invoice respects the SAVE10 minimum order subtotal', function () {
  var items = [{ id: 1, name: 'Tea', hsn: '0902', price: 100, qty: 1 }];
  var ledger = pricing.computeTotals(items, 'SAVE10');
  var figures = invoice.computeInvoiceFigures(orderWith(items, 'SAVE10'));

  assert.equal(ledger.discount, 0);
  assert.equal(ledger.tax, 18);
  assert.equal(ledger.total, 118);
  assert.equal(figures.discount, 0);
  assert.equal(figures.tax, 18);
  assert.equal(figures.total, 118);
});

test('invoice respects the SAVE10 maximum discount and calculates GST from the taxable amount', function () {
  var items = [{ id: 1, name: 'Tea', hsn: '0902', price: 2000, qty: 1 }];
  var ledger = pricing.computeTotals(items, 'SAVE10');
  var figures = invoice.computeInvoiceFigures(orderWith(items, 'SAVE10'));

  assert.equal(ledger.discount, 150);
  assert.equal(ledger.tax, 333);
  assert.equal(ledger.total, 2183);
  assert.equal(figures.discount, 150);
  assert.equal(figures.tax, 333);
  assert.equal(figures.total, 2183);
});

test('reconciliation reports matching in-memory invoice and ledger figures and omits cancelled orders', function () {
  var activeItems = [{ id: 1, name: 'Rice', hsn: '1006', price: 640, qty: 1 }];
  var active = orderWith(activeItems, '');
  var cancelled = orderWith(activeItems, '');
  cancelled.id = 9002;
  cancelled.status = 'cancelled';

  var reconciliation = reports.getGstReconciliation({
    products: [],
    customers: [],
    orders: [active, cancelled]
  });

  assert.equal(reconciliation.totalChecked, 1);
  assert.equal(reconciliation.mismatchCount, 0);
  assert.equal(reconciliation.totalDelta, 0);
  assert.deepEqual(reconciliation.rows[0], {
    orderId: 9001,
    date: '01/04/2022',
    customer: 'Characterization Customer',
    coupon: '',
    ledgerSubtotal: 640,
    ledgerDiscount: 0,
    ledgerTax: 32,
    ledgerTotal: 672,
    invoiceDiscount: 0,
    invoiceTax: 32,
    invoiceTotal: 672,
    delta: 0,
    matched: true
  });
});

test('printable invoice omits the reconciliation notice when its total matches the stored billed total', function () {
  var order = orderWith([{ id: 1, name: 'Rice', hsn: '1006', price: 640, qty: 1 }], '');
  var html = invoice.render(order);

  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});
