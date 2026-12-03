import { NextRequest, NextResponse } from "next/server";
import newsData from "@/data/news.json";
import { fetchFmpRecords, hasFmpApiKey, readText } from "@/lib/fmp";

export const dynamic = "force-dynamic";

function symbolLabel(value: string) {
  const symbol = value.replace("/", "").toUpperCase();
  return /^[A-Z]{6}$/.test(symbol) ? `${symbol.slice(0, 3)}/${symbol.slice(3)}` : symbol;
}

function publishedLabel(value: string | undefined) {
  if (!value) {
    return "Recently";
  }
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) {
    return "Recently";
  }
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} hr ago` : `${Math.floor(hours / 24)} days ago`;
}

function safeUrl(value: string | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

export async function GET(request: NextRequest) {
  if (!hasFmpApiKey()) {
    return NextResponse.json({ mode: "demo", updatedAt: null, data: newsData });
  }

  try {
    const articles = await fetchFmpRecords("news/forex-latest", {
      symbols: "EURUSD,GBPUSD,USDJPY,AUDUSD",
      limit: "20",
    }, request.nextUrl.searchParams.get("refresh") === "1" ? 0 : 1800);
    const data = articles.flatMap((article, index) => {
      const title = readText(article, "title");
      if (!title) return [];
      const symbols = (readText(article, "symbol", "symbols") ?? "")
        .split(",")
        .map((symbol) => symbolLabel(symbol.trim()))
        .filter(Boolean);
      const source = readText(article, "site", "source");
      const published = readText(article, "publishedDate", "publishedAt");
      const summary = readText(article, "text", "summary", "content") ?? title;
      const url = safeUrl(readText(article, "url", "link"));

      return [{
        id: `${published ?? "news"}-${index}-${title.slice(0, 18)}`,
        category: "FX news",
        title,
        summary: summary.length > 220 ? `${summary.slice(0, 217).trimEnd()}…` : summary,
        time: publishedLabel(published),
        symbols,
        sentiment: "neutral",
        source,
        url,
      }];
    });

    return NextResponse.json({ mode: "live", updatedAt: new Date().toISOString(), data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown FMP news error.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
