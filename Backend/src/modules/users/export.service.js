import { User } from "./user.model.js";
import { Category } from "../categories/category.model.js";
import { Transaction } from "../transactions/transaction.model.js";
import { Budget } from "../budgets/budget.model.js";
import { RecurringRule } from "../recurring/recurring.model.js";
import { Insight } from "../ai/insight.model.js";
import { Payment } from "../billing/payment.model.js";
import { Notification } from "../notifications/notification.model.js";

const MAX_TRANSACTIONS = 100_000;
const rupees = (paisa) => Number((paisa / 100).toFixed(2));

export async function buildExport(userId) {
  const user = await User.findById(userId).lean(); // the password hash is never selected
  const [categories, transactions, budgets, rules, insights, payments, notifications] = await Promise.all([
    Category.find({ user: userId }).lean(),
    Transaction.find({ user: userId }).sort({ date: -1 }).limit(MAX_TRANSACTIONS).populate("category", "name").lean(),
    Budget.find({ user: userId }).populate("category", "name").lean(),
    RecurringRule.find({ user: userId }).populate("category", "name").lean(),
    Insight.find({ user: userId }).lean(),
    Payment.find({ user: userId }).sort({ createdAt: -1 }).lean(),
    Notification.find({ user: userId }).sort({ createdAt: -1 }).limit(500).lean(),
  ]);

  return {
    format: "smart-tracker-export-v1",
    exportedAt: new Date().toISOString(),
    truncated: transactions.length === MAX_TRANSACTIONS,
    profile: {
      name: user.name,
      email: user.email,
      role: user.role,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt,
      plan: user.plan,
      preferences: user.preferences,
    },
    customCategories: categories.map((c) => ({ name: c.name, type: c.type, color: c.color })),
    transactions: transactions.map((t) => ({
      date: t.date,
      type: t.type,
      amountPaisa: t.amountPaisa,
      amount: rupees(t.amountPaisa),
      category: t.category?.name ?? null,
      description: t.description,
      source: t.source,
    })),
    budgets: budgets.map((b) => ({ category: b.category?.name ?? null, amountPaisa: b.amountPaisa, amount: rupees(b.amountPaisa), period: b.period })),
    recurringRules: rules.map((r) => ({
      type: r.type,
      amountPaisa: r.amountPaisa,
      amount: rupees(r.amountPaisa),
      category: r.category?.name ?? null,
      description: r.description,
      frequency: r.frequency,
      startDate: r.startDate,
      endDate: r.endDate,
      active: r.active,
    })),
    insights: insights.map((i) => ({ period: i.period, narrative: i.narrative, source: i.source, generatedAt: i.generatedAt })),
    payments: payments.map((p) => ({
      plan: p.planId,
      amountPaisa: p.amountPaisa,
      amount: rupees(p.amountPaisa),
      status: p.status,
      createdAt: p.createdAt,
      paidAt: p.paidAt ?? null,
      orderReference: p.purchaseOrderId,
      providerTransactionId: p.providerTransactionId ?? null,
    })),
    notifications: notifications.map((n) => ({ type: n.type, title: n.title, message: n.message, createdAt: n.createdAt })),
  };
}