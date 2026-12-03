import { NextRequest, NextResponse } from "next/server";
import marketData from "@/data/market.json";
import { fetchFmpRecords, hasFmpApiKey, readNumber } from "@/lib/fmp";

const pairs = ["EUR/USD", "GBP/USD", "USD/JPY", "AUD/USD"] as const;
const timeframes = ["1H", "4H", "1D", "1W", "1M"] as const;
type Pair = (typeof pairs)[number];
type Timeframe = (typeof timeframes)[number];

const chartSettings: Record<Timeframe, { interval: string; days: number; points: number }> = {
  "1H": { interval: "1min", days: 1, points: 60 },
  "4H": { interval: "5min", days: 1, points: 48 },
  "1D": { interval: "1hour", days: 1, points: 24 },
  "1W": { interval: "4hour", days: 7, points: 42 },
  "1M": { interval: "1day", days: 30, points: 30 },
};

function isPair(value: string | null): value is Pair {
  return value !== null && pairs.some((pair) => pair === value);
}

function isTimeframe(value: string | null): value is Timeframe {
  return value !== null && timeframes.some((timeframe) => timeframe === value);
}

function dateOffset(days: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

function formatPrice(value: number, pair: Pair) {
  return value.toFixed(pair === "USD/JPY" ? 3 : 5);
}

export async function GET(request: NextRequest) {
  const search = request.nextUrl.searchParams;
  const pairValue = search.get("pair") ?? "EUR/USD";
  const timeframeValue = search.get("timeframe") ?? "1D";
  const forceRefresh = search.get("refresh") === "1";

  if (!isPair(pairValue) || !isTimeframe(timeframeValue)) {
    return NextResponse.json({ error: "Unsupported currency pair or timeframe." }, { status: 400 });
  }

  if (!hasFmpApiKey()) {
    return NextResponse.json({
      mode: "demo",
      updatedAt: null,
      quotes: marketData,
      data: marketData[pairValue],
    });
  }

  try {
    const symbol = pairValue.replace("/", "");
    const settings = chartSettings[timeframeValue];
    const [quotes, candles] = await Promise.all([
      fetchFmpRecords("quote", { symbol: "EURUSD,GBPUSD,USDJPY,AUDUSD" }, forceRefresh ? 0 : 900),
      fetchFmpRecords(`historical-chart/${settings.interval}`, {
        symbol,
        from: dateOffset(settings.days),
        to: new Date().toISOString().slice(0, 10),
      }, forceRefresh ? 0 : 900),
    ]);

    const quote = quotes.find((item) => item.symbol === symbol);
    const price = quote ? readNumber(quote, "price") : undefined;
    const change = quote ? readNumber(quote, "changePercentage") : undefined;
    if (!quote || price === undefined || change === undefined) {
      throw new Error(`FMP did not return a quote for ${pairValue}.`);
    }

    const prices = candles
      .map((candle) => ({
        date: typeof candle.date === "string" ? candle.date : "",
        close: readNumber(candle, "close"),
      }))
      .filter((candle): candle is { date: string; close: number } => candle.date !== "" && candle.close !== undefined)
      .sort((left, right) => left.date.localeCompare(right.date))
      .slice(-settings.points)
      .map((candle) => candle.close);

    if (prices.length < 2) {
      throw new Error(`FMP did not return enough chart data for ${pairValue}.`);
    }

    const minimum = Math.min(...prices);
    const maximum = Math.max(...prices);
    const spread = maximum - minimum;
    const series = prices.map((value) =>
      spread === 0 ? 50 : Math.round(10 + ((value - minimum) / spread) * 80),
    );
    const liveQuotes = Object.fromEntries(pairs.map((item) => {
      const itemSymbol = item.replace("/", "");
      const itemQuote = quotes.find((entry) => entry.symbol === itemSymbol);
      const itemPrice = itemQuote ? readNumber(itemQuote, "price") : undefined;
      const itemChange = itemQuote ? readNumber(itemQuote, "changePercentage") : undefined;
      if (!itemQuote || itemPrice === undefined || itemChange === undefined) {
        throw new Error(`FMP did not return a quote for ${item}.`);
      }

      const itemHigh = readNumber(itemQuote, "dayHigh", "high");
      const itemLow = readNumber(itemQuote, "dayLow", "low");
      return [item, {
        ...marketData[item],
        price: formatPrice(itemPrice, item),
        change: `${itemChange >= 0 ? "+" : ""}${itemChange.toFixed(2)}%`,
        direction: itemChange >= 0 ? "up" : "down",
        high: formatPrice(itemHigh ?? itemPrice, item),
        low: formatPrice(itemLow ?? itemPrice, item),
      }];
    }));
    const high = quote ? readNumber(quote, "dayHigh", "high") : undefined;
    const low = quote ? readNumber(quote, "dayLow", "low") : undefined;

    return NextResponse.json({
      mode: "live",
      updatedAt: new Date().toISOString(),
      quotes: liveQuotes,
      data: {
        price: formatPrice(price, pairValue),
        change: `${change >= 0 ? "+" : ""}${change.toFixed(2)}%`,
        direction: change >= 0 ? "up" : "down",
        high: formatPrice(high ?? Math.max(...prices), pairValue),
        low: formatPrice(low ?? Math.min(...prices), pairValue),
        series: {
          ...marketData[pairValue].series,
          [timeframeValue]: series,
        },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown FMP market data error.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
