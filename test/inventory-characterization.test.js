var test = require('node:test');
var assert = require('node:assert/strict');

var inventory = require('../lib/inventory');
var orders = require('../lib/orders');

function product(stock, reserved) {
  return {
    id: 1,
    name: 'Characterization Rice',
    stock: stock,
    reserved: reserved || 0
  };
}

test('inventory check permits quantities below sellable stock', function () {
  var products = [product(5, 2)];

  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 2 }]), { ok: true });
});

test('inventory check permits the final sellable unit', function () {
  var products = [product(5, 2)];

  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 3 }]), { ok: true });
});

test('cancelling an order with stored id line items restores physical stock', function () {
  var db = {
    products: [product(4, 1)],
    customers: [],
    orders: [{
      id: 8001,
      paymentMode: 'cash',
      status: 'completed',
      items: [{ id: 1, qty: 2 }],
      total: 100
    }]
  };

  var result = orders.cancel(db, 8001, 'Characterization cancellation');

  assert.equal(result.ok, true);
  assert.equal(result.order.status, 'cancelled');
  assert.equal(db.products[0].stock, 6);
  assert.equal(db.products[0].reserved, 1);
});

test('CURRENT BEHAVIOUR: inventory release reduces reserved stock rather than restoring physical stock', function () {
  var products = [product(4, 3)];

  inventory.release(products, [{ productId: 1, qty: 2 }]);

  assert.equal(products[0].stock, 4);
  assert.equal(products[0].reserved, 1);
});
