# StringArt V2 — Technical Specification & Project Architecture Document

---

## 1. Executive Summary & Project Overview

**StringArt V2** is a specialized, end-to-end full-stack computer vision and algorithmic crafting platform. It transforms standard digital photographs (portraits, landscapes, logos) into physical circular string art created by winding a continuous thread across 240 perimeter pins.

The system addresses the major bottlenecks in manual string art creation:
1. **Algorithmic Line Optimization:** Computes the optimal sequence of 2,000–5,000 straight thread segments connecting circular pins using a greedy dark-pixel reduction algorithm.
2. **Hands-Free Voice Weaving Assistant:** A real-time voice guide that speaks pin-to-pin navigation instructions step-by-step with customizable pacing and automatic cloud bookmarking.
3. **Dual Manufacturing Outputs:** Generates both CNC machine G-Code (`.nc`) for automated winding machines and vector PDF instruction manuals with embedded QR codes for human crafters.
4. **Cloud-Native Asset Pipeline:** Synchronizes high-resolution canvases, vector manuals, and preview imagery across AWS S3 and local storage with secure 7-day SigV4 presigned URLs.

---

## 2. Technology Stack

### 2.1 Frontend Mobile Application (React Native / Expo)

| Layer / Category | Technology / Library | Version | Architectural Role & Purpose |
| :--- | :--- | :--- | :--- |
| **Core Framework** | React Native | 0.88.0 | Cross-platform native mobile application engine |
| **App Platform & Tooling** | Expo SDK | ~58.0.19 | Application lifecycle, bundling, native modules |
| **Language & Typing** | TypeScript | ^5.3.3 | Static typing, interface contracts, compile-time safety |
| **Routing & Navigation** | Expo Router | ~58.0.26 | File-based typed routing, nested stack navigation |
| **Interactive Canvas** | React Native WebView | 14.0.1 | High-DPI HTML5 canvas bridge for string animation |
| **Safe Area Insets** | React Native Safe Area Context | ~5.10.1 | Hardware button & notch clearance across Android/iOS |
| **Iconography & Theming** | Lucide React Native | ^1.60.0 | Lightweight SVG icons matching studio design system |
| **Speech & Audio** | Expo Speech / Web Audio | ~58.0.3 | Spoken pin-to-pin voice navigation synthesis |
| **Secure Credentials** | Expo Secure Store | ~58.0.2 | Hardware-backed encrypted storage for JWT tokens |
| **File Sharing** | Expo Sharing & FileSystem | ~58.0.20 | Downloading & exporting PDF manuals & G-code files |
| **Gestures & Animations** | React Native Reanimated | 4.7.1 | Fluid UI transitions, modal displays, micro-interactions |

### 2.2 Backend API, Computer Vision & Algorithmic Engine

| Layer / Category | Technology / Library | Version | Architectural Role & Purpose |
| :--- | :--- | :--- | :--- |
| **Runtime Environment** | Python | 3.11+ | High-performance asynchronous backend runtime |
| **API Framework** | FastAPI | 0.134.0 | Modern async ASGI REST framework with OpenAPI docs |
| **ASGI Server** | Uvicorn | 0.41.0 | Asynchronous HTTP/1.1 and WebSocket server implementation |
| **Data Validation** | Pydantic v2 | 2.12.5 | Strict request/response validation and settings management |
| **Image Processing** | Pillow (PIL) | 12.3.0 | Square cropping, resizing, grayscale conversions |
| **Computer Vision** | OpenCV Headless | 4.11.0 | Fast image matrices, circular masking, line rasterization |
| **Vector Math Engine** | NumPy | 2.4.6 | High-speed Bresenham path integration & matrix subtraction |
| **AI Background Removal** | Rembg (ONNX Runtime) | 2.0.85 | Automatic portrait subject isolation before weaving |
| **Vector PDF Generation** | ReportLab | 5.0.1 | Multi-page A4 manual compilation with embedded QR codes |
| **Machine G-Code Engine** | Custom Generator | In-House | G00/G01 machine tool paths for CNC string winders |

### 2.3 Database, Cloud Storage & Infrastructure

