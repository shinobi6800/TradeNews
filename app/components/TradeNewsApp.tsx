"use client";

import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Clock3,
  Command,
  Globe2,
  LayoutDashboard,
  Menu,
  MoreHorizontal,
  Newspaper,
  RefreshCw,
  Search,
  Settings2,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import calendarData from "@/data/calendar.json";
import marketData from "@/data/market.json";
import newsData from "@/data/news.json";
import type { CalendarEvent, DataMode, Impact, MarketQuote, NewsStory, Pair, Timeframe } from "@/lib/data-types";

type Page = "overview" | "calendar" | "news";
type ImpactFilter = "all" | Impact;

const pairs = Object.keys(marketData) as Pair[];
const timeframes: Timeframe[] = ["1H", "4H", "1D", "1W", "1M"];
const pageCopy: Record<Page, { title: string; subtitle: string }> = {
  overview: {
    title: "Market overview",
    subtitle: "A clear view of what's moving and what matters next.",
  },
  calendar: {
    title: "Economic calendar",
    subtitle: "Plan around the data and decisions shaping the FX session.",
  },
  news: {
    title: "Market news",
    subtitle: "The latest context behind the moves across major currencies.",
  },
};

const labelSets: Record<Timeframe, string[]> = {
  "1H": ["9:00", "10:00", "11:00", "12:00", "1:00", "2:00"],
  "4H": ["12 AM", "4 AM", "8 AM", "12 PM", "4 PM", "8 PM"],
  "1D": ["12 AM", "4 AM", "8 AM", "12 PM", "4 PM", "8 PM"],
  "1W": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  "1M": ["Nov 03", "Nov 09", "Nov 15", "Nov 21", "Nov 27", "Dec 03"],
};

const currencyNames: Record<string, string> = {
  AUD: "Australian dollar",
  CAD: "Canadian dollar",
  EUR: "Euro",
  GBP: "British pound",
  JPY: "Japanese yen",
  USD: "US dollar",
};

