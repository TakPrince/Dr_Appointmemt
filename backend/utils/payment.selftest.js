import assert from "node:assert/strict";
import { isValidPaymentRequest, orderMatchesAppointment } from "./payment.js";

const id = "507f1f77bcf86cd799439011";
assert.equal(isValidPaymentRequest(id, 250), true);
assert.equal(isValidPaymentRequest(undefined, 250), false);
assert.equal(isValidPaymentRequest(id, 0), false);
assert.equal(
  orderMatchesAppointment({ order_status: "PAID", order_amount: 250 }, 250),
  true
);
assert.equal(
  orderMatchesAppointment({ order_status: "ACTIVE", order_amount: 250 }, 250),
  false
);
assert.equal(
  orderMatchesAppointment({ order_status: "PAID", order_amount: 300 }, 250),
  false
);

console.log("Payment validation self-check passed");