| Layer / Category | Technology / Library | Version | Architectural Role & Purpose |
| :--- | :--- | :--- | :--- |
| **Relational Database** | PostgreSQL | 15+ / 16+ | ACID relational store with `pgcrypto` & JSONB support |
| **Database ORM** | SQLAlchemy | 2.0.30 | Object-relational mapping, transactional integrity |
| **Database Driver** | Psycopg2-binary | 2.9.9 | Production-grade C-optimized PostgreSQL client adapter |
| **Cloud Object Storage** | Amazon Web Services S3 | API SigV4 | Distributed cloud storage for images, G-code, and PDFs |
| **Cloud Storage SDK** | Boto3 & Botocore | 1.42.59 | S3 object uploads, bucket paginator, 7-day presigned URLs |
| **Local Storage Fallback** | Python Pathlib | Native | Zero-dependency disk storage mode during local development |

### 2.4 Security, Payment Gateway & External Services

| Layer / Category | Technology / Library | Version | Architectural Role & Purpose |
| :--- | :--- | :--- | :--- |
| **Token Authentication** | PyJWT | 2.10.1 | HS256 signed JSON Web Tokens (Access + Refresh tokens) |
| **Password Encryption** | Passlib & Bcrypt | 5.0.0 | Salted hash verification for user authentication |
| **Payment Gateway** | Razorpay SDK | 2.0.1 | Order initialization, payments capture, webhook support |
| **Payment Verification** | HMAC-SHA256 | Native | Cryptographic verification of payment signature proofs |
| **Email Delivery** | SMTP & SMTPLib | RFC 821 | Delivery of 6-digit verification and password reset OTPs |

---

## 3. High-Level Architecture & Flow Diagrams

The following diagrams are formatted to fit cleanly on standard A4 dimensions during document/PDF export.

### 3.1 High-Level Platform Architecture

```mermaid
flowchart TD
    subgraph Client["Mobile App (React Native / Expo)"]
        UI["Studio / Generation Screen"]
        VoiceView["Voice Assistant Canvas"]
        ArtsGallery["My Arts Gallery"]
        BillingUI["Razorpay Wallet Modal"]
    end

    subgraph Gateway["FastAPI Backend Service"]
        AuthRouter["Auth & OTP Router (/api/auth, /api/passwords)"]
        ArtRouter["Generation Router (/api/generation)"]
        SpeechRouter["Speech & Bookmark Router (/api/speech)"]
        PayRouter["Payment Router (/api/payments)"]
    end

    subgraph StorageLayer["Data & Persistence"]
        PG[("PostgreSQL Database")]
        S3["AWS S3 / Local Storage"]
    end

    Client -->|REST & SigV4 Requests| Gateway
    Gateway -->|CRUD & Relations| PG
    Gateway -->|Put / Get / Presign| S3
    VoiceView <-->|Spoken Instructions & Step Sync| SpeechRouter
    BillingUI <-->|Order & Signature Verification| PayRouter
```

---

### 3.2 Algorithmic Image-to-String Pipeline

```mermaid
flowchart TD
    A["Raw Input Image (Photo/Portrait)"] --> B["Square Crop & Grayscale Conversion"]
    B --> C["Circular Mask & Inverted Intensity Matrix"]
    C --> D["Precompute 240 Pin Coordinates on Hoop"]
    D --> E["Precalculate Bresenham Pixel Paths Between Pins"]
    
    subgraph Iteration["Greedy Line Selection Loop (2,000 - 5,000 Lines)"]
        F["Evaluate Contrast Score for all Candidate Lines"] --> G["Select Line with Highest Dark-Pixel Integral"]
        G --> H["Subtract Fixed Opacity Weight from Matrix Pixels"]
        H --> I["Append Destination Pin to Sequence"]
    end
    
    E --> F
    I --> J{"Iteration Limit Reached?"}
    J -- No --> F
    J -- Yes --> K["Completed Pin Sequence"]
    
    K --> L["1. Render Canvas Preview PNG"]
    K --> M["2. Generate CNC G-Code (.nc)"]
    K --> N["3. Build Vector PDF Manual with QR Code"]
    K --> O["4. Generate Spoken Voice Steps JSON"]
```

