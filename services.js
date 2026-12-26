import { one, many, run, transaction } from "./db.js";
import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";
const env = process.env;
export const production = env.NODE_ENV === "production";
export const mode = env.PAYMENT_MODE || "disabled";
if (
  !["disabled", "demo", "zenopay"].includes(mode) ||
  (production && mode === "demo")
)
  throw Error("Invalid PAYMENT_MODE");
const base = "https://zenopaymobile.com/api/payments/";
async function gateway(path, body) {
  const response = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": env.ZENO_API_KEY,
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
    redirect: "error",
  });
  if (body && [400, 401, 403, 422].includes(response.status))
    return { status: "error" };
  if (!response.ok) throw Error("Gateway");
  return response.json();
}
export async function initiate(order) {
  const d = JSON.parse(order.detail);
  const result = await gateway("mobile_money_tanzania", {
    order_id: order.id,
    buyer_name: d.name || "Msomaji",
    buyer_email: d.email || env.SALES_EMAIL,
    buyer_phone: "0" + order.phone.slice(-9),
    amount: order.amount,
    webhook_url: env.PUBLIC_URL + "/api/webhook",
  });
  if (result.status === "error")
    run(
      "UPDATE orders SET status='failed' WHERE id=? AND status='pending'",
      order.id,
    );
}
export function notify(order, label) {
  const slot = one("SELECT * FROM slots WHERE id=?", order.item);
  const d = JSON.parse(order.detail);
  const body = `${label}: ${d.name}, ${slot.start.replace("T", " ")} EAT (${slot.duration} min). ${slot.meet}`;
  run(
    "UPDATE notices SET state='cancelled' WHERE booking=? AND state='waiting'",
    order.id,
  );
  for (const [channel, dest] of [
    ["sms", order.phone],
    ["sms", env.ADMIN_PHONE],
    ["email", d.email],
  ]) {
    if (dest)
      run(
        "INSERT INTO notices(id,channel,dest,body,next,state,booking) VALUES(?,?,?,?,?,?,?)",
        randomUUID(),
        channel,
        dest,
        body,
        Date.now(),
        mode === "demo" ? "demo" : "waiting",
        order.id,
      );
  }
}
export function settle(id) {
  transaction(() => {
    const order = one(
      "SELECT * FROM orders WHERE id=? AND status='pending' AND mode=?",
      id,
      mode,
    );
    if (!order) return;
    run("UPDATE orders SET status='paid',paid=? WHERE id=?", Date.now(), id);
    if (order.kind === "session") notify(order, "Miadi imethibitishwa");
  });
}
export function verified(row, order) {
  return (
    row?.order_id === order.id &&
    row.payment_status === "COMPLETED" &&
    Number(row.amount) === order.amount &&
    (!row.currency || row.currency === "TZS")
  );
}
const busy = new Set();
export async function reconcile(order) {
  if (
    !order ||
    mode !== "zenopay" ||
    order.mode !== mode ||
    order.status !== "pending" ||
    busy.has(order.id)
  )
    return;
  busy.add(order.id);
  try {
    const result = await gateway(
      "order-status?order_id=" + encodeURIComponent(order.id),
    );
    const row = result.data?.find((r) => r.order_id === order.id);
    if (verified(row, order)) settle(order.id);
    else if (row?.payment_status === "FAILED")
      run(
        "UPDATE orders SET status='failed' WHERE id=? AND status='pending'",
        order.id,
      );
  } finally {
    busy.delete(order.id);
  }
}
async function sms(n) {
  if (!env.SMS_SENDER || !env.SMS_KEY) throw Error("SMS");
  const to = n.dest.replace(/\D/g, "").replace(/^0/, "255");
  const beem = env.SMS_PROVIDER === "beem";
  if (!beem && !env.SMS_URL?.startsWith("https://")) throw Error("SMS URL");
  const authorization = beem
    ? "Basic " +
      Buffer.from(env.SMS_KEY + ":" + env.SMS_SECRET).toString("base64")
    : "Bearer " + env.SMS_KEY;
  const response = await fetch(
    beem ? "https://apisms.beem.africa/v1/send" : env.SMS_URL,
    {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: {
        "Content-Type": "application/json",
        Authorization: authorization,
        "Idempotency-Key": n.id,
      },
      body: JSON.stringify(
        beem
          ? {
              source_addr: env.SMS_SENDER,
              schedule_time: "",
              encoding: 0,
              message: n.body,
              recipients: [{ recipient_id: 1, dest_addr: to }],
            }
          : { sender_id: env.SMS_SENDER, to, message: n.body },
      ),
    },
  );
  if (!response.ok || (beem && !(await response.json()).successful))
    throw Error("SMS failed");
}
let working = false;
export async function processQueue() {
  if (working || mode !== "zenopay") return;
  working = true;
  try {
    for (const n of many(
      "SELECT * FROM notices WHERE state='waiting' AND next<=? ORDER BY next LIMIT 10",
      Date.now(),
    )) {
      try {
        if (n.channel === "email") {
          if (!env.SMTP_URL || !env.MAIL_FROM) throw Error("SMTP");
          await nodemailer.createTransport(env.SMTP_URL).sendMail({
            from: env.MAIL_FROM,
            to: n.dest,
            subject: "Miadi ya ushauri",
            text: n.body,
          });
        } else await sms(n);
        run("UPDATE notices SET state='sent' WHERE id=?", n.id);
      } catch {
        run(
          "UPDATE notices SET attempts=attempts+1,next=?,state=? WHERE id=?",
          Date.now() + 60000 * 2 ** n.attempts,
          n.attempts >= 5 ? "failed" : "waiting",
          n.id,
        );
      }
    }
  } finally {
    working = false;
  }
}
