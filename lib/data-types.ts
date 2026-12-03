export type Pair = "EUR/USD" | "GBP/USD" | "USD/JPY" | "AUD/USD";
export type Timeframe = "1H" | "4H" | "1D" | "1W" | "1M";
export type Impact = "high" | "medium" | "low";
export type DataMode = "demo" | "live";

export interface MarketQuote {
  price: string;
  change: string;
  direction: "up" | "down";
  high: string;
  low: string;
  series: Record<Timeframe, number[]>;
}

export interface NewsStory {
  id: string;
  category: string;
  title: string;
  summary: string;
  time: string;
  symbols: string[];
  sentiment?: string;
  source?: string;
  url?: string;
}

export interface CalendarEvent {
  id: string;
  date: string;
  time: string;
  currency: string;
  event: string;
  impact: Impact;
  forecast: string;
  previous: string;
  actual: string;
}
