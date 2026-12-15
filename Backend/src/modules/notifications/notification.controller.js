import * as service from "./notification.service.js";

const toDto = (n) => ({
  id: n._id.toString(),
  type: n.type,
  title: n.title,
  message: n.message,
  data: n.data,
  read: n.readAt != null,
  readAt: n.readAt,
  createdAt: n.createdAt,
});

export async function list(req, res) {
  const { items, ...meta } = await service.listNotifications(req.user.id, req.valid.query);
  res.json({ data: items.map(toDto), ...meta });
}
export async function count(req, res) {
  res.json({ data: { unread: await service.unreadCount(req.user.id) } });
}
export async function read(req, res) {
  res.json({ data: toDto(await service.markRead(req.user.id, req.valid.params.id)) });
}
export async function readAll(req, res) {
  await service.markAllRead(req.user.id);
  res.status(204).end();
}
export async function getPrefs(req, res) {
  res.json({ data: await service.getPreferences(req.user.id) });
}
export async function setPrefs(req, res) {
  res.json({ data: await service.updatePreferences(req.user.id, req.valid.body) });
}