---

### 3.3 Hands-Free Voice Assistant Real-Time Weaving Loop

```mermaid
flowchart TD
    Init["Open Voice Assistant (Load Step & Bookmark)"] --> Fetch["GET /api/speech/play"]
    Fetch --> CanvasInit["Initialize 240-Pin Canvas in WebView"]
    
    CanvasInit --> Play{"Playback State"}
    Play -- "Play / Resume" --> Speak["Speak Pin Transition Audio ('Go to Pin X')"]
    Speak --> WeaveAnim["Animate String from Pin A to Pin B"]
    WeaveAnim --> Timer["Wait for Interval Timer (e.g., 2.0s)"]
    Timer --> IncStep["Step Index + 1"]
    IncStep --> AutoSave["Auto-Save Bookmark to DB"]
    AutoSave --> Play
    
    Play -- "User Pauses" --> PauseWait["Halt Animation & Keep Strings Drawn"]
    Play -- "Scrubbing (±10)" --> FastSeek["Instant Batch Add/Remove Strings"]
    FastSeek --> Play
```

---

### 3.4 User Journey & Credit / Payment Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor User as Artist / User
    participant App as Mobile App (Expo)
    participant API as FastAPI Backend
    participant DB as PostgreSQL
    participant RZP as Razorpay Gateway

    User->>App: Sign Up / Register
    App->>API: POST /api/auth/signup
    API->>User: Sends 6-Digit Email OTP
    User->>App: Enters OTP
    App->>API: POST /api/passwords/verify
    API->>DB: Create User & Grant 10 Free Credits
    API-->>App: Return JWT Access & Refresh Tokens

    User->>App: Upload Image & Click Generate
    App->>API: POST /api/generation/generate
    API->>DB: Check & Deduct 1 Credit
    API->>API: Execute Greedy Line Optimizer
    API->>DB: Store Generated Assets (URLs, Lines, Thread)
    API-->>App: Return Art ID & Live Presigned URLs

    User->>App: Runs Out of Credits -> Taps 'Buy Credits'
    App->>API: POST /api/payments/launch (e.g., Creator Plan)
    API->>RZP: Create Order
    API-->>App: Return order_id & Key ID
    App->>RZP: Complete Payment via Checkout
    RZP-->>App: payment_id & signature
    App->>API: POST /api/payments/verify
    API->>API: Verify HMAC-SHA256 Signature
    API->>DB: Credit 25/60/150 Coins to User Wallet
    API-->>App: Payment Verified & Wallet Updated
