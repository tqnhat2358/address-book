// Gọi API backend. Lỗi ném ra có dạng { status, code, message, errors } theo định dạng chung của server.
export async function http(path, { method = 'GET', body, headers } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json', ...headers } : headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw {
      status: res.status,
      code: json?.code || 'NETWORK_ERROR',
      message: json?.message || 'Không gọi được máy chủ',
      errors: json?.errors || [],
    };
  }
  return json.data;
}
