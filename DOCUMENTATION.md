# HighOnTek // Complete Architecture & Technical Documentation
**Verified Esports Hardware & Negotiation-First Marketplace (Chat-to-Buy MVP)**

---

## 1. Executive Summary & Product Architecture

### 1.1 Mission & Problem Space
Traditional e-commerce architectures follow a rigid **Cart-and-Checkout** pipeline optimized for commoditized, brand-new inventory with homogeneous quality. In the pre-owned competitive gaming peripheral market (ultralight wireless mice, rapid-trigger Hall Effect keyboards, audiophile transducers, artisan mousepads), this model completely breaks down:
- **Condition Variance:** Two identical models can have vastly different market values depending on micro-wear, switch click fatigue, sensor lens contamination, or skate glide quality.
- **Enthusiast Nuance:** Buyers need to discuss batch numbers, actuation distances, switch lubing recipes, or cable modifications before committing capital.
- **Payment & Escrow Friction:** Enthusiast buyers prefer direct Rupee (₹) negotiation and transparent manual UPI settlement rather than automated credit card gateways that charge high interchange fees on pre-owned stock.

### 1.2 The "Chat-to-Buy" Paradigm
HighOnTek replaces the cart-and-checkout pipeline with a **conversational sales channel**:
1. **Unique Physical SKU Tracking:** Every listing represents a distinct physical unit with its own serial number, condition grade, macro-photography friction log, and diagnostic bench test results.
2. **Dedicated Negotiation Rooms:** Clicking *"Negotiate & Buy"* creates or resumes a persistent real-time chat room tied directly to the buyer and that item SKU.
3. **Structured In-Chat Transactions:** Offers, counter-offers, UPI payment request blocks, and 12-digit bank UTR proof submissions occur inside the chat interface.
4. **Deterministic Concurrency Management:** Multiple buyers can negotiate on the same available unit simultaneously. Once the administrator verifies UPI payment for one buyer, that SKU is marked `SOLD` and all competing buyer rooms are automatically locked with automated concurrency notifications.

---

## 2. Visual Design System & Brand Identity

### 2.1 Theme: Precision Cyber Dark
The visual language communicates performance, transparency, and premium esports-grade quality, stripping away retail fluff to focus on raw hardware specifications and verified condition.

| Token | Hex Value | Application |
| :--- | :--- | :--- |
| **Matte Obsidian** | `#09090B` | Deep base background, scanline base |
| **Elevated Charcoal** | `#18181B` | Card surfaces, container modules |
| **Elevated Surface** | `#141416` / `#202026` | Hover states, active dropdowns |
| **Muted Slate** | `#27272A` | 1px borders, subtle separators |
| **Crimson Red** | `#DC2626` / `#EF4444` | Primary CTAs, active badges, Discord Admin chat |
| **Pure White** | `#FFFFFF` | Technical headers, primary prices, high-contrast data |
| **Soft Silver** | `#A1A1AA` | Secondary specs, chat timestamps, body copy |
| **Cyber Cyan** | `#06B6D4` | Near Mint indicators, buyer message accents |
| **Emerald Glow** | `#10B981` | Pristine rating dot, payment verified badges |
| **Amber Warning** | `#F59E0B` | Light Wear rating dot, pending counter-offers |

### 2.2 Typography Framework
- **Headers & Titles:** `Space Grotesk` (Google Font, weights 500, 600, 700, 800) – provides a technical, squared-off aesthetic reminiscent of in-game HUDs.
- **Body & Spec Sheets:** `Inter` (Google Font, weights 300, 400, 500, 600, 700) – optimizes legibility for dense technical specifications, hardware measurements, and chat logs.
- **Data & Serial Readouts:** `JetBrains Mono` (Google Font, weights 400, 500, 600) – for SKUs, serial numbers, 12-digit bank UTRs, and diagnostic benchmarks.

### 2.3 Imagery & Asset Styling
- **Isolated Product Shots:** Hardware isolated on dark transparent backgrounds with realistic soft drop shadows (`drop-shadow-[0_20px_25px_rgba(0,0,0,0.85)]`) and subtle radial backlights.
- **Macro-Photography Viewer:** High-contrast close-ups of specific friction zones (mouse skates, mechanical switch housings, headset yokes) paired with a 2.2x interactive magnifying lens.

