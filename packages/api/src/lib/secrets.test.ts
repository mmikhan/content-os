import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

import { decryptSecret, encryptSecret } from "./secrets";

const encryptionKey = randomBytes(32).toString("base64");
const options = { encryptionKey, owner: "workspace-a" };

test("returns the original secret and hides it at rest", () => {
  const encrypted = encryptSecret("sk-test-123", options);
  assert.ok(!encrypted.includes("sk-test-123"));
  assert.equal(decryptSecret(encrypted, options), "sk-test-123");
  assert.notEqual(encryptSecret("sk-test-123", options), encrypted);
});

test("refuses another owner, another key and changed data", () => {
  const encrypted = encryptSecret("sk-test-123", options);
  const otherKey = randomBytes(32).toString("base64");
  assert.throws(() =>
    decryptSecret(encrypted, { ...options, owner: "workspace-b" })
  );
  assert.throws(() =>
    decryptSecret(encrypted, { ...options, encryptionKey: otherKey })
  );
  assert.throws(() => decryptSecret(`${encrypted.slice(0, -2)}AA`, options));
});

test("refuses a short encryption key", () => {
  assert.throws(() =>
    encryptSecret("secret", { encryptionKey: "c2hvcnQ=", owner: "a" })
  );
});
