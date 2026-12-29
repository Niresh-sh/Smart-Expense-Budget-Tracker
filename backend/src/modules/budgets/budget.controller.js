import * as service from "./budget.service.js";

const toDto = (b) => ({
  id: b._id.toString(),
  category: { id: b.category._id.toString(), name: b.category.name, color: b.category.color },
  amountPaisa: b.amountPaisa,
  period: b.period,
});

export async function list(req, res) {
  const budgets = await service.listBudgets(req.user.id);
  res.json({ data: budgets.map(toDto) });
}
export async function create(req, res) {
  const b = await service.createBudget(req.user.id, req.valid.body);
  res.status(201).json({ data: toDto(b) });
}
export async function update(req, res) {
  const b = await service.updateBudget(req.user.id, req.valid.params.id, req.valid.body);
  res.json({ data: toDto(b) });
}
export async function remove(req, res) {
  await service.deleteBudget(req.user.id, req.valid.params.id);
  res.status(204).end();
}
export async function status(req, res) {
  res.json({ data: await service.getBudgetStatus(req.user.id, req.valid.query.month) });
}