### 2.4 Tactile Web Audio Engine
Integrated in [`client/src/utils/audio.js`](file:///d:/Programming/HighOnTek.com/client/src/utils/audio.js) using the native browser Web Audio API (zero external audio assets):
- **Mechanical Switch Click:** 620Hz -> 120Hz exponential triangle wave ramp (simulating tactile optical switch activation on button interactions).
- **Offer Alert Ping:** 880Hz -> 1320Hz dual sine ping for incoming price counter-proposals.
- **Victory Chime:** Multi-note chord arpeggio (`C5`, `E5`, `G5`, `C6`) played on verified payment & dispatch.

---

## 3. Frontend Project Architecture (`client/`)

```
client/
├── index.html                   # HTML entry point, fonts loading (Space Grotesk, Inter, JetBrains Mono)
├── package.json                 # React 19, Vite 8, Tailwind CSS, Lucide React, Socket.IO Client
├── tailwind.config.js           # Precision Cyber Dark custom palette, typography, glow shadows
├── vite.config.js               # Dev server configuration & proxying to port 5000
└── src/
    ├── main.jsx                 # React root DOM rendering
    ├── index.css                # Tailwind base directives, custom scrollbars, cyber grid background
    ├── App.jsx                  # Root view router (Marketplace, PDP, Admin HQ, Demo Guide)
    ├── context/
    │   └── AppContext.jsx       # Global application state & Socket.IO bus listeners
    ├── utils/
    │   ├── audio.js             # Web Audio API tactical sound synthesizer
    │   └── socket.js            # Socket.IO client instance & event binding
    └── components/
        ├── Navbar.jsx           # Global top bar: logo, category links, Inbox icon, role switcher
        ├── InboxDrawer.jsx      # Slide-over drawer listing all ongoing negotiations & unread counts
        ├── HeroBanner.jsx       # Pitch banner, live radar exchange counters, category pills
        ├── InventoryFilter.jsx  # Search, status pills, category pills, condition grade, price sort
        ├── InventoryCard.jsx    # Product card with isolated render, condition pill, hover overlay
        ├── ProductDetailPage.jsx# Dedicated PDP: 2.2x lens, macro carousel, inspection report, sticky CTA
        ├── MacroInspectionModal.jsx # Quick macro inspection dialog
        ├── NegotiationRoom.jsx  # Real-time Discord-style chat, alignment rules, offers, UPI QR, UTR
        ├── AdminDashboard.jsx   # Admin HQ: KPIs, negotiation radar, inventory CRUD table
        ├── NewItemModal.jsx     # Admin dialog to register bench-tested hardware SKUs
        └── DemoTourModal.jsx    # Architectural blueprint guide & user perspective testing cards
```

### 3.1 Component Breakdown

#### `Navbar.jsx`
- Displays the minimal `HIGHONTEK` text emblem.
- Category filters directly embedded in the navigation bar (`MICE`, `KEYBOARDS`, `AUDIO`).
- **Inbox/Chats Button:** Features a pulsing red notification dot indicating active negotiation channels. Clicking opens the slide-over `InboxDrawer.jsx`.
- **Perspective Switcher:** Dropdown menu allowing instant switching between:
  - `Aman Sharma [ShroudFan99]` (Competitive Valorant Buyer)
  - `Kabir Varma [ViperMain]` (CS2 Faceit Level 10 Buyer)
  - `HighOnTek HQ (Vikram - Lead Tech)` (Platform Admin & Hardware Verifier)

#### `InboxDrawer.jsx`
- Pinned slide-over drawer showing all open and historical chat rooms for the active user.
- Displays unit thumbnail, SKU, current asking/agreed price, and unread message counters.
- 1-click jump into any active negotiation room.

#### `InventoryCard.jsx`
- Renders isolated hardware on a dark canvas with realistic drop shadows.
- **Minimalist Condition Pill:** Dark grey pill with colored status dot (`Pristine`: green, `Near Mint`: cyan, `Light Wear`: amber).
- **Hover-to-Reveal Overlay:** Shows core specifications: Polling Rate, Switch Type, Weight, and Sensor.
- **High Demand Badge:** Renders an animated red badge (`⚡ High Demand (2 Concurrent Buyers)`) if `active_chats_count >= 2`.
- Clicking the card routes to the dedicated **Product Detail Page (PDP)**.
- Crimson CTA button: `"Negotiate & Buy"`.

#### `ProductDetailPage.jsx` (PDP)
- **Left Column:**
  - Sticky image showcase with 2.2x interactive zoom lens.
  - Carousel of condition-specific wear-and-tear macro inspection shots (e.g., skate bevels, switch housing, chassis seam).
- **Right Column:**
  - Item Title, Brand, SKU, and Serial Number.
  - Minimalist Condition Pill & High Demand indicator.
  - Dynamic Pricing (Current Asking Price in ₹, MSRP, and % savings).
  - Itemized **Inspection Report**:
    - Physical wear-and-tear observations.
    - Lab bench diagnostics (Sensor tracking jitter score, click latency, battery capacity retention).
    - Included package checklist (OEM cables, 8K dongles, grip tapes, original retail packaging).
- **Sticky CTA:** Persistent `"Open Negotiation Room (Chat-to-Buy)"` button pinned to the bottom of the right column on desktop and sticky bottom bar on mobile.

#### `NegotiationRoom.jsx`
- **Header:** Thumbnails the item, condition pill, status badge, and asking/agreed price.
- **Discord-Inspired Chat UI:**
  - **Admin messages align to the right** with Crimson Red badge and styling.
  - **Buyer messages align to the left** with Soft Silver and Elevated Charcoal styling.
  - System messages centered with emerald bot badge.
- **Structured Interaction Cards:**
  - **Offer Card:** Displays proposed ₹ price with 1-click *Accept*, *Counter*, or *Decline* buttons.
  - **UPI Request Card:** Admin generates official HighOnTek payment request with merchant UPI ID (`highontek.store@okhdfcbank`) and live QR code.
  - **Payment Proof Card:** Buyer submits 12-digit bank UTR and shipping address.
  - **Payment Verified Card:** Admin confirms bank credit, locks transaction to `SOLD`, and issues BlueDart express tracking AWB.
- **Action Bar:** Text input, image upload icon for sharing extra condition photos, buyer counter-offer shortcut, and admin-only *"Generate UPI Request"* button.
- **Concurrency Lock:** If the SKU is sold to a competing buyer, the input bar is disabled and replaced by a red lock notice: *"CONCURRENCY NOTICE: This SKU was just sold to another buyer who completed payment. Channel is locked."*

#### `AdminDashboard.jsx`
- Executive command center for the platform administrator.
- **KPI Metrics:** Total SKUs, Available Units, In Negotiation, Units Sold, Realized Gross Volume (₹).
- **Active Negotiation Radar:** Real-time table of all ongoing buyer sessions with buyer profiles, item SKUs, latest offers, and unread counters.
- **Inventory Stock Management:** Complete CRUD table for adding new SKUs, editing asking prices, modifying wear notes, toggling statuses, or deleting items.

---

## 4. Backend Project Architecture (`server/`)

```
server/
├── index.js                     # Express 5 server initialization, REST endpoints, CORS & static serving
├── db.js                        # Native node:sqlite schema, seed records, queries, concurrency engine
└── socket.js                    # Socket.IO WebSocket bus, rooms, offers, payment verification
```

### 4.1 Technology Decisions
1. **Runtime:** Node.js v25+
2. **Database:** Native `node:sqlite` (`DatabaseSync`):
   - Introduced in Node 22.5+, built directly into the V8 runtime.
   - Zero external C++ native compilation dependencies (`node-gyp`, Python, or Visual Studio Build Tools).
   - High performance, synchronous SQLite execution with foreign key enforcement and relational integrity.
3. **Real-time Protocol:** Socket.IO v4 with bidirectional WebSocket transport and long-polling fallback.

### 4.2 Database Relational Schema

```sql
PRAGMA foreign_keys = ON;

-- Users Table
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('ADMIN', 'BUYER')),
  avatar TEXT,
  tagline TEXT,
  upi_id TEXT,
  city TEXT,
  created_at TEXT NOT NULL
);

-- Inventory Items Table
CREATE TABLE inventory_items (
  id TEXT PRIMARY KEY,
  sku TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  brand TEXT NOT NULL,
  condition_grade TEXT NOT NULL CHECK(condition_grade IN ('PRISTINE', 'NEAR_MINT', 'LIGHT_WEAR', 'BATTLE_TESTED')),
  condition_label TEXT NOT NULL,
  asking_price INTEGER NOT NULL,
  original_msrp INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('AVAILABLE', 'IN_NEGOTIATION', 'SOLD')),
  thumbnail TEXT NOT NULL,
  images TEXT NOT NULL,              -- JSON array of URLs
  macro_photos TEXT,                -- JSON array of { zone, description, url }
  wear_notes TEXT NOT NULL,
  specs TEXT NOT NULL,               -- JSON object { polling_rate, switches, weight, sensor }
  inspection_report TEXT NOT NULL,   -- JSON object { sensor_jitter, click_latency, battery_health }
  accessories_included TEXT NOT NULL,-- JSON array of strings
  serial_number TEXT NOT NULL,
  sold_price INTEGER,
  buyer_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Chat Sessions Table (The Transactional Hub)
CREATE TABLE chat_sessions (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  buyer_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('OPEN', 'OFFER_MADE', 'AGREED', 'PAYMENT_PENDING', 'SOLD', 'CLOSED', 'SOLD_TO_OTHER')),
  asking_price INTEGER NOT NULL,
  agreed_price INTEGER,
  last_offer_amount INTEGER,
  last_offer_by TEXT,
  offer_status TEXT,
  payment_method TEXT DEFAULT 'UPI',
  payment_utr TEXT,
  payment_screenshot TEXT,
  shipping_address TEXT,
  tracking_number TEXT,
  carrier TEXT DEFAULT 'BlueDart Apex Express',
  unread_admin INTEGER DEFAULT 0,
  unread_buyer INTEGER DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (item_id) REFERENCES inventory_items(id) ON DELETE CASCADE,
  FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Messages Table
CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  sender_role TEXT NOT NULL CHECK(sender_role IN ('ADMIN', 'BUYER', 'SYSTEM')),
  sender_name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('TEXT', 'IMAGE', 'OFFER', 'OFFER_ACCEPT', 'OFFER_DECLINE', 'PAYMENT_REQUEST', 'PAYMENT_PROOF', 'PAYMENT_VERIFIED', 'ITEM_SOLD', 'SYSTEM_LOCK')),
  content TEXT NOT NULL,
  image_url TEXT,
  metadata TEXT,                     -- JSON payload for offers, QR URLs, and tracking info
  created_at TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
);
```

### 4.3 Concurrency Engine & Race-Condition Resolution
In a pre-owned marketplace tracking unique physical units, **multiple prospective buyers can negotiate for the exact same item concurrently**.
The HighOnTek backend handles this deterministically:
1. **Dynamic High Demand Metric:**
   `getAllItems()` computes the live active negotiation count for each item:
   ```sql
   (SELECT COUNT(*) FROM chat_sessions cs 
    WHERE cs.item_id = it.id AND cs.status NOT IN ('SOLD', 'CLOSED', 'SOLD_TO_OTHER')) as active_chats_count
   ```
   If `active_chats_count >= 2`, the frontend highlights the SKU with the High Demand badge.
2. **Atomic Settlement Execution (`verifyPaymentAndMarkSold`):**
   When the Admin verifies payment for `sessionId` on `itemId`:
   - Session status transitions to `SOLD`.
   - Inventory item status transitions to `SOLD` with `sold_price` and `buyer_id` set.
   - **Concurrency Broadcast:** The backend executes:
     ```sql
     SELECT id FROM chat_sessions 
     WHERE item_id = ? AND id != ? AND status NOT IN ('SOLD', 'CLOSED', 'SOLD_TO_OTHER')
     ```
     For every other competing buyer session:
     - Session status is updated to `SOLD_TO_OTHER`.
     - An automated system lock message is injected:
       *"This unique SKU has been sold to another verified buyer who completed payment settlement first. This negotiation channel is now locked."*
     - Socket.IO emits `channel_locked_item_sold` and `session_updated` directly to those specific session rooms.
     - Globally emits `item_status_changed` so all connected clients reflect the sale in real-time.

---

## 5. RESTful API Specification

### Platform Health & Diagnostics
- `GET /api/health`
  - **Response:** `{ "status": "ok", "service": "HighOnTek API", "timestamp": "..." }`
- `GET /api/stats`
  - **Response:** `{ "totalItems": 8, "availableItems": 7, "inNegotiation": 1, "soldItems": 0, "totalRevenue": 0, "activeSessions": 2 }`
- `POST /api/reset-demo`
  - Resets SQLite database to fresh factory seed state.

### Inventory Management
- `GET /api/items`
  - **Query Parameters:** `category`, `grade`, `status`, `search`, `minPrice`, `maxPrice`, `sort` (`newest`, `price_asc`, `price_desc`)
  - **Response:** Array of item objects with parsed `images`, `macro_photos`, `specs`, and `active_chats_count`.
- `GET /api/items/:id`
  - **Response:** Single item object with all parsed specs and inspection checklists.
- `POST /api/items`
  - **Request Body:** `{ title, category, brand, sku, condition_grade, asking_price, original_msrp, thumbnail, images, wear_notes, specs, ... }`
  - **Response:** `201 Created` with newly created item. Emits `item_created` socket event.
- `PUT /api/items/:id`
  - **Request Body:** Partial item updates (`asking_price`, `status`, `wear_notes`, etc.).
  - **Response:** Updated item object. Emits `item_updated` socket event.
- `DELETE /api/items/:id`
  - **Response:** `{ "success": true }`. Emits `item_deleted` socket event.

### Chat & Negotiation Sessions
- `GET /api/sessions?userId=:userId&role=:role`
  - **Response:** Array of sessions for the active user with item thumbnails, latest offers, and unread counters.
- `GET /api/sessions/:id`
  - **Response:** Complete session object with chronological `messages` array and item summary.
- `POST /api/sessions`
  - **Request Body:** `{ "itemId": "itm_...", "buyerId": "usr_..." }`
  - **Response:** Creates a new session or returns existing active session for that buyer/item combination.
- `POST /api/sessions/:id/messages`
  - **Request Body:** `{ "senderId": "...", "senderRole": "...", "senderName": "...", "content": "...", "imageUrl": null }`
  - **Response:** `201 Created` message object.
- `POST /api/sessions/:id/offer`
  - **Request Body:** `{ "senderId": "...", "senderRole": "...", "senderName": "...", "amount": 17500, "messageText": "..." }`
- `POST /api/sessions/:id/accept-offer`
  - Locks final transaction price and transitions session to `AGREED`.
- `POST /api/sessions/:id/request-upi`
  - Generates standardized HighOnTek UPI QR request block.
- `POST /api/sessions/:id/submit-payment`
  - **Request Body:** `{ "utr": "431289012345", "shippingAddress": "..." }`
  - Transitions session to `PAYMENT_PENDING`.
- `POST /api/sessions/:id/verify-payment`
  - Verifies payment, marks item `SOLD`, generates tracking AWB, and locks competing sessions.

---

## 6. Real-Time Socket.IO Protocol Specification

| Event | Direction | Payload | Description |
| :--- | :--- | :--- | :--- |
| `join_session` | Client -> Server | `{ sessionId, userId, role }` | Joins socket room `session:${sessionId}` |
| `leave_session` | Client -> Server | `{ sessionId }` | Leaves socket room |
| `typing_start` | Client -> Server | `{ sessionId, senderName, senderRole }` | Broadcasts `user_typing` to session room |
| `typing_stop` | Client -> Server | `{ sessionId, senderName, senderRole }` | Clears typing indicator in room |
| `send_message` | Client -> Server | `{ sessionId, senderId, senderRole, senderName, content, imageUrl }` | Persists text/image message and emits `new_message` |
| `submit_offer` | Client -> Server | `{ sessionId, senderId, senderRole, senderName, amount, messageText }` | Records offer, updates session status to `OFFER_MADE` |
| `accept_offer` | Client -> Server | `{ sessionId, senderId, senderRole, senderName }` | Sets session status to `AGREED`, locks agreed price |
| `decline_offer` | Client -> Server | `{ sessionId, senderId, senderRole, senderName, reason }` | Declines current offer |
| `request_upi` | Client -> Server | `{ sessionId, senderId, senderName, amount, upiId }` | Admin broadcasts UPI payment request block with QR code |
| `submit_payment`| Client -> Server | `{ sessionId, senderId, senderRole, senderName, utr, shippingAddress }` | Buyer submits 12-digit UTR, status -> `PAYMENT_PENDING` |
| `verify_payment`| Client -> Server | `{ sessionId, adminId, adminName, trackingNumber }` | Admin confirms credit; marks SKU `SOLD`, locks competing chats |
| `new_message` | Server -> Client | `MessageObject` | Emitted to room on any new chat entry |
| `session_updated`| Server -> Client | `SessionObject` | Emitted to room on status or price changes |
| `channel_locked_item_sold` | Server -> Client | `{ itemId, sku, reason }` | Emitted to competing buyer rooms when item sells |
| `item_status_changed` | Server -> All | `{ itemId, sku, status, soldPrice }` | Broadcast globally to all connected marketplace clients |

---

## 7. Interactive Testing & Quality Assurance Workflows

### Test Case 1: End-to-End Chat-to-Buy & Manual UPI Settlement
1. Open [http://localhost:5173](http://localhost:5173).
2. Set Perspective to **Aman Sharma (Buyer)**.
3. Click on the **Razer Viper V3 Pro** card to enter the **Product Detail Page (PDP)**.
4. Hover over the main image to verify the **2.2x macro lens magnifier**. Inspect the friction zone macro carousel.
5. Click the persistent **"Open Negotiation Room"** CTA.
6. Type a message or click the `-₹500` preset chip to submit an offer of `₹10,999`.
7. Switch Perspective via the top navigation to **HighOnTek HQ (Admin)**.
8. Enter the channel. Notice:
   - Aman's buyer message is aligned to the **left**.
   - Admin messages align to the **right**.
9. Click **"Accept Offer"**. Notice the agreed price locks in green.
10. Click **"Generate UPI Request"** in the action bar. The standardized UPI QR card is dropped into the chat.
11. Switch back to **Aman Sharma**. Click **"Submit 12-Digit Bank UTR Proof"** and submit a test reference (e.g. `438901238910`).
12. Switch back to **Admin**. Click **"Confirm Bank Credit & Mark SOLD"**.
13. Observe the victory chime, confetti animation, generated BlueDart tracking AWB, and the item's global transition to `SOLD`.

### Test Case 2: Multi-Buyer Concurrency Lock
1. Reset the database by clicking **"Reset Demo DB"** in the top navigation dropdown.
2. Observe the **Finalmouse UltralightX Lion** listing on the homepage grid. Notice the glowing red **"High Demand"** badge (`active_chats_count: 2`).
3. Switch Perspective to **Aman Sharma** -> Open the Finalmouse chat (Aman has an active offer of ₹17,500).
4. Switch Perspective to **Kabir Varma** -> Open the Finalmouse chat (Kabir has an open inquiry).
5. Switch Perspective to **Admin (Vikram)** -> Open Aman's chat and click **"Confirm Bank Credit & Mark SOLD"**.
6. Switch back to **Kabir Varma**:
   - Notice Kabir's session displays the red lock banner:
     *"CONCURRENCY NOTICE: This SKU was just sold to another buyer who completed payment. Channel is locked."*
   - Verify that Kabir's message input bar and action buttons are disabled.

---

## 8. Deployment & Operational Runbook

### Prerequisites
- Node.js version `22.5.0` or higher (tested on Node `v25.9.0`).
- npm version `10.x` or higher.

### Local Development Startup
```bash
# Clone and enter workspace
cd HighOnTek.com

# Start both Express backend (port 5000) and Vite frontend (port 5173) concurrently
npm run dev
```

### Production Build & Standalone Deployment
```bash
# 1. Build client bundle into client/dist/
npm run build

# 2. Run standalone Express server in production mode
# Express will serve static assets from client/dist/ and handle all API/WebSocket traffic
NODE_ENV=production node server/index.js
```
The application will serve cleanly on `http://localhost:5000`.
