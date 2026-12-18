import assert from "node:assert/strict";
import { normalizePhone, isValidPhone, generateOtp, hashOtp } from "./otp.js";

process.env.JWT_Secret = "test-secret";

assert.equal(normalizePhone("+91 98765 43210"), "9876543210");
assert.equal(normalizePhone("9876543210"), "9876543210");
assert.equal(isValidPhone("9876543210"), true);
assert.equal(isValidPhone("12345"), false);

assert.match(generateOtp(), /^\d{6}$/);
assert.equal(hashOtp("9876543210", "123456"), hashOtp("9876543210", "123456"));
assert.notEqual(
  hashOtp("9876543210", "123456"),
  hashOtp("9876543210", "654321")
);

console.log("OTP helpers self-check passed");
