import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { resolve } from "node:path";
test("Simulated provider requests check amount, confirm once and notify both numbers with Sender ID", async (t) => {
  const dir = fs.mkdtempSync(resolve(".test-"));
  Object.assign(process.env, {
    DATA_DIR: dir,
    PAYMENT_MODE: "zenopay",
    NODE_ENV: "test",
    ZENO_API_KEY: "fake-test",
    SMS_PROVIDER: "beem",
    SMS_SENDER: "TEST",
    SMS_KEY: "example",
    SMS_SECRET: "mock",
    ADMIN_PHONE: "255700000000",
    PUBLIC_URL: "https://example.test",
    SMTP_URL: "",
  });
  const { initiate, reconcile, processQueue } = await import("../services.js");
  const { run, one } = await import("../db.js");
  const buyer = "255711111111";
  run(
    "INSERT INTO slots VALUES('s','2032-12-12T10:00',30,'https://meet.google.com/abc-defg-hij')",
  );
  run(
    "INSERT INTO orders VALUES('order','guest','session','s','Ushauri',50000,?,'M-Pesa',?,'pending',1,NULL,'zenopay')",
    buyer,
    JSON.stringify({ name: "Test", email: "test@example.org" }),
  );
  const o = one("SELECT * FROM orders");
  let amount = 100,
    recipients = [];
  t.mock.method(globalThis, "fetch", async (url, req) => {
    if (url.endsWith("/send")) {
      const sms = JSON.parse(req.body);
      assert.equal(sms.source_addr, "TEST");
      assert.match(sms.message, /2032-12-12/);
      recipients.push(sms.recipients[0].dest_addr);
      return Response.json({ successful: true });
    }
    if (req.method === "POST") {
      assert.equal(JSON.parse(req.body).amount, 50000);
      return Response.json({ status: "success" });
    }
    return Response.json({
      data: [{ order_id: o.id, amount, payment_status: "COMPLETED" }],
    });
  });
  await initiate(o);
  await reconcile(o);
  assert.equal(one("SELECT status FROM orders").status, "pending");
  amount = o.amount;
  await reconcile(o);
  await reconcile(o);
  assert.equal(one("SELECT status FROM orders").status, "paid");
  await processQueue();
  assert.deepEqual(recipients.sort(), [process.env.ADMIN_PHONE, buyer]);
  fs.rmSync(dir, { recursive: true, force: true });
});
