import { NextRequest, NextResponse } from "next/server";
import calendarData from "@/data/calendar.json";
import { fetchFmpRecords, hasFmpApiKey, readText } from "@/lib/fmp";

export const dynamic = "force-dynamic";

const countryCurrencies: Record<string, string> = {
  Australia: "AUD",
  Canada: "CAD",
  "Euro Area": "EUR",
  Japan: "JPY",
  "United Kingdom": "GBP",
  "United States": "USD",
  US: "USD",
};

function formatDateTime(value: string) {
  const dateMatch = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  const timeMatch = /(?:T|\s)(\d{2}):(\d{2})/.exec(value);
  if (!dateMatch) return undefined;

  let time = "All day";
  if (timeMatch) {
    const hour = Number(timeMatch[1]);
    const minute = timeMatch[2];
    const suffix = hour >= 12 ? "PM" : "AM";
    time = `${hour % 12 || 12}:${minute} ${suffix}`;
  }
  return { date: dateMatch[1], time };
}

function normalizeImpact(value: string | undefined): "high" | "medium" | "low" {
  const impact = value?.toLowerCase();
  if (impact?.includes("high")) return "high";
  if (impact?.includes("medium")) return "medium";
  return "low";
}

export async function GET(request: NextRequest) {
  if (!hasFmpApiKey()) {
    return NextResponse.json({ mode: "demo", updatedAt: null, data: calendarData });
  }

  try {
    const from = new Date().toISOString().slice(0, 10);
    const end = new Date();
    end.setUTCDate(end.getUTCDate() + 7);
    const to = end.toISOString().slice(0, 10);
    const revalidateSeconds = request.nextUrl.searchParams.get("refresh") === "1" ? 0 : 3600;
    const records = await fetchFmpRecords("economic-calendar", { from, to }, revalidateSeconds);
    const data = records.flatMap((record, index) => {
      const event = readText(record, "event");
      const dateTimeValue = readText(record, "date");
      const dateTime = dateTimeValue ? formatDateTime(dateTimeValue) : undefined;
      if (!event || !dateTime) return [];
      const country = readText(record, "country") ?? "";
      const currency = readText(record, "currency") ?? countryCurrencies[country] ?? country.slice(0, 3).toUpperCase();

      return [{
        id: `${dateTime.date}-${currency}-${index}`,
        date: dateTime.date,
        time: dateTime.time,
        currency,
        event,
        impact: normalizeImpact(readText(record, "impact")),
        forecast: readText(record, "estimate", "forecast") ?? "—",
        previous: readText(record, "previous") ?? "—",
        actual: readText(record, "actual") ?? "—",
      }];
    });
    data.sort((left, right) => `${left.date} ${left.time}`.localeCompare(`${right.date} ${right.time}`));

    return NextResponse.json({ mode: "live", updatedAt: new Date().toISOString(), data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown FMP calendar error.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
