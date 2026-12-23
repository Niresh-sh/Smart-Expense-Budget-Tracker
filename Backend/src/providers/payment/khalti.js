import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { AppError } from "../../utils/AppError.js";

const BASE = { sandbox: "https://dev.khalti.com/api/v2", production: "https://khalti.com/api/v2" };

async function call(path, body) {
  if (!env.KHALTI_SECRET_KEY) throw new AppError("Payments are not available right now", 503, "PAYMENTS_NOT_CONFIGURED");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(`${BASE[env.KHALTI_ENV]}${path}`, {
      method: "POST",
      headers: { Authorization: `key ${env.KHALTI_SECRET_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    return { ok: res.ok, status: res.status, data: await res.json().catch(() => null) };
  } catch {
    throw new AppError("Could not reach the payment service", 502, "PAYMENT_UNREACHABLE");
  } finally {
    clearTimeout(timer);
  }
}

export const khalti = {
  name: "khalti",
  configured: Boolean(env.KHALTI_SECRET_KEY),

  async initiate({ purchaseOrderId, orderName, amountPaisa, returnUrl, websiteUrl }) {
    const { ok, status, data } = await call("/epayment/initiate/", {
      return_url: returnUrl,
      website_url: websiteUrl,
      amount: amountPaisa,
      purchase_order_id: purchaseOrderId,
      purchase_order_name: orderName,
    });
    if (!ok || !data?.pidx || !data?.payment_url) {
      logger.warn({ status, data }, "Khalti initiate failed"); // the key is never part of this
      throw new AppError("Could not start the payment. Please try again.", 502, "PAYMENT_INITIATE_FAILED");
    }
    return {
      pidx: data.pidx,
      paymentUrl: data.payment_url,
      expiresAt: data.expires_at ? new Date(data.expires_at) : new Date(Date.now() + 30 * 60 * 1000),
    };
  },

  // Khalti answers 400 for canceled and expired payments but still includes a status, so we read
  // the body whatever the HTTP code is. No status field means an error (bad key, unknown pidx).
  async lookup(pidx) {
    const { status, data } = await call("/epayment/lookup/", { pidx });
    if (!data?.status) {
      logger.warn({ status, data }, "Khalti lookup returned no status");
      throw new AppError("Could not confirm the payment right now. Please try again shortly.", 502, "PAYMENT_LOOKUP_FAILED");
    }
    return {
      status: data.status,
      totalAmountPaisa: Number(data.total_amount),
      transactionId: data.transaction_id ?? null,
      refunded: Boolean(data.refunded),
    };
  },
};