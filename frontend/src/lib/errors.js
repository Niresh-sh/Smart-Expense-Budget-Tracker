export function errorInfo(err) {
  const data = err.response?.data;
  if (!data) {
    return { message: "Cannot reach the server. Check your connection.", fields: {}, code: undefined };
  }
  const fields = {};
  for (const e of data.errors ?? []) fields[e.path] = e.message;
  return { message: data.message ?? "Something went wrong", fields, code: data.code };
}