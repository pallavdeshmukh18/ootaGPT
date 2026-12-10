const base = "/api";
export async function api<T = any>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new Error(
      "Cannot reach OotaGPT API. Start the backend and check its database connection.",
    );
  }
  const json = await response.json();
  if (!response.ok || !json.success)
    throw new Error(json.message || "Request failed");
  return json.data;
}
export const today = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
export const before = (n: number) =>
  new Date(Date.parse(today() + "T12:00:00Z") - n * 86400000)
    .toISOString()
    .slice(0, 10);
export const number = (n: number = 0, d = 1) =>
  n.toLocaleString("en-IN", { maximumFractionDigits: d });
