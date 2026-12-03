const FMP_BASE_URL = "https://financialmodelingprep.com/stable";

export function hasFmpApiKey() {
  return Boolean(process.env.FMP_API_KEY);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function fetchFmpRecords(
  endpoint: string,
  parameters: Record<string, string>,
  revalidateSeconds: number,
) {
  const apiKey = process.env.FMP_API_KEY;
  if (!apiKey) {
    throw new Error("FMP_API_KEY is not configured.");
  }

  const url = new URL(`${FMP_BASE_URL}/${endpoint}`);
  for (const [key, value] of Object.entries(parameters)) {
    url.searchParams.set(key, value);
  }
  url.searchParams.set("apikey", apiKey);

  const response = revalidateSeconds > 0
    ? await fetch(url, { next: { revalidate: revalidateSeconds } })
    : await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`FMP request failed with HTTP ${response.status}.`);
  }

  const payload: unknown = await response.json();
  if (!Array.isArray(payload) || !payload.every(isRecord)) {
    throw new Error("FMP returned an unexpected response format.");
  }

  return payload;
}

export function readText(record: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
    if (typeof value === "number" && Number.isFinite(value)) {
      return String(value);
    }
  }
  return undefined;
}

export function readNumber(record: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (value === null || value === undefined || value === "") {
      continue;
    }
    const number = typeof value === "number" ? value : Number(value);
    if (Number.isFinite(number)) {
      return number;
    }
  }
  return undefined;
}
