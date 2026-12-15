import * as service from "./recurring.service.js";

const toDto = (r) => ({
  id: r._id.toString(),
  type: r.type,
  amountPaisa: r.amountPaisa,
  category: { id: r.category._id.toString(), name: r.category.name, color: r.category.color },
  description: r.description,
  frequency: r.frequency,
  startDate: r.startDate,
  endDate: r.endDate,
  nextRunAt: r.nextRunAt,
  lastRunAt: r.lastRunAt,
  active: r.active,
});

export async function list(req, res) {
  res.json({ data: (await service.listRules(req.user.id)).map(toDto) });
}
export async function create(req, res) {
  res.status(201).json({ data: toDto(await service.createRule(req.user.id, req.valid.body)) });
}
export async function update(req, res) {
  res.json({ data: toDto(await service.updateRule(req.user.id, req.valid.params.id, req.valid.body)) });
}
export async function remove(req, res) {
  await service.deleteRule(req.user.id, req.valid.params.id);
  res.status(204).end();
}