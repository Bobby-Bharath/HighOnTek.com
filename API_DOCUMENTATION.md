# HighOnTek — Backend API Documentation & Testing Guide
**Architecture:** Spring Boot 3.3.4 // Port 8080 // JPA Optimistic Locking // STOMP Real-Time Negotiation  
**Postman Collection File:** [`postman_collection.json`](file:///d:/Programming/HighOnTek.com/postman_collection.json)

---

## 1. Quick Start & Setup

### 1.1 Base URL & Environment
* **Local Backend URL:** `http://localhost:8080`
* **Content-Type:** `application/json`
* **Authentication:** `Authorization: Bearer <jwt_token>` (or HttpOnly `hot_jwt` cookie)

### 1.2 Demo Credentials
| Role | Email / Identifier | Password | Description |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@highontek.com` | `admin123` | HighOnTek HQ (Vikram - Lead Hardware Tech & Escrow Admin) |
| **Buyer 1** | `aman.sharma@gmail.com` | `gamer123` | Aman Sharma [ShroudFan99] (Verified Buyer, Bengaluru) |
| **Buyer 2** | `kabir.v@hotmail.com` | `gamer123` | Kabir Varma [ViperMain] (Competing Buyer, Mumbai) |

### 1.3 How to Import into Postman / Insomnia / Bruno
1. Open **Postman** (or Insomnia / Bruno / VSCode Thunder Client).
2. Click **Import** (top left).
3. Select or drag-and-drop [`postman_collection.json`](file:///d:/Programming/HighOnTek.com/postman_collection.json).
4. Run the **`1. Authentication & Identity -> Login (Admin)`** request.
5. The included Postman test script **automatically captures the JWT token** and stores it in the `{{jwt_token}}` variable for all subsequent authorized requests.

---

## 2. API Endpoints Catalog

### Group 1: Authentication & Identity (`/api/auth`)

#### 1.1 Admin / Buyer Login
* **Method:** `POST`
* **Path:** `/api/auth/login`
* **Auth Required:** No
* **Request Body:**
```json
{
  "identifier": "admin@highontek.com",
  "password": "admin123"
}
```
* **Success Response (`200 OK`):**
```json
{
  "token": "eyJhbGciOiJIUzUxMiJ9...",
  "token_type": "Bearer",
  "user": {
    "id": "usr_admin_01",
    "name": "HighOnTek HQ (Vikram - Lead Hardware Tech)",
    "email": "admin@highontek.com",
    "phone": "+919800000001",
    "role": "ADMIN",
    "auth_provider": "LOCAL",
    "avatar": "https://images.unsplash.com/...",
    "city": "Bengaluru",
    "email_verified": true,
    "phone_verified": true
  },
  "message": "Login successful."
}
```

#### 1.2 Register New User
* **Method:** `POST`
* **Path:** `/api/auth/register`
* **Auth Required:** No
* **Request Body:**
```json
{
  "name": "Rohan Mehta",
  "email": "rohan.mehta@example.com",
  "password": "password123",
  "phone": "+919876543210",
  "city": "Bengaluru",
  "role": "BUYER"
}
```
* **Success Response (`201 Created`):** Returns `AuthResponse` with JWT token and new user profile.

#### 1.3 Google OAuth Simulation
* **Method:** `POST`
* **Path:** `/api/auth/google`
* **Auth Required:** No
* **Request Body:**
```json
{
  "email": "google.gamer@gmail.com",
  "name": "Google Esports Gamer",
  "avatar": "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80",
  "idToken": "mock_google_oauth_token_991823"
}
```
* **Success Response (`200 OK`):** Logs in or registers Google user and returns token.

#### 1.4 Phone OTP Authentication
* **Method:** `POST`
* **Path:** `/api/auth/phone`
* **Auth Required:** No
* **Request Body:**
```json
{
  "phone": "+919811223344",
  "code": "123456",
  "name": "Verified Mobile Gamer"
}
```
* **Success Response (`200 OK`):** Verifies 6-digit OTP (`123456` in demo mode) and authenticates.

#### 1.5 Forgot Password
* **Method:** `POST`
* **Path:** `/api/auth/forgot-password`
* **Auth Required:** No
* **Request Body:**
```json
{
  "email": "aman.sharma@gmail.com"
}
```
* **Success Response (`200 OK`):**
```json
{
  "message": "Password reset instructions dispatched to your verified email."
}
```

#### 1.6 Execute Password Reset
* **Method:** `POST`
* **Path:** `/api/auth/reset-password`
* **Auth Required:** No
* **Request Body:**
```json
{
  "token": "rst_mock_token_for_testing",
  "newPassword": "newSecurePassword123"
}
```

#### 1.7 Current User Profile (`/me`)
* **Method:** `GET`
* **Path:** `/api/auth/me`
* **Auth Required:** Yes (`Bearer <token>`)
* **Success Response (`200 OK`):** Returns `UserDTO` of the authenticated principal.

#### 1.8 Logout
* **Method:** `POST`
* **Path:** `/api/auth/logout`
* **Auth Required:** Optional
* **Success Response (`200 OK`):** Clears authentication session.

---

### Group 2: Hardware Inventory & Showroom (`/api`)

#### 2.1 Get All Inventory Items
* **Method:** `GET`
* **Path:** `/api/items`
* **Query Parameters:**
  * `category` *(optional)*: `All`, `GPU`, `CPU`, `MONITOR`, `PSU`, `CHASSIS`, `AUDIO`
  * `status` *(optional)*: `AVAILABLE`, `IN_NEGOTIATION`, `SOLD`
  * `search` *(optional)*: Search keyword matching title, brand, or SKU
* **Success Response (`200 OK`):** Array of `InventoryItem` objects:
```json
[
  {
    "id": "itm_gpu_rtx3080_01",
    "sku": "HOT-GPU-3080-FE",
    "title": "NVIDIA GeForce RTX 3080 Founders Edition 10GB",
    "category": "GPU",
    "brand": "NVIDIA",
    "condition_grade": "PRISTINE",
    "condition_label": "Pristine [A+]",
    "asking_price": 38999,
    "min_price": 34000,
    "original_msrp": 62000,
    "status": "AVAILABLE",
    "thumbnail": "https://images.unsplash.com/...",
    "serial_number": "NV-3080FE-994012A",
    "stress_test_badge": "Burn-in Certified: 30m FurMark @ 71°C Max",
    "version": 0
  }
]
```

#### 2.2 Get Item by ID or SKU
* **Method:** `GET`
* **Path:** `/api/items/{id}` (e.g. `/api/items/itm_gpu_rtx3080_01` or `/api/items/HOT-GPU-3080-FE`)
* **Success Response (`200 OK`):** Single `InventoryItem` object with full inspection reports and accessories.

#### 2.3 Create New Inventory Item
* **Method:** `POST`
* **Path:** `/api/items`
* **Auth Required:** Recommended (Admin)
* **Request Body:**
```json
{
  "sku": "HOT-GPU-RTX4080-FE",
  "title": "NVIDIA GeForce RTX 4080 Founders Edition 16GB",
  "category": "GPU",
  "brand": "NVIDIA",
  "conditionGrade": "PRISTINE",
  "conditionLabel": "Pristine [A+]",
  "askingPrice": 78999,
  "minPrice": 72000,
  "originalMsrp": 119900,
  "status": "AVAILABLE",
  "thumbnail": "https://images.unsplash.com/photo-1587202372775-e229f172b9d7?auto=format&fit=crop&w=900&q=80",
  "serialNumber": "NV-4080FE-772910",
  "stressTestBadge": "Stress-Tested: FurMark 4K 64°C Max",
  "specs": "{\"vram\":\"16GB GDDR6X\",\"boost_clock\":\"2505 MHz\",\"cuda_cores\":\"9728 CUDA\"}",
  "inspectionReport": "{\"protocol\":\"FurMark 4K 60m loop\",\"thermals\":\"62°C Peak (Hotspot 74°C)\",\"stability\":\"Zero VRAM bit flips, stock VBIOS\",\"physical\":\"Immaculate FE finish, zero scratches\"}"
}
```
* **Success Response (`201 Created`):** Returns persisted entity with assigned ID and `@Version: 0`.

#### 2.4 Update Item
* **Method:** `PUT`
* **Path:** `/api/items/{id}`
* **Request Body:**
```json
{
  "askingPrice": 36999,
  "minPrice": 32000,
  "stressTestBadge": "Re-benchmarked: 70°C Peak under FurMark 4K"
}
```
* **Success Response (`200 OK`):** Returns updated `InventoryItem`.

#### 2.5 Delete Item
* **Method:** `DELETE`
* **Path:** `/api/items/{id}`
* **Success Response:** `204 No Content`

#### 2.6 Marketplace Statistics
* **Method:** `GET`
* **Path:** `/api/stats`
* **Success Response (`200 OK`):**
```json
{
  "total_items": 4,
  "available_items": 2,
  "in_negotiation": 1,
  "staged_items": 0,
  "sold_items": 1,
  "active_sessions": 1,
  "total_revenue": 35000
}
```

---

### Group 3: Negotiation & Chat Desk (`/api/sessions`)

#### 3.1 List Channels
* **Method:** `GET`
* **Path:** `/api/sessions?userId={userId}&role={role}`
* **Query Parameters:**
  * `userId`: User ID (`usr_buyer_aman`)
  * `role`: `BUYER` (returns user's sessions) or `ADMIN` (returns all active marketplace sessions)
* **Success Response (`200 OK`):** Array of negotiation channel summaries with unread counts.

#### 3.2 Get Session Transcript & Status
* **Method:** `GET`
* **Path:** `/api/sessions/{id}`
* **Success Response (`200 OK`):**
```json
{
  "id": "cs_gpu_rtx3080_aman",
  "item_id": "itm_gpu_rtx3080_01",
  "item_title": "NVIDIA GeForce RTX 3080 Founders Edition 10GB",
  "item_sku": "HOT-GPU-3080-FE",
  "buyer_id": "usr_buyer_aman",
  "buyer_name": "Aman Sharma",
  "status": "OPEN",
  "asking_price": 38999,
  "last_offer_amount": null,
  "agreed_price": null,
  "messages": [...]
}
```

#### 3.3 Create or Resume Negotiation Channel
* **Method:** `POST`
* **Path:** `/api/sessions`
* **Request Body:**
```json
{
  "itemId": "itm_gpu_rtx3080_01",
  "buyerId": "usr_buyer_aman"
}
```
* **Success Response (`200 OK` or `201 Created`):** Returns existing open session or newly initialized session with welcome bot message.

#### 3.4 Append Chat Message
* **Method:** `POST`
* **Path:** `/api/sessions/{id}/messages`
* **Request Body:**
```json
{
  "senderId": "usr_buyer_aman",
  "senderRole": "BUYER",
  "senderName": "Aman Sharma",
  "content": "Hi, what were the peak hotspot thermals during the FurMark stress loop?"
}
```
* **Success Response (`201 Created`):** Broadcasts payload to `/topic/session.{id}` STOMP subscribers.

#### 3.5 Submit Structured Counter-Offer
* **Method:** `POST`
* **Path:** `/api/sessions/{id}/offer`
* **Request Body:**
```json
{
  "senderId": "usr_buyer_aman",
  "senderRole": "BUYER",
  "senderName": "Aman Sharma",
  "amount": 35500,
  "messageText": "Proposing ₹35,500 with immediate UPI settlement."
}
```
* **Success Response (`200 OK`):** Updates session `last_offer_amount`, `offer_status: PENDING`, and emits offer card message.

#### 3.6 Accept Counter-Offer
* **Method:** `POST`
* **Path:** `/api/sessions/{id}/accept-offer`
* **Request Body:**
```json
{
  "senderId": "usr_admin_01",
  "senderRole": "ADMIN",
  "senderName": "HighOnTek HQ (Vikram)"
}
```
* **Success Response (`200 OK`):** Sets `agreed_price` and transitions status to `AGREED`.

#### 3.7 Decline Counter-Offer
* **Method:** `POST`
* **Path:** `/api/sessions/{id}/decline-offer`
* **Request Body:**
```json
{
  "senderId": "usr_admin_01",
  "senderRole": "ADMIN",
  "senderName": "HighOnTek HQ (Vikram)",
  "reason": "Offer is below our lab floor margin. Propose ₹36,500."
}
```

#### 3.8 Request UPI Payment & QR Code
* **Method:** `POST`
* **Path:** `/api/sessions/{id}/request-upi`
* **Request Body:**
```json
{
  "senderId": "usr_admin_01",
  "senderName": "HighOnTek HQ (Vikram)",
  "upiId": "highontek.store@okhdfcbank"
}
```
* **Success Response (`200 OK`):** Generates UPI payment payload and encoded QR server image URL.

#### 3.9 Submit Payment UTR & Address
* **Method:** `POST`
* **Path:** `/api/sessions/{id}/submit-payment`
* **Request Body:**
```json
{
  "senderId": "usr_buyer_aman",
  "senderRole": "BUYER",
  "senderName": "Aman Sharma",
  "utr": "431289004521",
  "screenshotUrl": "https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&w=400&q=80",
  "shippingAddress": "Flat 402, Apex Cyber Heights, Indiranagar, Bengaluru - 560038"
}
```
* **Success Response (`200 OK`):** Attaches 12-digit UTR and switches channel to `PAYMENT_PENDING`.

#### 3.10 Verify Payment & Mark Sold (Optimistic Locking)
* **Method:** `POST`
* **Path:** `/api/sessions/{id}/verify-payment`
* **Request Body:**
```json
{
  "trackingNumber": "BD-EXP-8891240-IN"
}
```
* **Success Response (`200 OK`):**
  1. Checks item `@Version` and locks SKU as `SOLD`.
  2. Binds buyer and final sale price.
  3. Assigns BlueDart tracking consignment.
  4. **Automatically broadcasts concurrency locks (`SYSTEM_LOCK` / `SOLD_TO_OTHER`) to all competing buyer channels for the same item.**

---

### Group 4: Admin Operations Desk (`/api/admin`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/admin/staging` | Lists draft/staged items on Workbench |
| `POST` | `/api/admin/staging` | Creates a new draft hardware unit |
| `POST` | `/api/admin/staging/{id}/publish` | Publishes staged item to public showroom |
| `POST` | `/api/admin/items/{id}/unpublish` | Pulls showroom item back into staging |
| `POST` | `/api/admin/items/{id}/toggle-pending` | Flags an item as `SALE_PENDING` |
| `PATCH` | `/api/admin/items/{id}/price` | Quick adjusts `askingPrice` and `minPrice` |
| `GET` | `/api/admin/live-sales` | Lists showroom items currently on sale |
| `GET` | `/api/admin/orders` | Historical ledger of all completed/settled sales |
| `PATCH` | `/api/admin/orders/{sessionId}/tracking` | Updates BlueDart AWB tracking number & carrier |
| `GET` | `/api/admin/negotiations` | CRM feed of buyers grouped by open channels |
| `GET` | `/api/admin/settings` | Gets platform UPI ID and announcement ticker |
| `POST` | `/api/admin/settings` | Updates platform configuration |

---

### Group 5: System Health & Utilities (`/api`)

#### 5.1 Service Health Check
* **Method:** `GET`
* **Path:** `/api/health`
* **Success Response (`200 OK`):**
```json
{
  "status": "ok",
  "service": "HighOnTek Spring Boot API",
  "framework": "Spring Boot 3.3.4",
  "timestamp": "2026-11-28T09:00:00"
}
```

#### 5.2 List All Users
* **Method:** `GET`
* **Path:** `/api/users`
* **Success Response (`200 OK`):** Returns all registered and seeded users with masked credentials.

#### 5.3 Update User Profile
* **Method:** `PUT`
* **Path:** `/api/users/{id}`
* **Auth Required:** Authenticated User or Admin
* **Request Body:**
```json
{
  "name": "Verified Mobile Gamer (VIP)",
  "tagline": "Radiant Valorant & Apex Legend",
  "city": "Bengaluru",
  "phone": "+91 98765 43210",
  "upiId": "shroud@okhdfcbank"
}
```
* **Success Response (`200 OK`):**
```json
{
  "id": "usr_p_0bf7662aa49a4f",
  "name": "Verified Mobile Gamer (VIP)",
  "tagline": "Radiant Valorant & Apex Legend",
  "city": "Bengaluru",
  "phone": "+91 98765 43210",
  "upi_id": "shroud@okhdfcbank",
  "role": "BUYER"
}
```

#### 5.4 Bundle Negotiation Engine & 30-Item Deals
* **Method:** `POST`
* **Path:** `/api/sessions/bundle`
* **Request Body:**
```json
{
  "buyerId": "usr_p_0bf7662aa49a4f",
  "itemIds": ["it_gpu_rtx3080_01", "it_cpu_ryzen7_02", "...up to 30 items"]
}
```
* **Description:** Creates a unified bundle deal with a lead component and attached bundle line items. Enforces a maximum cap of 30 physical hardware components per negotiation channel.

#### 5.5 Optional Delivery Service & Fulfillment Selection
* **Method:** `POST`
* **Path:** `/api/sessions/{id}/fulfillment`
* **Request Body:**
```json
{
  "fulfillmentType": "SELF_PICKUP", // or "BUYER_COURIER", "HIGHONTEK_DELIVERY"
  "shippingAddress": "Flat 402, Apex Cyber Heights, Bengaluru",
  "notes": "Door delivery with bench warranty seal"
}
```
* **Description:** Updates the session's delivery mode. Self-pickup and 3rd-party buyer couriers are free (₹0 delivery charge). When HighOnTek Insured Delivery is selected, freight and transit insurance fees are automatically calculated and reflected in the live interactive bill.

#### 5.6 Cross-Negotiation Price Sync
* **WebSocket Destination:** `/topic/buyer.{buyerId}.price_sync`
* **Description:** Real-time event emitted whenever any component's price is updated in an individual or bundle negotiation. Synchronizes the agreed price across all concurrent channels involving that buyer and component.

#### 5.7 Reset & Re-Seed Demo Database
* **Method:** `POST`
* **Path:** `/api/reset-demo`
* **Success Response (`200 OK`):**
```json
{
  "message": "Demo database reset and re-seeded successfully.",
  "timestamp": "2026-11-28T09:00:00"
}
```

---

## 3. Real-Time STOMP WebSocket Messaging

* **STOMP Endpoint (SockJS Fallback):** `http://localhost:8080/ws-negotiation`
* **STOMP Endpoint (Native WebSocket):** `ws://localhost:8080/ws-negotiation-native`

### Subscription Topics
| Topic | Payload Description |
| :--- | :--- |
| `/topic/session.{sessionId}` | New text message, offer proposal, UPI QR, or payment verification |
| `/topic/session.{sessionId}.updated` | Session entity status update (e.g. `AGREED`, `PAYMENT_PENDING`, `SOLD`) |
| `/topic/sessions_list_updated` | Trigger signal to refresh active negotiation sidebar |
| `/topic/marketplace.itemSold` | Global concurrency alert when an item is sold |
| `/topic/stats_updated` | Global showroom inventory and sales metrics update |

---

## 4. End-to-End Test Scenarios for Postman

### Scenario A: Complete Happy-Path Chat-to-Buy Sale
1. **Login:** Send `Login (Admin)` (stores token).
2. **Browse:** Send `Get All Inventory Items`. Pick an available item ID (e.g., `itm_gpu_rtx3080_01`).
3. **Open Room:** Send `Create or Resume Negotiation Session` with `itemId` and `buyerId: usr_buyer_aman`.
4. **Propose Counter:** Send `Submit Structured Counter-Offer` with `amount: 36000`.
5. **Accept:** Send `Accept Proposed Offer` (locks price at ₹36,000).
6. **Request UPI:** Send `Request UPI Payment & QR Code` (generates QR).
7. **Submit UTR:** Send `Submit Payment Proof` with `utr: "431289004521"`.
8. **Verify & Mark Sold:** Send `Verify Payment & Finalize Sale` with BlueDart tracking.
9. **Verify Sold:** Send `Get Item by ID` — status is now `SOLD`.

### Scenario B: Concurrency Lock Race Condition Test
1. Two different buyers open negotiation sessions for the same 1-of-1 SKU (`itm_gpu_rtx3080_01`):
   * Buyer 1 session: `cs_gpu_buyer1`
   * Buyer 2 session: `cs_gpu_buyer2`
2. Admin verifies payment for Buyer 1 via `/api/sessions/cs_gpu_buyer1/verify-payment`.
3. Open `cs_gpu_buyer2`: it automatically receives `SYSTEM_LOCK` message, status becomes `SOLD_TO_OTHER`, and input is locked.
4. Any attempt to verify payment again on `cs_gpu_buyer2` returns `409 CONFLICT` due to optimistic locking (`@Version`).