```

---

### 3.5 Database Entity-Relationship Model

```mermaid
erDiagram
    USERS ||--o{ ARTS : owns
    USERS ||--o{ VOICE : configures
    USERS ||--|| CREDITS : maintains
    USERS ||--o{ PAYMENTS : executes
    ARTS ||--o{ VOICE : generates

    USERS {
        uuid user_id PK
        varchar name
        varchar email UK
        varchar password
        timestamp created_at
        timestamp updated_at
    }

    ARTS {
        varchar art_id PK
        uuid user_id FK
        text art_name
        int lines
        varchar thread
        text image_url
        text canvas_url
        text gcode_url
        text script_url
        timestamp created_at
        timestamp updated_at
    }

    VOICE {
        uuid voice_id PK
        uuid user_id FK
        varchar art_id FK
        jsonb speech
        int bookmark
        numeric interval
        timestamp created_at
        timestamp updated_at
    }

    CREDITS {
        uuid user_id PK, FK
        int wallet
        timestamp created_at
        timestamp updated_at
    }

    PAYMENTS {
        uuid payment_id PK
        uuid user_id FK
        varchar plan
        numeric purchase_amount
        varchar status
        varchar order_id
        varchar razorpay_payment_id
        varchar razorpay_signature
        varchar payment_method
        varchar transaction_ref
        timestamp created_at
        timestamp verified_at
    }
```

---

## 4. Core System Modules & Functional Details

### 4.1 Algorithmic String Generation Engine
* **Pin Arrangement:** 240 pins placed symmetrically at radius $R = \frac{\text{size}}{2} - 14$ px around the perimeter:
  $$\theta_i = \frac{2\pi \cdot i}{240}, \quad x_i = c_x + R\cos(\theta_i), \quad y_i = c_y + R\sin(\theta_i)$$
* **Bresenham Pixel Mapping:** All potential chords connecting pin $i$ to pin $j$ ($240 \times 239 / 2 = 28,680$ combinations) are mapped to discrete coordinates in memory.
* **Greedy Selection Criteria:** At current pin $p_{\text{curr}}$, evaluate all candidate pins $p_{\text{next}}$ (excluding pins within $\pm 10$ neighboring positions to avoid chord clustering). The line with the highest cumulative darkness is chosen:
  $$\text{Score}(L) = \sum_{(x,y) \in L} (255 - I(x,y))$$
* **Pixel Intensity Decay:** After selecting chord $L^*$, line pixels are brightened by a fixed thread opacity factor to simulate physical thread coverage:
  $$I(x,y) \leftarrow \min(255, I(x,y) + \alpha)$$

### 4.2 Voice Weaving Assistant Module
* **Speech Synthesis:** Spoken English audio cues are generated per step (e.g., *"Pin 128"* or *"Start at pin 1, go to pin 60"*). Spoken numbers use words to prevent TTS engines from spelling out digits.
* **HTML5 Canvas Animation inside WebView:** High-DPI canvas scales dynamically with `window.devicePixelRatio`.
* **Zero-Reload Thread Thickness Switching:** Selecting between thread gauges (`0.11 mm`, `0.16 mm`, `0.19 mm`) recalculates `ctx.lineWidth = thickness \times (\text{size} / 500)` and invokes `window.setThreadThickness` via `injectJavaScript` without triggering WebView DOM reloads.
* **Rapid Scrubbing ($\pm 10$ Steps):** Long-pressing the fast-forward (`>>`) or fast-backward (`<<`) buttons rapidly steps through lines in batches of 10, instantly redrawing string geometry on the circular canvas.
* **Automatic Cloud Bookmarking:** Current step position is automatically debounced and persisted to the `voice` database table (`bookmark`), enabling seamless resumption across devices.

### 4.3 Manufacturing Output Generators
1. **CNC G-Code Generator (`.nc`):** Converts pin coordinates into standard industrial G00 rapid positioning and G01 linear feed commands with spindle/stepper control parameters for automated string art winding machines.
2. **Instruction Manual Generator (PDF):** ReportLab-powered A4 vector booklet containing:
   * **Cover Page:** Centered preview of the rendered string artwork, title, line count, and thread specification.
   * **Mobile QR Code:** Direct deep-link QR code that navigates directly to the Hands-Free Voice Assistant view for that art piece.
   * **Tabular Step Chart:** Clear, high-contrast tables showing Step Number, From Pin, To Pin, and Spoken Direction.

### 4.4 Cloud Storage Service & URL Management
* **Dual-Mode Operation:** Operates in pure S3 cloud mode when AWS credentials are present, or local filesystem mode (`backend/storage/`) during offline development.
* **SigV4 Presigned URLs:** Files uploaded to S3 are delivered to mobile clients via 7-day presigned URLs (604,800 seconds max validity), eliminating mobile S3 403 `AccessDenied` errors.
* **Atomic Project Deletion Cascade:** Invoking `DELETE /api/delete-art` purges all related artifacts across both S3 prefixes and local folders:
  * Original user upload: `images/{user_id}/{art_id}.*`
  * Processed canvas: `images/{user_id}/canvas/{art_id}.*`
  * Rendered string art preview: `images/{user_id}/stringart/{art_id}.*`
  * CNC G-Code: `gcode/{user_id}/{art_id}.*`
  * Instruction Manual PDF: `scripts/{user_id}/{art_id}.*`
  * Voice assistant DB record: `DELETE FROM voice WHERE art_id = :art_id`
  * Art project DB record: `DELETE FROM arts WHERE art_id = :art_id`

---

## 5. REST API Specification

### 5.1 System & Health

#### `GET /api/system/health`
* **Description:** Health status check and database connectivity verification.
* **Auth:** None
* **Response (200 OK):**
```json
{
  "status": "healthy",
  "database": "connected",
  "storage_backend": "s3",
  "version": "2.0.0"
}
```

---

### 5.2 Authentication & Password Management

#### `POST /api/auth/signup`
* **Description:** Initiates user registration, hashes password, and emails a 6-digit OTP.
* **Request Body:**
```json
{
  "name": "Eswar Rao",
  "email": "user@example.com",
  "password": "SecurePassword123!"
}
```
* **Response (200 OK):**
```json
{
  "success": true,
  "message": "OTP verification email sent successfully.",
  "email": "user@example.com",
  "expires_in_minutes": 10
}
```

#### `POST /api/passwords/verify`
* **Description:** Validates registration OTP, persists new user, seeds 10 wallet credits, and returns JWT tokens.
* **Request Body:**
```json
{
  "email": "user@example.com",
  "otp": "481920",
  "name": "Eswar Rao",
  "password": "SecurePassword123!"
}
```
* **Response (200 OK):**
```json
{
  "success": true,
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5c...",
  "refresh_token": "eyJhbGciOiJIUzI1NiIsInR5c...",
  "token_type": "bearer",
  "user": {
    "user_id": "fdc40d56-d9c0-4b54-abff-bc928efdfe8b",
    "name": "Eswar Rao",
    "email": "user@example.com",
    "credits": 10
  }
}
```

#### `POST /api/auth/login`
* **Description:** Authenticates credentials and returns fresh JWT access and refresh tokens.
* **Request Body:** `application/x-www-form-urlencoded` or JSON `{ "username": "user@example.com", "password": "..." }`
* **Response (200 OK):**
```json
{
  "access_token": "eyJhbGciOi...",
  "refresh_token": "eyJhbGciOi...",
  "token_type": "bearer",
  "user": {
    "user_id": "fdc40d56-d9c0-4b54-abff-bc928efdfe8b",
    "name": "Eswar Rao",
    "email": "user@example.com",
    "credits": 10
  }
}
```

#### `POST /api/passwords/otp` & `POST /api/passwords/reset`
* **Description:** Initiates password reset flow via email OTP verification and sets new encrypted password.

---

### 5.3 Dashboard & Statistics

#### `GET /api/home/stats`
* **Description:** Returns high-level metrics for user profile cards.
* **Auth:** Bearer Token
* **Response (200 OK):**
```json
{
  "success": true,
  "stats": {
    "total_arts": 14,
    "completed_arts": 12,
    "pending_arts": 2,
    "wallet_balance": 9
  },
  "recent_arts": [
    {
      "art_id": "art_6b686e36-0353-44a8-8a7e-3bb95df03643",
      "art_name": "Portait Study #1",
      "lines": 3500,
      "thread": "0.16 mm",
      "image_url": "https://bucket.s3.amazonaws.com/...",
      "canvas_url": "https://bucket.s3.amazonaws.com/...",
      "created_at": "2026-10-27T18:04:12Z"
    }
  ]
}
```

---

### 5.4 Artwork Generation & Asset Management

#### `POST /api/generation/create`
* **Description:** Initializes a new art project shell and returns a unique `art_id`.
* **Request Body:**
```json
{
  "art_name": "Radha Krishna String Art"
}
```
* **Response (201 Created):**
```json
{
  "success": true,
  "art_id": "art_6b686e36-0353-44a8-8a7e-3bb95df03643",
  "art_name": "Radha Krishna String Art"
}
```

#### `POST /api/generation/image-upload`
* **Description:** Uploads the source portrait/image (multipart/form-data) to storage.
* **Request:** `multipart/form-data` with `art_id` and `file`.
* **Response (200 OK):**
```json
{
  "success": true,
  "art_id": "art_6b686e36-0353-44a8-8a7e-3bb95df03643",
  "image_url": "https://bucket.s3.amazonaws.com/images/..."
}
```

#### `POST /api/generation/generate`
* **Description:** Executes greedy line generation algorithm, builds G-code, synthesizes vector manual PDF, renders string art preview, produces spoken speech instructions, and deducts 1 credit.
* **Request Body:**
```json
{
  "art_id": "art_6b686e36-0353-44a8-8a7e-3bb95df03643",
  "lines": 4000,
  "thread": "0.16 mm"
}
```
* **Response (200 OK):**
```json
{
  "success": true,
  "art_id": "art_6b686e36-0353-44a8-8a7e-3bb95df03643",
  "canvas_url": "https://bucket.s3.amazonaws.com/...",
  "gcode_url": "https://bucket.s3.amazonaws.com/...",
  "script_url": "https://bucket.s3.amazonaws.com/...",
  "lines": 4000,
  "thread": "0.16 mm",
  "credits_remaining": 8
}
```

#### `GET /api/my-arts`
* **Description:** Lists all artwork records belonging to the authenticated user.
* **Response (200 OK):** Array of artwork records with presigned asset URLs.

#### `DELETE /api/delete-art?art_id={art_id}`
* **Description:** Completely deletes artwork, removing all associated files from S3/local storage, deleting the speech JSON from the `voice` table, and removing the project row from `arts`.
* **Response (200 OK):**
```json
{
  "success": true,
  "message": "Artwork 'Radha Krishna' deleted successfully.",
  "art_id": "art_6b686e36-0353-44a8-8a7e-3bb95df03643",
  "deleted_files": {
    "images": ["images/user/art_id.jpg"],
    "canvas": ["images/user/canvas/art_id.png"],
    "stringart": ["images/user/stringart/art_id.png"],
    "gcode": ["gcode/user/art_id.nc"],
    "scripts": ["scripts/user/art_id.pdf"]
  }
}
```

---

### 5.5 Voice Assistant & Speech Guidance

#### `GET /api/speech/play?art_id={art_id}`
* **Description:** Retrieves the structured step sequence and saved bookmark for voice-guided weaving.
* **Response (200 OK):**
```json
{
  "success": true,
  "art_id": "art_6b686e36-0353-44a8-8a7e-3bb95df03643",
  "total_steps": 4000,
  "bookmark": 1678,
  "interval": 2.0,
  "steps": [
    { "step": 1, "from": 1, "to": 60, "speech": "Start at pin one, go to sixty" },
    { "step": 2, "from": 60, "to": 182, "speech": "one hundred eighty-two" },
    { "step": 1678, "from": 80, "to": 213, "speech": "two hundred thirteen" },
    { "step": 4000, "from": 45, "to": 1, "speech": "Final step! Finish at pin one" }
  ]
}
```

#### `POST /api/speech/action`
* **Description:** Updates the weaving bookmark position or interval pacing.
* **Request Body:**
```json
{
  "art_id": "art_6b686e36-0353-44a8-8a7e-3bb95df03643",
  "bookmark": 1679,
  "interval": 2.5
}
```

---

### 5.6 Billing & Payment Gateway

#### `GET /api/payments/plans`
* **Description:** Lists available coin packages (Starter, Creator, Professional).

#### `POST /api/payments/launch`
* **Description:** Creates a Razorpay payment order.
* **Request Body:**
```json
{
  "plan": "Creator",
  "amount": 299.00
}
```

#### `POST /api/payments/verify`
* **Description:** Validates Razorpay HMAC-SHA256 signature, updates order to `verified`, and credits user wallet.
* **Request Body:**
```json
{
  "order_id": "order_ODZ1938103",
  "razorpay_payment_id": "pay_OEA819381",
  "razorpay_signature": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
}
```

---

## 6. Frontend Architecture & Business Logics

### 6.1 State Management & Custom React Hooks
* **`useVoiceAsistance` (`hooks/useVoiceAsistance.ts`):** 
  * Controls audio synthesis, interval countdowns, step navigation, and bookmark debouncing.
  * Implements `startFastStep` and `stopFastStep` intervals for smooth $\pm 10$ step rapid scrubbing.
* **`useStringGeneration` (`hooks/useStringGeneration.ts`):**
  * Coordinates image cropping, upload, line count configuration, and generation API polling.
* **`useArtsView` (`hooks/useArtsView.ts`):**
  * Handles gallery pagination, pull-to-refresh, optimistic project deletion, and asset preloading.
* **`useWallet` (`hooks/useWallet.ts`):**
  * Integrates with the Razorpay Mobile SDK, manages real-time credit updates, and initiates top-ups.

### 6.2 WebView-Canvas Native Bridge
The String Art Animation Canvas inside `VoiceStringAnimationCanvas` connects native React Native state to an isolated HTML5 Canvas through a communication bridge:
* **Mount & Readiness Handshake:** The embedded script emits a `{ type: 'READY' }` postMessage upon mounting. The native hook immediately synchronizes current step and thread thickness.
* **Zero-Reload Dynamic Updates:** Thickness changes are dispatched via `window.setThreadThickness(thickness, stepIndex)`. This avoids WebView page reloads and instantly repaints all woven lines using the new stroke width.
* **Step Navigation Protocol:** Dispatched via `window.goToStep(targetStep, isForward, duration)`. Single forward steps trigger animated line drawing; multi-step jumps ($\pm 10$ fast scrub) perform instantaneous batch rendering.

### 6.3 Universal Mobile Responsive Navigation Bar
* **Device Independence:** Uses `react-native-safe-area-context` with `edges={['top', 'left', 'right']}` on root screen containers, preventing duplicate bottom padding.
* **Clean Hardware Clearance:** The floating navbar capsule positions itself at `bottom: insets.bottom + 10` on devices with 3-button navigation bars (`< O |||`), gesture indicators, or iOS home indicators, maintaining an ergonomic, non-overlapping floating margin.

---

## 7. Project Directory Structure

```text
stringartv2/
├── backend/
│   ├── api/
│   │   ├── endpoints/
│   │   │   ├── arts.py              # Generation & gallery endpoints
│   │   │   ├── health.py            # Service health probe
│   │   │   ├── home.py              # Dashboard stats & previews
│   │   │   ├── login.py             # User authentication & JWT
│   │   │   ├── payments.py          # Razorpay orders & verification
│   │   │   ├── profile.py           # User account profile
│   │   │   ├── reset.py             # Password reset & OTP validation
│   │   │   ├── signup.py            # Account registration
│   │   │   └── speech.py            # Voice weaving step sequence
│   │   ├── deps.py                  # JWT Auth & DB session dependencies
│   │   └── router.py                # Main API route aggregator
│   ├── core/                        # Application configuration & security
│   ├── services/
│   │   ├── email_service.py         # SMTP OTP email delivery
│   │   ├── gcode_service.py         # CNC G-Code generator
│   │   ├── script_generation.py     # ReportLab PDF manual builder
│   │   ├── speech_generation.py     # TTS speech step processor
│   │   ├── storage.py               # S3 & Local filesystem storage
│   │   └── string_generator.py      # Core greedy computer vision algorithm
│   ├── database.sql                 # PostgreSQL DDL schema definition
│   └── main.py                      # FastAPI ASGI application entrypoint
│
└── stringart/                       # React Native (Expo) Mobile Application
    ├── src/
    │   ├── app/                     # Expo Router screen definitions
    │   ├── components/
    │   │   ├── arts/                # My Arts project gallery
    │   │   ├── billing/             # Wallet, credit plans & Razorpay modal
    │   │   ├── dashboard/           # Main studio dashboard
    │   │   ├── generation/          # String art generator & canvas views
    │   │   │   ├── voice/           # Hands-Free Voice Assistant module
    │   │   │   └── scripts/         # PDF instruction manual viewer
    │   │   ├── navbar/              # Universal floating bottom navigation pill
    │   │   ├── profile/             # Account management
    │   │   └── login/               # Authentication screens
    │   ├── hooks/                   # Custom business logic hooks
    │   ├── constants/               # Color palette & typography theme
    │   └── utils/                   # G-code parser & token storage
    ├── .env.local                   # Expo public client configuration
    └── app.json                     # Expo manifest & mobile configuration
```

