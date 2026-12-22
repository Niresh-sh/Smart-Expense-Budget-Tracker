import { getForecast } from "./forecast.service.js";
import { listAnomalies } from "./anomaly.service.js";
import { getInsight, generateInsight } from "./insight.service.js";
import { llmConfigured } from "../../providers/llm/index.js";
import { parseTransaction } from "./parse.service.js";

export async function forecast(req, res) {
  res.json({ data: await getForecast(req.user.id, req.valid.query.month) });
}
export async function anomalies(req, res) {
  res.json({ data: await listAnomalies(req.user.id) });
}

export async function getInsightHandler(req, res) {
  res.json({ data: await getInsight(req.user.id, req.valid.query.month) });
}
export async function generateInsightHandler(req, res) {
  res.json({ data: await generateInsight(req.user.id, req.valid.body.month) });
}

export async function parseHandler(req, res) {
  res.json({ data: await parseTransaction(req.user.id, req.valid.body.text) });
}
export function status(req, res) {
  res.json({ data: { llmEnabled: llmConfigured } });
}