function getChartPath(values: number[]) {
  const width = 780;
  const baseline = 198;
  const minimum = Math.min(...values) - 8;
  const maximum = Math.max(...values) + 8;
  const span = Math.max(maximum - minimum, 1);
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * width;
    const y = baseline - ((value - minimum) / span) * 156;
    return [x, y] as const;
  });
  const line = points
    .map(([x, y], index) => `${index === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
  const last = points.at(-1) ?? [width, baseline];
  return {
    line,
    area: `${line} L ${width} ${baseline} L 0 ${baseline} Z`,
    point: last,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMarketQuote(value: unknown): value is MarketQuote {
  if (!isRecord(value) || typeof value.price !== "string" || typeof value.change !== "string") {
    return false;
  }
  const series = value.series;
  if ((value.direction !== "up" && value.direction !== "down") || typeof value.high !== "string" || typeof value.low !== "string" || !isRecord(series)) {
    return false;
  }
  return timeframes.every((timeframe) =>
    Array.isArray(series[timeframe]) && series[timeframe].every((point: unknown) => typeof point === "number"),
  );
}

function isNewsStory(value: unknown): value is NewsStory {
  return isRecord(value)
    && typeof value.id === "string"
    && typeof value.category === "string"
    && typeof value.title === "string"
    && typeof value.summary === "string"
    && typeof value.time === "string"
    && Array.isArray(value.symbols)
    && value.symbols.every((symbol) => typeof symbol === "string");
}

function isCalendarEvent(value: unknown): value is CalendarEvent {
  return isRecord(value)
    && typeof value.id === "string"
    && typeof value.date === "string"
    && typeof value.time === "string"
    && typeof value.currency === "string"
    && typeof value.event === "string"
    && (value.impact === "high" || value.impact === "medium" || value.impact === "low")
    && typeof value.forecast === "string"
    && typeof value.previous === "string"
    && typeof value.actual === "string";
}

function requireMarketQuote(value: unknown, pair: Pair): MarketQuote {
  if (!isMarketQuote(value)) {
    throw new Error(`Local market fixture for ${pair} is invalid.`);
  }
  return value;
}

function requireItems<T>(value: unknown, isItem: (item: unknown) => item is T, label: string): T[] {
  if (!Array.isArray(value) || !value.every(isItem)) {
    throw new Error(`Local ${label} fixture is invalid.`);
  }
  return value.filter(isItem);
}

const initialQuotes: Record<Pair, MarketQuote> = {
  "EUR/USD": requireMarketQuote(marketData["EUR/USD"], "EUR/USD"),
  "GBP/USD": requireMarketQuote(marketData["GBP/USD"], "GBP/USD"),
  "USD/JPY": requireMarketQuote(marketData["USD/JPY"], "USD/JPY"),
  "AUD/USD": requireMarketQuote(marketData["AUD/USD"], "AUD/USD"),
};
const initialStories = requireItems<NewsStory>(newsData, isNewsStory, "news");
const initialEvents = requireItems<CalendarEvent>(calendarData, isCalendarEvent, "calendar");

function readApiError(payload: unknown, status: number) {
  return isRecord(payload) && typeof payload.error === "string"
    ? payload.error
    : `Request failed with status ${status}.`;
}

function formatEventDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "2-digit",
  });
}

function Sidebar({
  activePage,
  onNavigate,
  onSelectPair,
  quotes,
  calendarCount,
  dataState,
  mobileOpen,
  onClose,
}: {
  activePage: Page;
  onNavigate: (page: Page) => void;
  onSelectPair: (pair: Pair) => void;
  quotes: Record<Pair, MarketQuote>;
  calendarCount: number;
  dataState: "demo" | "live" | "error";
  mobileOpen: boolean;
  onClose: () => void;
}) {
  const navigation: {
    id: Page;
    label: string;
    icon: typeof LayoutDashboard;
  }[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "calendar", label: "Calendar", icon: CalendarDays },
    { id: "news", label: "Market news", icon: Newspaper },
  ];

  return (
    <>
      {mobileOpen && <button className="sidebar-backdrop" onClick={onClose} aria-label="Close menu" />}
      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <div className="brand-row">
          <div className="brand-mark"><Activity size={19} strokeWidth={2.2} /></div>
          <div className="brand-name">Trade<span>News</span></div>
          <button className="icon-button sidebar-close" onClick={onClose} aria-label="Close navigation">
            <X size={18} />
          </button>
        </div>

        <div className="workspace-switcher">
          <div className="workspace-icon"><Globe2 size={15} /></div>
          <div className="workspace-copy">
            <span>Workspace</span>
            <strong>Personal desk</strong>
          </div>
          <ChevronDown size={15} className="muted-icon" />
        </div>

        <div className="sidebar-section-label">Workspace</div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`nav-item ${activePage === id ? "nav-item-active" : ""}`}
              onClick={() => {
                onNavigate(id);
                onClose();
              }}
            >
              <Icon size={17} strokeWidth={1.8} />
              <span>{label}</span>
              {id === "calendar" && <span className="nav-count">{calendarCount}</span>}
            </button>
          ))}
        </nav>

        <div className="watchlist-heading">
          <div className="sidebar-section-label">Watchlist</div>
        </div>
        <div className="watchlist">
          {pairs.map((pair) => {
            const quote = quotes[pair];
            const [base, quoteCurrency] = pair.split("/");
            return (
              <button
                key={pair}
                className={`watchlist-item ${pair === "EUR/USD" ? "watchlist-default" : ""}`}
                onClick={() => {
                  onSelectPair(pair);
                  onNavigate("overview");
                  onClose();
                }}
              >
                <span className={`currency-badge currency-${base.toLowerCase()}`}>{base.slice(0, 1)}</span>
                <span className="watchlist-pair">
                  <strong>{base}<span>/{quoteCurrency}</span></strong>
                  <small>{quote.price}</small>
                </span>
                <span className={`watchlist-change ${quote.direction}`}>{quote.change}</span>
              </button>
            );
          })}
        </div>

        <div className="sidebar-spacer" />
        <div className="sidebar-bottom">
          <div className="demo-note">
            <span className="demo-note-icon"><Zap size={14} /></span>
              <span><strong>{dataState === "live" ? "FMP connected" : dataState === "error" ? "FMP connection issue" : "FMP key not set"}</strong><small>{dataState === "live" ? "Live feeds enabled" : dataState === "error" ? "Check feed status above" : "Using local JSON fixtures"}</small></span>
          </div>
          <div className="profile-button">
            <span className="avatar">TN</span>
            <span className="profile-copy"><strong>TradeNews</strong><small>Local workspace</small></span>
            <MoreHorizontal size={17} className="muted-icon" />
          </div>
        </div>
      </aside>
    </>
  );
}

function TopBar({
  activePage,
  searchOpen,
  setSearchOpen,
  searchQuery,
  setSearchQuery,
  notificationsOpen,
  setNotificationsOpen,
  dataLabel,
  dataState,
  updatedAt,
  onRefresh,
  onMenu,
}: {
  activePage: Page;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  notificationsOpen: boolean;
  setNotificationsOpen: (open: boolean) => void;
  dataLabel: string;
  dataState: "demo" | "live" | "error";
  updatedAt: string | null;
  onRefresh: () => void;
  onMenu: () => void;
}) {
  return (
    <header className="topbar">
      <div className="topbar-crumb">
        <button className="icon-button mobile-menu-button" onClick={onMenu} aria-label="Open navigation"><Menu size={19} /></button>
        <span className="crumb-root">TradeNews</span>
        <ChevronRight size={14} />
        <span className="crumb-current">{pageCopy[activePage].title}</span>
      </div>
      <div className="topbar-actions">
        {searchOpen && (
          <label className="search-field">
            <Search size={16} />
            <input
              autoFocus
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search events and stories..."
              aria-label="Search events and stories"
            />
            <button type="button" className="search-close" onClick={() => { setSearchOpen(false); setSearchQuery(""); }} aria-label="Close search">
              <X size={15} />
            </button>
          </label>
        )}
        <button
          className={`sample-pill sample-pill-${dataState}`}
          onClick={onRefresh}
          title={updatedAt ? `Last updated ${new Date(updatedAt).toLocaleTimeString()}` : "Refresh market data"}
          aria-label={`Refresh data. Current source: ${dataLabel}`}
        >
          <span />{dataLabel}<RefreshCw size={12} />
        </button>
        <button
          className={`icon-button ${searchOpen ? "icon-button-selected" : ""}`}
          onClick={() => setSearchOpen(!searchOpen)}
          aria-label="Search"
        >
          <Search size={18} />
        </button>
        <div className="notification-wrap">
          <button
            className={`icon-button notification-button ${notificationsOpen ? "icon-button-selected" : ""}`}
            onClick={() => setNotificationsOpen(!notificationsOpen)}
            aria-label="Notifications"
          >
            <Bell size={18} />
            <span className="notification-dot" />
          </button>
          {notificationsOpen && (
            <div className="notification-popover">
              <div className="popover-heading"><strong>Notifications</strong><button className="subtle-icon-button" onClick={() => setNotificationsOpen(false)} aria-label="Close notifications"><X size={15} /></button></div>
              <div className="notification-empty"><span className="notification-empty-icon"><Bell size={18} /></span><strong>You’re all caught up</strong><small>New market alerts will appear here.</small></div>
            </div>
          )}
        </div>
        <span className="avatar topbar-avatar">TN</span>
      </div>
    </header>
  );
}

function StatCard({
  title,
  value,
  note,
  icon: Icon,
  accent,
}: {
  title: string;
  value: string;
  note: ReactNode;
  icon: typeof Activity;
  accent: "green" | "blue" | "amber";
}) {
  return (
    <div className="stat-card">
      <div className={`stat-icon stat-icon-${accent}`}><Icon size={17} strokeWidth={1.9} /></div>
      <div className="stat-title">{title}</div>
      <strong className="stat-value">{value}</strong>
      <div className="stat-note">{note}</div>
    </div>
  );
}

function PriceChart({
  pair,
  timeframe,
  quote,
  dataMode,
  updatedAt,
  onPairChange,
  onTimeframeChange,
}: {
  pair: Pair;
  timeframe: Timeframe;
  quote: MarketQuote;
  dataMode: DataMode;
  updatedAt: string | null;
  onPairChange: (pair: Pair) => void;
  onTimeframeChange: (timeframe: Timeframe) => void;
}) {
  const chart = getChartPath(quote.series[timeframe]);
  const [base, quoteCurrency] = pair.split("/");
  const isPositive = quote.direction === "up";
  const pricePrecision = pair === "USD/JPY" ? 3 : 5;
  const axisStep = (Number(quote.high) - Number(quote.low)) / 3;
  const axisLabels = Array.from({ length: 5 }, (_, index) =>
    (Number(quote.price) + axisStep * (2 - index)).toFixed(pricePrecision),
  );

  return (
    <section className="panel chart-panel">
      <div className="panel-heading chart-heading">
        <div>
          <div className="section-kicker">PRICE ACTION</div>
          <div className="chart-title-row">
            <h2>{pair}</h2>
            <span className={`direction-chip ${quote.direction}`}>{isPositive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{quote.change}</span>
          </div>
        </div>
        <div className="chart-tools">
          <label className="select-wrap pair-select-wrap">
            <span className={`currency-badge currency-${base.toLowerCase()}`}>{base.slice(0, 1)}</span>
            <select value={pair} onChange={(event) => onPairChange(event.target.value as Pair)} aria-label="Select currency pair">
              {pairs.map((item) => <option value={item} key={item}>{item}</option>)}
            </select>
            <ChevronDown size={14} />
          </label>
        </div>
      </div>
      <div className="quote-row">
        <div>
          <strong className="quote-price">{quote.price}</strong>
          <span className="quote-caption">{currencyNames[base]} / {currencyNames[quoteCurrency]}</span>
        </div>
        <div className="quote-range">
          <span>24H HIGH <strong>{quote.high}</strong></span>
          <span>24H LOW <strong>{quote.low}</strong></span>
        </div>
      </div>
      <div className="chart-legend-row">
        <span><i className="legend-line" />{pair} <span className="muted-text">· indicative</span></span>
        <div className="timeframe-tabs" role="group" aria-label="Chart timeframe">
          {timeframes.map((range) => (
            <button
              key={range}
              className={timeframe === range ? "timeframe-active" : ""}
              onClick={() => onTimeframeChange(range)}
            >
              {range}
            </button>
          ))}
        </div>
      </div>
      <div className="chart-canvas">
        <div className="chart-y-labels" aria-hidden="true">
          {axisLabels.map((label) => <span key={label}>{label}</span>)}
        </div>
        <svg className="price-chart" viewBox="0 0 780 220" role="img" aria-label={`${pair} ${timeframe} illustrative price chart`}>
          <defs>
            <linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#d7d7d7" stopOpacity=".12" />
              <stop offset="100%" stopColor="#d7d7d7" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="chartStroke" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#bcbcbc" />
              <stop offset="100%" stopColor="#eeeeee" />
            </linearGradient>
          </defs>
          {[26, 68, 110, 152, 194].map((y) => <line key={y} x1="0" x2="780" y1={y} y2={y} className="chart-grid-line" />)}
          {[0, 156, 312, 468, 624, 780].map((x) => <line key={x} y1="20" y2="198" x1={x} x2={x} className="chart-grid-line chart-grid-vertical" />)}
          <path d={chart.area} fill="url(#chartFill)" />
          <path d={chart.line} fill="none" stroke="url(#chartStroke)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <line x1={chart.point[0]} x2="780" y1={chart.point[1]} y2={chart.point[1]} className="chart-current-line" />
          <circle cx={chart.point[0]} cy={chart.point[1]} r="6" className="chart-point-halo" />
          <circle cx={chart.point[0]} cy={chart.point[1]} r="3.2" className="chart-point" />
        </svg>
        <span className="chart-last-value" style={{ top: `${(chart.point[1] / 220) * 100}%` }}>{quote.price}</span>
      </div>
      <div className="chart-time-labels">
        {labelSets[timeframe].map((label) => <span key={label}>{label}</span>)}
      </div>
      <div className="chart-disclaimer">
        {dataMode === "live"
          ? `FMP · Updated ${updatedAt ? new Date(updatedAt).toLocaleTimeString() : "just now"}`
          : "Illustrative data · Not a live market feed"}
      </div>
    </section>
  );
}

function NewsFeed({
  stories,
  compact = false,
  onViewAll,
}: {
  stories: NewsStory[];
  compact?: boolean;
  onViewAll?: () => void;
}) {
  const [expandedStory, setExpandedStory] = useState<string | null>(null);
  return (
    <section className={`panel news-panel ${compact ? "news-panel-compact" : ""}`}>
      <div className="panel-heading">
        <div>
          <div className="section-kicker">THE LATEST</div>
          <h2>Market news</h2>
        </div>
        {compact ? (
          <button className="text-button" onClick={onViewAll}>View all <ArrowRight size={14} /></button>
        ) : (
          <span className="result-count">{stories.length} briefings</span>
        )}
      </div>
      <div className="news-list">
        {stories.length === 0 ? (
          <div className="empty-state"><Search size={18} /><strong>No stories found</strong><span>Try a different search term.</span></div>
        ) : stories.map((story) => (
          <article className="news-item" key={story.id}>
            <div className={`news-item-marker sentiment-${story.sentiment}`} />
            <div className="news-item-content">
              <div className="news-meta"><span>{story.category}{story.source ? ` · ${story.source}` : ""}</span><span className="news-time"><Clock3 size={12} />{story.time}</span></div>
              {story.url ? (
                <a className="news-title-link" href={story.url} target="_blank" rel="noreferrer">
              <h3>{story.title}</h3>
                </a>
              ) : (
                <button className="news-title-button" onClick={() => setExpandedStory(expandedStory === story.id ? null : story.id)}>
              <h3>{story.title}</h3>
                </button>
              )}
              <p>{story.summary}</p>
              {expandedStory === story.id && <div className="story-extra">TradeNews briefing · This item is illustrative sample content for the demo workspace.</div>}
              <div className="news-symbols">{story.symbols.map((symbol) => <span key={symbol}>{symbol}</span>)}</div>
            </div>
          </article>
        ))}
      </div>
      {compact && <div className="news-footer"><span>{stories.some((story) => story.source) ? "Source links open at publisher" : "Illustrative local briefings"}</span></div>}
    </section>
  );
}

function ImpactMark({ impact }: { impact: CalendarEvent["impact"] }) {
  return (
    <span className={`impact-mark impact-${impact}`} aria-label={`${impact} impact`}>
      <i /><i /><i />
      <span>{impact}</span>
    </span>
  );
}

function CalendarTable({
  events,
  compact = false,
  onViewAll,
  dayFilter,
  setDayFilter,
  impactFilter,
  setImpactFilter,
}: {
  events: CalendarEvent[];
  compact?: boolean;
  onViewAll?: () => void;
  dayFilter: string;
  setDayFilter: (filter: string) => void;
  impactFilter: ImpactFilter;
  setImpactFilter: (impact: ImpactFilter) => void;
}) {
  const filters: { value: ImpactFilter; label: string }[] = [
    { value: "all", label: "All impact" },
    { value: "high", label: "High" },
    { value: "medium", label: "Medium" },
    { value: "low", label: "Low" },
  ];

  return (
    <section className={`panel calendar-panel ${compact ? "calendar-panel-compact" : ""}`}>
      <div className="panel-heading calendar-panel-heading">
        <div>
          <div className="section-kicker">WHAT’S AHEAD</div>
          <h2>Economic calendar</h2>
          <p className="panel-subtitle">Key releases that may move the market</p>
        </div>
        {compact && <button className="text-button" onClick={onViewAll}>Full calendar <ArrowRight size={14} /></button>}
      </div>
      {!compact && (
        <div className="calendar-toolbar">
          <div className="calendar-day-tabs" role="group" aria-label="Filter by date">
            {[
              ["all", "All days"],
              ["today", "Today"],
              ["tomorrow", "Tomorrow"],
              ["week", "This week"],
            ].map(([value, label]) => (
              <button key={value} className={dayFilter === value ? "calendar-day-active" : ""} onClick={() => setDayFilter(value)}>{label}</button>
            ))}
          </div>
          <label className="select-wrap impact-select-wrap">
            <Settings2 size={14} />
            <select value={impactFilter} onChange={(event) => setImpactFilter(event.target.value as Impact)} aria-label="Filter by impact">
              {filters.map(({ value, label }) => <option value={value} key={value}>{label}</option>)}
            </select>
            <ChevronDown size={13} />
          </label>
        </div>
      )}
      <div className="calendar-scroll">
        <table className="calendar-table">
          <thead>
            <tr>
              {!compact && <th className="calendar-date-col">DATE</th>}
              <th className="calendar-time-col">TIME <span>ET</span></th>
              <th className="calendar-currency-col">CCY</th>
              <th className="calendar-event-col">EVENT</th>
              <th className="calendar-impact-col">IMPACT</th>
              <th className="calendar-number-col">FORECAST</th>
              <th className="calendar-number-col">ACTUAL</th>
              <th className="calendar-number-col">PREVIOUS</th>
            </tr>
          </thead>
          <tbody>
            {events.length === 0 ? (
              <tr><td colSpan={compact ? 7 : 8} className="calendar-empty">No events match these filters.</td></tr>
            ) : events.slice(0, compact ? 4 : undefined).map((event) => (
              <tr key={event.id}>
                {!compact && <td className="calendar-date">{formatEventDate(event.date)}</td>}
                <td className="calendar-time">{event.time}</td>
                <td><span className={`calendar-currency currency-${event.currency.toLowerCase()}`}>{event.currency}</span></td>
                <td className="calendar-event">{event.event}</td>
                <td><ImpactMark impact={event.impact} /></td>
                <td className="calendar-value">{event.forecast}</td>
                <td className="calendar-value">{event.actual}</td>
                <td className="calendar-value calendar-previous">{event.previous}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="calendar-footer"><span><Clock3 size={13} /> Times shown in Eastern Time</span><span>{events.length} scheduled events</span></div>
    </section>
  );
}

export default function TradeNewsApp() {
  const [activePage, setActivePage] = useState<Page>("overview");
  const [selectedPair, setSelectedPair] = useState<Pair>("EUR/USD");
  const [timeframe, setTimeframe] = useState<Timeframe>("1D");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dayFilter, setDayFilter] = useState("all");
  const [impactFilter, setImpactFilter] = useState<ImpactFilter>("all");
  const [quote, setQuote] = useState<MarketQuote>(initialQuotes["EUR/USD"]);
  const [watchlistQuotes, setWatchlistQuotes] = useState<Record<Pair, MarketQuote>>(initialQuotes);
  const [stories, setStories] = useState<NewsStory[]>(initialStories);
  const [events, setEvents] = useState<CalendarEvent[]>(initialEvents);
  const [marketMode, setMarketMode] = useState<DataMode>("demo");
  const [newsMode, setNewsMode] = useState<DataMode>("demo");
  const [calendarMode, setCalendarMode] = useState<DataMode>("demo");
  const [marketError, setMarketError] = useState("");
  const [newsError, setNewsError] = useState("");
  const [calendarError, setCalendarError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const today = new Date().toISOString().slice(0, 10);
  const tomorrowDate = new Date(`${today}T12:00:00`);
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrow = tomorrowDate.toISOString().slice(0, 10);

  useEffect(() => {
    let active = true;
    const loadMarket = async (forceRefresh = false) => {
      setMarketError("");
      try {
        const query = new URLSearchParams({ pair: selectedPair, timeframe });
        if (forceRefresh) query.set("refresh", "1");
        const response = await fetch(`/api/market?${query}`, { cache: "no-store" });
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error(readApiError(payload, response.status));
        if (!isRecord(payload) || (payload.mode !== "demo" && payload.mode !== "live") || !isMarketQuote(payload.data) || !isRecord(payload.quotes)) {
          throw new Error("Market data response was incomplete.");
        }

        const nextQuotes = { ...initialQuotes };
        for (const pair of pairs) {
          const pairQuote = payload.quotes[pair];
          if (!isMarketQuote(pairQuote)) throw new Error(`Missing quote for ${pair}.`);
          nextQuotes[pair] = pairQuote;
        }
        if (active) {
          setQuote(payload.data);
          setWatchlistQuotes(nextQuotes);
          setMarketMode(payload.mode);
          setUpdatedAt(typeof payload.updatedAt === "string" ? payload.updatedAt : null);
        }
      } catch (error) {
        if (active) setMarketError(error instanceof Error ? error.message : "Market data could not be refreshed.");
      }
    };

    void loadMarket(refreshKey > 0);
    const interval = window.setInterval(() => void loadMarket(), 900_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [refreshKey, selectedPair, timeframe]);

  useEffect(() => {
    let active = true;
    const loadNews = async (forceRefresh = false) => {
      setNewsError("");
      try {
        const response = await fetch(`/api/news${forceRefresh ? "?refresh=1" : ""}`, { cache: "no-store" });
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error(readApiError(payload, response.status));
        if (!isRecord(payload) || (payload.mode !== "demo" && payload.mode !== "live") || !Array.isArray(payload.data) || !payload.data.every(isNewsStory)) {
          throw new Error("News response was incomplete.");
        }
        if (active) {
          setStories(payload.data);
          setNewsMode(payload.mode);
        }
      } catch (error) {
        if (active) setNewsError(error instanceof Error ? error.message : "News could not be refreshed.");
      }
    };
    const loadCalendar = async (forceRefresh = false) => {
      setCalendarError("");
      try {
        const response = await fetch(`/api/calendar${forceRefresh ? "?refresh=1" : ""}`, { cache: "no-store" });
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error(readApiError(payload, response.status));
        if (!isRecord(payload) || (payload.mode !== "demo" && payload.mode !== "live") || !Array.isArray(payload.data) || !payload.data.every(isCalendarEvent)) {
          throw new Error("Calendar response was incomplete.");
        }
        if (active) {
          setEvents(payload.data);
          setCalendarMode(payload.mode);
        }
      } catch (error) {
        if (active) setCalendarError(error instanceof Error ? error.message : "Calendar could not be refreshed.");
      }
    };

    void loadNews(refreshKey > 0);
    void loadCalendar(refreshKey > 0);
    const newsInterval = window.setInterval(() => void loadNews(), 1_800_000);
    const calendarInterval = window.setInterval(() => void loadCalendar(), 3_600_000);
    return () => {
      active = false;
      window.clearInterval(newsInterval);
      window.clearInterval(calendarInterval);
    };
  }, [refreshKey]);

  const filteredEvents = useMemo(() => events.filter((event) => {
    const matchesSearch = !normalizedSearch || `${event.event} ${event.currency} ${event.impact}`.toLowerCase().includes(normalizedSearch);
    const matchesImpact = impactFilter === "all" || event.impact === impactFilter;
    const matchesDay = dayFilter === "all" || dayFilter === "week" || (dayFilter === "today" && event.date === today) || (dayFilter === "tomorrow" && event.date === tomorrow);
    return matchesSearch && matchesImpact && matchesDay;
  }), [dayFilter, events, impactFilter, normalizedSearch, today, tomorrow]);

  const filteredNews = useMemo(() => stories.filter((story) => {
    return !normalizedSearch || `${story.title} ${story.summary} ${story.category} ${story.symbols.join(" ")}`.toLowerCase().includes(normalizedSearch);
  }), [normalizedSearch, stories]);

  const displayedPage = pageCopy[activePage];
  const dataError = [marketError, newsError, calendarError].filter(Boolean).join(" · ");
  const allFeedsLive = marketMode === "live" && newsMode === "live" && calendarMode === "live";
  const dataState = dataError ? "error" : allFeedsLive ? "live" : "demo";
  const dataLabel = dataError ? "Feed issue" : allFeedsLive ? "Live · FMP" : "Demo data";
  const dateLabel = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const selectPair = (pair: Pair) => {
    setSelectedPair(pair);
    setQuote(watchlistQuotes[pair]);
  };

  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        onSelectPair={selectPair}
        quotes={watchlistQuotes}
        calendarCount={events.length}
        dataState={dataState}
        mobileOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />
      <div className="main-column">
        <TopBar
          activePage={activePage}
          searchOpen={searchOpen}
          setSearchOpen={setSearchOpen}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          notificationsOpen={notificationsOpen}
          setNotificationsOpen={setNotificationsOpen}
          dataLabel={dataLabel}
          dataState={dataState}
          updatedAt={updatedAt}
          onRefresh={() => setRefreshKey((key) => key + 1)}
          onMenu={() => setMobileMenuOpen(true)}
        />
        <main className="content">
          <div className="page-heading">
            <div>
              <div className="page-date"><span className="session-dot" />{dateLabel}<span className="date-divider">/</span>New York session</div>
              <h1>{displayedPage.title}</h1>
              <p>{displayedPage.subtitle}</p>
            </div>
            <div className="heading-actions">
              <span className="session-chip"><span /> Eastern time</span>
            </div>
          </div>

          {dataError && <div className="data-alert" role="status">Live data refresh failed: {dataError}. Displaying the last available data.</div>}

          {activePage === "overview" && (
            <>
              <div className="stat-grid">
                <StatCard title="Upcoming events" value={String(events.length).padStart(2, "0")} note={`${events.filter((event) => event.impact === "high").length} high impact · next 7 days`} icon={CalendarDays} accent="blue" />
                <StatCard title="FX headlines" value={String(stories.length).padStart(2, "0")} note={newsMode === "live" ? "Financial Modeling Prep" : "Local sample briefings"} icon={Newspaper} accent="green" />
                <StatCard title="Pairs followed" value={String(pairs.length).padStart(2, "0")} note="Major FX pairs" icon={TrendingUp} accent="amber" />
              </div>
              <div className="dashboard-grid">
                <PriceChart pair={selectedPair} timeframe={timeframe} quote={quote} dataMode={marketMode} updatedAt={updatedAt} onPairChange={selectPair} onTimeframeChange={setTimeframe} />
                <NewsFeed stories={filteredNews.slice(0, 4)} compact onViewAll={() => setActivePage("news")} />
              </div>
              <CalendarTable events={filteredEvents} compact onViewAll={() => setActivePage("calendar")} dayFilter={dayFilter} setDayFilter={setDayFilter} impactFilter={impactFilter} setImpactFilter={setImpactFilter} />
            </>
          )}

          {activePage === "calendar" && (
            <CalendarTable events={filteredEvents} dayFilter={dayFilter} setDayFilter={setDayFilter} impactFilter={impactFilter} setImpactFilter={setImpactFilter} />
          )}

          {activePage === "news" && (
            <div className="news-page-layout">
              <NewsFeed stories={filteredNews} />
              <aside className="panel briefing-panel">
                <div className="section-kicker">DATA SOURCES</div>
                <h2>Feed status</h2>
                <p className="panel-subtitle">Updates run through a server-side FMP connection. API keys stay local.</p>
                <div className="radar-item"><span className="radar-number">01</span><span><strong>FX prices</strong><small>{marketMode === "live" ? "Connected to FMP forex quotes and history." : "Showing the local JSON fixture."}</small></span></div>
                <div className="radar-item"><span className="radar-number">02</span><span><strong>Forex news</strong><small>{newsMode === "live" ? "Publisher links are provided by FMP." : "Showing illustrative local headlines."}</small></span></div>
                <div className="radar-item"><span className="radar-number">03</span><span><strong>Economic calendar</strong><small>{calendarMode === "live" ? "Upcoming events are provided by FMP." : "Showing illustrative local events."}</small></span></div>
                <div className="radar-note"><Zap size={14} /><span>Refresh intervals: prices every 5 minutes; news and events every 15 minutes.</span></div>
              </aside>
            </div>
          )}

          <footer className="app-footer">
            <span><Command size={13} /> Built for focused market monitoring</span>
            <span>{allFeedsLive ? "Financial Modeling Prep data" : "Sample data until FMP_API_KEY is configured"} · Not financial advice</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
