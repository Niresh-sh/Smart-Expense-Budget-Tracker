import * as service from "./transaction.service.js";

const toDto = (t) => ({
  id: t._id.toString(),
  type: t.type,
  amountPaisa: t.amountPaisa,
  category: t.category?._id
    ? { id: t.category._id.toString(), name: t.category.name, color: t.category.color }
    : t.category?.toString(),
  description: t.description,
  date: t.date,
  source: t.source,
  createdAt: t.createdAt,
  anomaly: t.anomaly?.flagged ? { medianPaisa: t.anomaly.medianPaisa, ratio: t.anomaly.ratio } : null,
});

export async function list(req, res) {
  const { items, ...meta } = await service.listTransactions(req.user.id, req.valid.query);
  res.json({ data: items.map(toDto), ...meta });
}
export async function create(req, res) {
  const tx = await service.createTransaction(req.user.id, req.valid.body);
  res.status(201).json({ data: toDto(tx) });
}
export async function getOne(req, res) {
  const tx = await service.getTransaction(req.user.id, req.valid.params.id);
  res.json({ data: toDto(tx) });
}
export async function update(req, res) {
  const tx = await service.updateTransaction(req.user.id, req.valid.params.id, req.valid.body);
  res.json({ data: toDto(tx) });
}
export async function remove(req, res) {
  await service.deleteTransaction(req.user.id, req.valid.params.id);
  res.status(204).end();
}