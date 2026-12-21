# HighOnTek // Verified Esports Hardware & Negotiation Exchange

> **MVP Architecture:** High-touch, negotiation-first e-commerce marketplace specializing in verified, pre-owned gaming peripherals. Replaces the traditional cart-and-checkout pipeline with a real-time **Chat-to-Buy** model.

---

## ⚡ Core Concept: The "Chat-to-Buy" Paradigm

Traditional e-commerce carts fail enthusiast gaming peripherals. When dealing with ultralight wireless mice, rapid-trigger Hall Effect keyboards, and audiophile transducers, value is defined by:
- Microscopic skate and shell wear
- Sensor jitter scores under competitive flicking
- Switch actuation tension and debounce latency
- Included batch revisions and accessories

Instead of a generic *"Add to Cart"*, HighOnTek anchors each listing to a **unique hardware SKU**. Buyers click **"Negotiate & Buy"** to open an immediate, real-time negotiation channel directly with the platform administrator to agree on pricing in Indian Rupee (₹) and coordinate manual UPI settlement.

---

## 🎨 Visual Identity: Precision Cyber Dark

- **Base Palette:** Matte Obsidian (`#09090B`) and Elevated Charcoal (`#18181B`) backgrounds with fine cyber-borders (`#27272A`).
- **Accents:** High-energy Crimson / Red (`#EF4444`, `#DC2626`) for primary CTAs, glowing borders, and active status indicators.
- **Typography:**
  - **Space Grotesk** for technical, squared-off headers.
  - **Inter** for dense spec sheets, inspection logs, and chat interfaces.
  - **JetBrains Mono** for SKUs, serial numbers, and benchmark readouts.
- **UI Mechanics:** Condition-grade pill badges, hover-to-reveal specifications, interactive macro-photography magnifier (2.5x zoom), and anchored real-time chat rooms.

---

## 🎮 Graded Condition Scale

| Grade Badge | Rating | Verification Criteria |
| :--- | :---: | :--- |
| **Pristine [A+]** | 99-100% | Zero shine on clicks, 0 cosmetic flaws, battery health 98%+, flawless glide. |
| **Near Mint [A]** | 90-98% | Sub-millimeter micro-scuffs only, mechanically 100% bench-certified. |
| **Light Wear [B+]** | 80-89% | Minor glossing on high-contact zones, velour ear-cup softening, fully functional. |
| **Battle Tested [B]** | 70-79% | Noticeable cosmetic finish wear, switches and sensors 100% calibrated. |

---

## 🔄 Core User Journey

```mermaid
flowchart LR
    A["1. Discovery<br/>Filter SKUs & Inspect Macro Photos"] --> B["2. Initiation<br/>Click 'Negotiate & Buy'"]
    B --> C["3. Negotiation Room<br/>Real-Time Chat & Structured Offers (₹)"]
    C --> D["4. Payment Request<br/>Admin Generates UPI QR Card"]
    D --> E["5. Verification & Fulfillment<br/>Buyer Submits UTR -> Admin Marks SOLD"]
```

1. **Discovery:** Users browse inventory filtered by peripheral category (Mice, Keyboards, Audio, Artisan Pads) and inspect macro-photography and graded condition reports.
2. **Initiation:** The buyer clicks *"Negotiate & Buy"* on a specific item to open a dedicated transaction session.
3. **Negotiation Room:** A real-time chat interface (Socket.IO) where the buyer and admin discuss hardware condition, submit structured counter-offers in Rupee (₹), and agree on the final price.
4. **UPI Settlement:** Admin generates an official UPI payment request with amount embedded and QR code. Buyer submits their 12-digit bank UTR reference.
5. **Fulfillment:** Admin verifies the manual payment transfer in the chat, marks the unique item as "Sold" across the platform, and issues BlueDart/Express tracking details.

---

## 🛠️ Tech Stack & Architecture

- **Backend:**
  - **Runtime:** Node.js v25+
  - **Server:** Express 5.x
  - **Real-Time Engine:** Socket.IO 4.x (bidirectional sub-millisecond events, rooms, typing indicators)
  - **Database:** Native `node:sqlite` (`DatabaseSync` - synchronous SQLite built into Node 22.5+, zero C++ native compile dependencies)
- **Frontend:**
  - **Framework:** React 19 + Vite 8
  - **Styling:** Tailwind CSS 3.4 (custom Precision Cyber Dark design system)
  - **Icons:** Lucide React
  - **Audio Engine:** Web Audio API (tactile mechanical click & chime synthesizer)
  - **Celebration FX:** `canvas-confetti`

---

## 🚀 Getting Started

### 1. Install Dependencies
```bash
# Install server dependencies
npm install

# Install client dependencies
cd client && npm install && cd ..
```

### 2. Start Full-Stack Dev Environment
```bash
npm run dev
```
- **Web App:** [http://localhost:5173](http://localhost:5173)
- **API & Socket Server:** [http://localhost:5000](http://localhost:5000)

### 3. Testing Perspectives (Dual-Role Testing)
Use the **Perspective Switcher** in the top navigation bar to toggle between:
- **Aman Sharma [ShroudFan99]** (Competitive Valorant Buyer)
- **Kabir Varma [ViperMain]** (CS2 Faceit Level 10 Buyer)
- **HighOnTek HQ (Vikram - Lead Tech)** (Platform Admin & Hardware Verifier)

Open two browser tabs side-by-side to test real-time chat, counter-offers, and UPI payment verification live!

---

## 📁 Repository Structure

```
HighOnTek.com/
├── client/                     # Vite + React 19 Frontend
│   ├── src/
│   │   ├── components/
│   │   │   ├── Navbar.jsx              # Perspective switcher, logo, sound toggle
│   │   │   ├── HeroBanner.jsx          # Cyber dark pitch & real-time radar stats
│   │   │   ├── InventoryFilter.jsx     # Category, grade, status & sort filters
│   │   │   ├── InventoryCard.jsx       # Condition grade badge, hover spec reveal
│   │   │   ├── MacroInspectionModal.jsx# 2.5x macro lens, bench reports, wear log
│   │   │   ├── NegotiationRoom.jsx     # Anchored chat, offers, UPI QR, UTR verification
│   │   │   ├── AdminDashboard.jsx      # Active negotiation radar & SKU management
│   │   │   ├── NewItemModal.jsx        # Admin modal to register new hardware SKUs
│   │   │   └── DemoTourModal.jsx       # Platform blueprint architectural walkthrough
│   │   ├── context/
│   │   │   └── AppContext.jsx          # Global state & Socket.IO bus listeners
│   │   ├── utils/
│   │   │   ├── audio.js                # Web Audio API mechanical switch SFX
│   │   │   └── socket.js               # Socket.IO client instance
│   │   ├── App.jsx                     # Root application coordinator
│   │   ├── index.css                   # Tailwind base & cyber grid styling
│   │   └── main.jsx                    # React entry point
│   ├── index.html                      # Space Grotesk & Inter typography
│   ├── tailwind.config.js              # Precision Cyber Dark theme colors & shadows
│   └── vite.config.js                  # Proxy configuration to port 5000
│
├── server/                     # Express & Socket.IO Backend
│   ├── db.js                           # Native node:sqlite schema, queries & seed data
│   ├── socket.js                       # Real-time negotiation room event handlers
│   └── index.js                        # REST API endpoints & server bootstrap
│
├── highontek.db                # SQLite database file
└── package.json                # Root scripts and concurrently orchestrator
```

---

## 🛡️ License
MIT License. Built for HighOnTek.
