import assert from "node:assert/strict";
import { purposeError } from "./userController.js";

assert.equal(
  purposeError("login", false),
  "No account found. Please create an account first."
);
assert.equal(purposeError("login", true), null);
assert.equal(
  purposeError("signup", true),
  "Account already exists. Please log in."
);
assert.equal(purposeError("signup", false), null);
assert.equal(purposeError("other", false), "Invalid request");

console.log("Auth purpose self-check passed");
