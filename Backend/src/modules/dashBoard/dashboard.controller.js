import {getDashboard} from "./dashBoard.service.js";

export async function dashboard(req, res) {
  const { month, months } = req.valid.query;
  res.json({ data: await getDashboard(req.user.id, month, months) });
}