# TradeNews

I built TradeNews as a focused workspace for following the forex market. It brings price charts, market news, and the economic calendar together in a clean, monochrome interface. 

![TradeNews market overview](./public/tradenews-overview.png)

## What I built

- A watchlist for major currency pairs with selectable chart timeframes.
- A news feed with publisher links when FMP data is enabled.
- An economic calendar with date and impact filters, plus forecast, actual, and previous values.
- Server-side FMP API routes so the API key never reaches the browser.
- Local JSON fixtures for a clearly labeled demo mode before an API key is configured.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Connecting live data

I use the Financial Modeling Prep (FMP) stable API for forex quotes and history, forex news, and economic calendar events. Create a local `.env.local` file in the project root and add your FMP key:

```bash
FMP_API_KEY=your_key_here
```

Restart the dev server after adding the key. The key is read only by Next.js API routes and is never sent to the browser. I keep `.env.local` out of git.

Prices refresh every fifteen minutes, news every thirty minutes, and calendar data hourly. The refresh button requests uncached data immediately. FMP plan access and rate limits apply.

## Demo mode

Until `FMP_API_KEY` is configured, the API routes return local JSON fixtures from `data/` and the interface labels them as demo data. The fixtures are illustrative, not live reporting or investment advice.
