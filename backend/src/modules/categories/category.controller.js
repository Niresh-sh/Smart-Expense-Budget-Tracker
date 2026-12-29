import * as service from "./category.service.js";

const toDto = (c) => ({
  id: c._id.toString(),
  name: c.name,
  type: c.type,
  color: c.color,
  isSystem: c.user == null,
});

export async function list(req, res) {
  const cats = await service.listCategories(req.user.id);
  res.json({ data: cats.map(toDto) });
}
export async function create(req, res) {
  const cat = await service.createCategory(req.user.id, req.valid.body);
  res.status(201).json({ data: toDto(cat) });
}
export async function update(req, res) {
  const cat = await service.updateCategory(req.user.id, req.valid.params.id, req.valid.body);
  res.json({ data: toDto(cat) });
}
export async function remove(req, res) {
  await service.deleteCategory(req.user.id, req.valid.params.id);
  res.status(204).end();
}