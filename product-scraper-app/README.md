# Zero-AI Product Data Scraper & Exporter

Deterministic pure-Python FastAPI + `curl_cffi` + BeautifulSoup4 + Playwright Stealth product data scraper (**zero LLM/AI extraction dependencies**) with a React + Vite + Tailwind web UI.

## 3-Tier Zero-AI Extraction Waterfall
1. **Tier 1 (`curl_cffi` `chrome131` + Embedded JSON):**
   - **Shopify Storefronts:** Detects Shopify and queries `{product_url}.js` for full variant/SKU/price/stock matrices.
   - **Schema.org JSON-LD:** Parses `Product` and `ProductGroup` (`hasVariant`, `additionalProperty`, `offers`).
   - **Next.js State:** Extracts `<script id="__NEXT_DATA__">` (`props.pageProps`).
2. **Tier 2 (`playwright-stealth` + Network Interception & DOM):**
   - Renders JS-heavy storefronts, intercepts background XHR/Fetch JSON payloads, and parses specification `<table>`, `<dl>`, key-value lists, and gallery `<img>` tags.

## Project Structure

```text
product-scraper-app/
├── backend/
│   ├── main.py          # FastAPI (/api/scrape, /api/export/json, /api/export/csv, /api/export/markdown, /api/export/highontek)
│   ├── scraper.py       # 3-Tier deterministic curl_cffi + Shopify + JSON-LD + NEXT_DATA + Playwright Stealth engine
│   ├── resolver.py      # URL, Product Name (SERP_API_KEY / OPENSERP_URL), and Photo (SerpApi Google Lens) resolver
│   ├── exporter.py      # CSV flattener, JSON/Markdown formatter, HighOnTek Staging mapper
│   ├── schemas.py       # Strict Pydantic ProductData & ProductVariant models
│   └── requirements.txt
├── frontend/            # React + Vite + Tailwind dark-mode dashboard UI
└── .env.example
```

## Setup & Startup

### 1. Environment Variables
```bash
cp .env.example backend/.env
# Add SERP_API_KEY=... (or OPENSERP_URL=...) in backend/.env if using Product Name / Photo Search
```

### 2. Backend (Python 3.11+)
```bash
cd product-scraper-app/backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1    # Windows PowerShell (or source .venv/bin/activate on macOS/Linux)
pip install -r requirements.txt
playwright install chromium
uvicorn main:app --reload --port 8000
```
API docs load cleanly at `http://localhost:8000/docs`.

### 3. Frontend
```bash
cd product-scraper-app/frontend
npm install
npm run dev
```
Open `http://localhost:5174`.
