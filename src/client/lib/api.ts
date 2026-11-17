export const getJson = async <T>(url: string, body?: unknown): Promise<T> => {
  const res = await fetch(
    url,
    body === undefined
      ? undefined
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
  );
  if (!res.ok) {
    const detail: { message?: string } = await res.json().catch(() => ({}));
    throw new Error(detail.message ?? `Request failed (${res.status})`);
  }
  const data: T = await res.json();
  return data;
};
