# StringArt V2 — Local Running & Setup Guide

This guide provides step-by-step instructions to configure, initialize, and run the **StringArt V2** project locally on your machine.

---

## Table of Contents
1. [Backend Setup](#1-backend-setup)
   - [1.1 Prerequisites](#11-prerequisites)
   - [1.2 Environment & Dependency Installation](#12-environment--dependency-installation)
   - [1.3 Environment Configuration (.env)](#13-environment-configuration-env)
     - [Step 1: Database Setup (PostgreSQL)](#step-1-database-setup-postgresql)
     - [Step 2: JWT Secret Key Configuration](#step-2-jwt-secret-key-configuration)
     - [Step 3: Storage Engine Setup (Local Disk vs AWS S3)](#step-3-storage-engine-setup-local-disk-vs-aws-s3)
     - [Step 4: Razorpay Payment Gateway Setup](#step-4-razorpay-payment-gateway-setup)
     - [Step 5: Gmail SMTP Setup for Email OTP Verification](#step-5-gmail-smtp-setup-for-email-otp-verification)
     - [Step 6: Credit Packages & Art Pricing Configuration](#step-6-credit-packages--art-pricing-configuration)
   - [1.4 Database Schema Migration](#14-database-schema-migration)
   - [1.5 Starting the Backend Server](#15-starting-the-backend-server)
   - [1.6 Verifying the Backend API](#16-verifying-the-backend-api)
   - [1.7 Running with Docker (Zero-Config Alternative)](#17-running-with-docker-zero-config-alternative)
2. [Native React Setup](#2-native-react-setup)
   - [2.1 Prerequisites](#21-prerequisites)
   - [2.2 Dependency Installation](#22-dependency-installation)
   - [2.3 Frontend Environment Configuration (.env.local)](#23-frontend-environment-configuration-envlocal)
   - [2.4 Starting the Development Server](#24-starting-the-development-server)
   - [2.5 Running on Physical Devices & Emulators](#25-running-on-physical-devices--emulators)
   - [2.6 Common Frontend Troubleshooting](#26-common-frontend-troubleshooting)

---

# 1. Backend Setup

The backend is built with **FastAPI**, **PostgreSQL**, **Pillow/OpenCV**, and **ReportLab**. It handles algorithmic string generation, CNC G-Code compilation, PDF manual creation, speech guidance, authentication, and payments.

---

### 1.1 Prerequisites

Ensure you have the following installed on your operating system:
* **Python:** Version `3.12.4` (or `3.11+`)
* **PostgreSQL:** Version `15+` or `16+` (installed locally with **pgAdmin** or provisioned in the cloud)
* **Git:** Latest version

Verify your Python version:
```bash
python --version
# Expected: Python 3.12.4
```

---

### 1.2 Environment & Dependency Installation

1. Open your terminal or PowerShell and navigate to the `backend` directory:
   ```bash
   cd c:\stringartv2\backend
   ```

2. Create a virtual environment with specific **Python version 3.12.4**:
   * **Windows (using Python Launcher `py` - Recommended):**
     ```cmd
     py -3.12 -m venv venv
     ```
     *(Or specify the full version: `py -3.12.4 -m venv venv`)*
   * **Windows (Direct Python 3.12 path):**
     ```powershell
     & "C:\Users\<YourUsername>\AppData\Local\Programs\Python\Python312\python.exe" -m venv venv
     ```
   * **macOS / Linux:**
     ```bash
     python3.12 -m venv venv
     ```
   * **Standard command (if Python 3.12.4 is your default system version):**
     ```bash
     python -m venv venv
     ```

3. Activate the virtual environment:
   * **Windows (PowerShell):**
     ```powershell
     .\venv\Scripts\Activate.ps1
     ```
     *(If script execution is disabled, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` first)*
   * **Windows (Command Prompt):**
     ```cmd
     venv\Scripts\activate.bat
     ```
   * **macOS / Linux:**
     ```bash
     source venv/bin/activate
     ```

4. Verify that the virtual environment is active with **Python 3.12.4**:
   ```bash
   python --version
   ```
   **Expected Output:**
   ```text
   Python 3.12.4
   ```
   Confirm Python is executing from the active `venv`:
   * **Windows PowerShell:**
     ```powershell
     (Get-Command python).Source
     # Expected: C:\stringartv2\backend\venv\Scripts\python.exe
     ```
   * **macOS / Linux:**
     ```bash
     which python
     # Expected: .../backend/venv/bin/python
     ```

5. Upgrade `pip` and install all required production dependencies:
   ```bash
   python -m pip install --upgrade pip
   pip install -r requirements.txt
   ```

   > [!TIP]
   > **Windows Troubleshooting (`No onnxruntime backend found`):**
   > If you see the error *"No onnxruntime backend found. Please install rembg with CPU or GPU support"*:
   > 1. Run:
   >    ```bash
   >    pip install "rembg[cpu]"
   >    ```
   > 2. On Windows, `onnxruntime` depends on the Microsoft C++ runtime (`vcruntime140_1.dll`). If it still fails, install the official **Microsoft Visual C++ 2015–2022 Redistributable (x64)**:
   >    * Download: [https://aka.ms/vs/17/release/vc_redist.x64.exe](https://aka.ms/vs/17/release/vc_redist.x64.exe)
   >    * Run the installer and restart your terminal.

---

### 1.3 Environment Configuration (.env)

Create your `.env` configuration file by copying the provided template:

* **Windows PowerShell:**
  ```powershell
  Copy-Item .env.example .env
  ```
* **Command Prompt:**
  ```cmd
  copy .env.example .env
  ```
* **macOS / Linux:**
  ```bash
  cp .env.example .env
  ```

Open `backend/.env` in your code editor and configure each of the following sections:

---

#### Step 1: Database Setup (PostgreSQL)

You can run PostgreSQL either **locally** using pgAdmin or via a **cloud database instance**.

##### Option A: Local PostgreSQL Setup (via pgAdmin)
1. Open **pgAdmin 4** on your machine.
2. Connect to your local PostgreSQL server (enter your master password).
3. Right-click on **Databases** -> **Create** -> **Database...**
4. Set the Database name to: `stringart`
5. Click **Save**.
6. Format your `DATABASE_URL` in `.env`:
   ```env
   DATABASE_URL=postgresql://<USERNAME>:<PASSWORD>@localhost:5432/stringart
   ```
   * **Example:** If your postgres user is `postgres` and password is `admin123`:
     ```env
     DATABASE_URL=postgresql://postgres:admin123@localhost:5432/stringart
     ```

##### Option B: Cloud PostgreSQL Setup (AWS RDS, Supabase, Neon, Azure)
If you prefer a cloud-hosted database without installing PostgreSQL locally:
1. Create a free PostgreSQL instance on [Supabase](https://supabase.com), [Neon](https://neon.tech), [AWS RDS](https://aws.amazon.com/rds/), or [Render](https://render.com).
2. Create or name your database `stringart`.
3. Locate the **Connection String / URI** in your cloud dashboard.
4. Paste it into your `.env` file:
   ```env
   # Cloud Connection String Example (Supabase / Neon / AWS RDS)
   DATABASE_URL=postgresql://postgres.yourprojectid:YourPassword@aws-0-ap-south-1.pooler.supabase.com:5432/stringart?sslmode=require
   ```

---

#### Step 2: JWT Secret Key Configuration

The backend issues secure JSON Web Tokens (JWT) for authentication.

Generate a strong, cryptographically secure 256-bit secret key:
* Run this command in your terminal:
  ```bash
  python -c "import secrets; print(secrets.token_urlsafe(32))"
  ```
* Copy the generated string and paste it into `.env`:
  ```env
  JWT_SECRET_KEY=wG8_7kPq9X2mNvZbYt1LuCeRoFiDaSxJkLmN3pQsRtU
  ```

---

#### Step 3: Storage Engine Setup (Local Disk vs AWS S3)

The backend features a **Unified Storage Gateway** supporting both local disk development and cloud S3 deployment.

##### Mode 1: Local Disk Storage (Recommended for Local Development)
Requires zero cloud setup or AWS credentials. Files (original images, canvas renders, CNC G-Code, and PDF manuals) are stored directly inside `backend/storage/`.

```env
S3_MODE=local
S3_ENDPOINT=storage
```

##### Mode 2: Cloud Object Storage (AWS S3, Cloudflare R2, or Supabase)
For production or cloud deployments where files are stored in an S3 bucket with 7-day presigned SigV4 URLs:

```env
S3_MODE=s3
S3_ENDPOINT=https://your-s3-endpoint.com
S3_BUCKET=your-bucket-name
S3_KEY=AKIAIOSFODNN7EXAMPLE
S3_SECRET=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY
S3_REGION=us-east-1
```

---

#### Step 4: Razorpay Payment Gateway Setup

StringArt V2 integrates with Razorpay for user credit purchases.

##### Test Mode vs Live Mode:
* **Test Mode (Local Development):**
  * **No KYC Required** and **No Bank Account Needed**.
  * No real money is charged.
  * You can test payments using Razorpay's simulated UPI and test cards.
* **Live Mode (Production):**
  * Requires completing business/individual KYC verification on Razorpay.
  * Requires linking a verified bank account to accept real payments.

##### Generating Razorpay API Keys:
1. Sign up or log into [dashboard.razorpay.com](https://dashboard.razorpay.com/).
2. In the top navigation bar, toggle the switch to **Test Mode**.
3. Go to **Account & Settings** -> **API Keys** (under *Website and app settings*).
4. Click **Generate Test Key**.
5. Copy your **Key Id** and **Key Secret**.
6. Paste them into `.env`:
   ```env
   RAZORPAY_KEY_ID=rzp_test_51AbCdEfGhIjKl
   RAZORPAY_KEY_SECRET=abCdeFGhiJKLMnoPQRstUVwx
   ```

---

#### Step 5: Gmail SMTP Setup for Email OTP Verification

During user signup and password reset, the backend sends a 6-digit one-time password (OTP) via SMTP email. Google requires an **App Password** for programmatic sending.

##### How to Generate a Google App Password:
1. Log into your Google Account at [myaccount.google.com](https://myaccount.google.com/).
2. In the left menu, select **Security**.
3. Under *"How you sign in to Google"*, ensure **2-Step Verification** is turned **ON** (Google requires 2FA to generate App Passwords).
4. In the top search bar of your Google Account, type **`App passwords`** and click on it (or navigate to [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)).
5. In the **App name** input field, type `StringArt Backend`.
6. Click **Create**.
7. Google will display a 16-character code in a yellow box (e.g., `abox pacp xhnl rrwj`).
8. Copy this 16-character code.
9. Paste it into your `.env`:
   ```env
   SMTP_EMAIL=your_email@gmail.com
   SMTP_PASSWORD=abox pacp xhnl rrwj
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   ```
   *(Note: You can keep or omit the spaces in `SMTP_PASSWORD`; Python handles both seamlessly)*.

---

#### Step 6: Credit Packages & Art Pricing Configuration

Configure the monetization rules, free credit quotas, and package tiers in `.env`:

```env
# Free credits allocated to a newly registered user
DEFAULT_FREE_CREDITS=10

# Credits deducted per art generation
RUPEES_PER_ART=2

# Credit bundles purchasable via Razorpay
SILVER_CREDITS=10
GOLD_CREDITS=20
PLATINUM_CREDITS=30
```

---

### Complete `.env` Reference File

Your completed `backend/.env` file should look like this:

```env
# ==========================================
# Database Connection config
# ==========================================
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/stringart

# ==========================================
# Authentication
# ==========================================
JWT_SECRET_KEY=wG8_7kPq9X2mNvZbYt1LuCeRoFiDaSxJkLmN3pQsRtU

# ==========================================
# Unified Storage Engine (local or s3)
# ==========================================
S3_MODE=local
S3_ENDPOINT=storage

# For AWS S3:
# S3_MODE=s3
# S3_ENDPOINT=https://your-s3-endpoint.com
# S3_BUCKET=your-bucket-name
# S3_KEY=your-aws-access-key
# S3_SECRET=your-aws-secret-key
# S3_REGION=us-east-1

# ==========================================
# Credit Packages & Pricing
# ==========================================
DEFAULT_FREE_CREDITS=10
RUPEES_PER_ART=2
SILVER_CREDITS=10
GOLD_CREDITS=20
PLATINUM_CREDITS=30

# ==========================================
# Razorpay Payment Gateway
# ==========================================
RAZORPAY_KEY_ID=rzp_test_51AbCdEfGhIjKl
RAZORPAY_KEY_SECRET=abCdeFGhiJKLMnoPQRstUVwx

# ==========================================
# SMTP Gmail Configuration for OTP
# ==========================================
SMTP_EMAIL=your_email@gmail.com
SMTP_PASSWORD=abox pacp xhnl rrwj
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
```

---

### 1.4 Database Schema Migration

Once your `stringart` database is created and `.env` is configured, apply the database schema:

#### Option A: Using pgAdmin Query Tool
1. In pgAdmin, right-click on the `stringart` database.
2. Select **Query Tool**.
3. Open or copy the contents of `backend/database.sql`.
4. Click **Execute / Run (F5)**.
5. All 5 core tables will be created:
   * `users` — Registered accounts, hashed passwords, timestamps
   * `arts` — Artwork records, line counts, thread gauges, asset URLs
   * `voice` — Spoken speech steps JSON, bookmark index, interval pace
   * `credits` — User wallet balances
   * `payments` — Razorpay orders, transaction references, payment verification statuses

#### Option B: Using PostgreSQL CLI (`psql`)
Run the schema script from your command line:
```bash
psql -U postgres -d stringart -f database.sql
```

---

### 1.5 Starting the Backend Server

With your virtual environment activated and `.env` configured, start the FastAPI ASGI development server:

```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

#### What this command does:
* `main:app` — Points to the `app` instance in `backend/main.py`.
* `--reload` — Automatically restarts the server whenever backend files are modified.
* `--host 0.0.0.0` — Listens on all network interfaces so physical mobile devices on your local Wi-Fi can connect to the backend.
* `--port 8000` — Runs the server on port 8000.

Expected console startup output:
```text
INFO:     Will watch for changes in: ['C:\\stringartv2\\backend']
INFO:     Uvicorn running on http://0.0.0.0:8000 (Press CTRL+C to quit)
INFO:     Started reloader process [14820] using WatchFiles
INFO:     Started server process [9240]
INFO:     Waiting for application startup.
INFO:     Application startup complete.
```

---

### 1.6 Verifying the Backend API

Verify your server is running by opening the following URLs in your web browser:

1. **System Health Check:**
   * URL: [http://localhost:8000/api/system/health](http://localhost:8000/api/system/health)
   * Expected Response:
     ```json
     {
       "status": "healthy",
       "database": "connected",
       "storage_backend": "local",
       "version": "2.0.0"
     }
     ```

2. **Interactive Swagger API Documentation:**
   * URL: [http://localhost:8000/docs](http://localhost:8000/docs)
   * Provides a real-time interactive testing console for all Auth, Generation, Speech, Payments, and Profile endpoints.

3. **Alternative ReDoc Documentation:**
   * URL: [http://localhost:8000/redoc](http://localhost:8000/redoc)

---

### 1.7 Running with Docker (Zero-Config Alternative)

If you have **Docker Desktop** installed, Docker eliminates all Windows dependency issues (Visual C++ runtime, DLL missing errors, manual PostgreSQL installation, and pgAdmin configuration) by packaging the database and backend in a self-contained Linux container environment.

#### Steps to Run with Docker:

1. Ensure **Docker Desktop** is running on your machine.
2. In your terminal, navigate to the `backend` directory (or the project root):
   ```bash
   cd c:\stringartv2\backend
   ```
3. Run:
   ```bash
   docker compose up --build
   ```

#### What Docker Automatically Handles:
* **Spins up PostgreSQL 16 (`stringart_db`)** and mounts `database.sql` to auto-initialize all tables (`users`, `arts`, `voice`, `credits`, `payments`) on first startup.
* **Builds the FastAPI backend (`stringart_backend`)** inside a Linux container with all native C++ libraries (`libgomp1`, `libgl1`, `libglib2.0-0`) pre-installed.
* **Enables live code reloading** via mounted volume (`./backend:/app`).
* **Exposes port `8000`** for API access and port `5432` for direct database inspection.

To stop the containers:
```bash
docker compose down
```

---

# 2. Native React Setup

The frontend is a cross-platform mobile application built with **React Native (Expo SDK 52 / React 19)** and **TypeScript**. It connects directly to the FastAPI backend service over your local Wi-Fi network.

---

### 2.1 Prerequisites

Ensure you have the following installed on your machine:
* **Node.js:** Version `18.x`, `20.x`, or `22.x` (LTS recommended)
* **npm:** Version `9.x+` (comes bundled with Node.js)
* **Expo Go App on Mobile:**
  * **Android:** Download [Expo Go from Google Play Store](https://play.google.com/store/apps/details?id=host.exp.exponent)
  * **iOS:** Download [Expo Go from Apple App Store](https://apps.apple.com/app/expo-go/id982107779)
* *(Optional)* **Android Studio** (if you want to test on Android Emulator) or **Xcode** (macOS only, for iOS Simulator).

Verify your Node.js and npm versions:
```bash
node --version
# Expected: v20.x or v22.x

npm --version
# Expected: 10.x+
```

---

### 2.2 Dependency Installation

1. Open your terminal or PowerShell and navigate to the `stringart` mobile app directory:
   ```bash
   cd c:\stringartv2\stringart
   ```

2. Install all required npm packages:
   ```bash
   npm install
   ```
   *(Or using Expo CLI: `npx expo install`)*

   > [!NOTE]
   > If you encounter any peer dependency warnings on older npm versions, run:
   > ```bash
   > npm install --legacy-peer-deps
   > ```

---

### 2.3 Frontend Environment Configuration (.env.local)

The mobile app needs to know the IP address of your running FastAPI backend server so it can upload images, stream speech instructions, and fetch credit balances.

#### Finding Your Computer's LAN IP Address:
1. Open PowerShell or Command Prompt and run:
   * **Windows:**
     ```powershell
     ipconfig
     ```
     Look for the **IPv4 Address** under your active Wi-Fi or Ethernet adapter (e.g., `10.188.79.79` or `192.168.1.5`).
   * **macOS / Linux:**
     ```bash
     ifconfig | grep "inet "
     # or: ip a
     ```

2. Create or open the `.env.local` file inside `stringart/`:
   ```bash
   # Windows PowerShell:
   notepad .env.local
   ```

3. Set your backend URL using your computer's LAN IP on port `8000`:
   ```env
   EXPO_PUBLIC_BACKEND_URL=http://<YOUR_COMPUTER_IP>:8000
   ```
   * **Example:**
     ```env
     EXPO_PUBLIC_BACKEND_URL=http://10.188.79.79:8000
     ```

> [!IMPORTANT]
> **Why `localhost` will NOT work on a physical phone:**
> When your mobile phone connects to `localhost:8000`, it tries to connect to the phone itself, NOT your computer. You must use your computer's local Wi-Fi IP address (e.g. `10.x.x.x` or `192.168.x.x`) so your phone can reach the FastAPI backend over Wi-Fi.
>
> **Exception for Emulators:**
> * If using the **Android Studio Emulator**, you can also use `http://10.0.2.2:8000`.
> * If running on the **Web Browser**, `http://localhost:8000` works fine.

---

### 2.4 Starting the Development Server

Start the Expo Metro Bundler:

```bash
npx expo start -c
```
*(The `-c` flag clears the bundler cache to guarantee fresh environment variables)*.

Or run via npm:
```bash
npm start
```

Once started, Expo will display an interactive QR code in your terminal:
```text
  Starting Metro Bundler
  Metro waiting on exp://10.188.79.79:8081
  Scan the QR code above with Expo Go (Android) or the Camera app (iOS)

  › Press a │ open Android
  › Press i │ open iOS simulator
  › Press w │ open web
  › Press r │ reload app
  › Press m │ toggle menu
```

---

### 2.5 Running on Physical Devices & Emulators

#### Option A: On a Real Physical Mobile Phone (Redmi, Samsung, iPhone, Vivo, etc.)
1. Ensure your **mobile phone and your computer are connected to the exact same Wi-Fi network**.
2. **On Android:**
   * Open the **Expo Go** app on your phone.
   * Tap **Scan QR code**.
   * Scan the QR code displayed in your computer terminal.
3. **On iPhone:**
   * Open the built-in **Camera app**.
   * Point the camera at the terminal QR code.
   * Tap the banner that appears: *"Open in Expo Go"*.
4. Expo will compile the JavaScript bundle and the StringArt mobile application will launch on your screen!

#### Option B: On Android Emulator (Android Studio)
1. Launch your Android Virtual Device (AVD) from Android Studio.
2. In the terminal where Expo is running, press **`a`**.
3. Expo will automatically install Expo Go and launch the app in the emulator.

#### Option C: On Web Browser
1. In the terminal where Expo is running, press **`w`** (or run `npm run web`).
2. The web version will open in your browser at `http://localhost:8081`.

---

### 2.6 Common Frontend Troubleshooting

#### 1. "Network request failed" when logging in or generating art
* **Cause:** Your mobile phone cannot reach the backend server over Wi-Fi.
* **Fixes:**
  1. Confirm your phone and PC are connected to the **same Wi-Fi network**.
  2. Verify that your backend is running with `--host 0.0.0.0` (e.g. `uvicorn main:app --host 0.0.0.0 --port 8000`).
  3. Check Windows Defender Firewall: Ensure Python / port 8000 is allowed through private networks.
  4. Test connectivity from your phone browser: Open Chrome/Safari on your phone and navigate to `http://<YOUR_COMPUTER_IP>:8000/api/system/health`. If you see `{"status":"healthy"}`, your network connection is working.

#### 2. Environment variable changes not reflecting
* **Cause:** Expo caches previous values of `EXPO_PUBLIC_*`.
* **Fix:** Stop Metro (`Ctrl + C`) and restart with cache cleared:
  ```bash
  npx expo start -c
  ```

#### 3. Module resolution or peer dependency errors
* **Fix:** Wipe `node_modules` and re-install:
  ```powershell
  Remove-Item -Recurse -Force node_modules
  npm install
  ```


