# UM EcoBox (RePACK)

**Live Demo:** [https://um-ecobox.vercel.app/](https://um-ecobox.vercel.app/)

**Access the report, demo video, and submission ZIP file here:** [https://drive.google.com/drive/folders/1cVeMHVUC_vaKWivvPlJFe8N786YKlizF?usp=drive_link](https://drive.google.com/drive/folders/1cVeMHVUC_vaKWivvPlJFe8N786YKlizF?usp=drive_link)

A campus reusable food-container borrowing and return system for **Universiti Malaya** (Java JDK 17+ backend + React frontend).

---

## How to Open & Run

### 1. Online Demo (Fastest — No Setup)
Open **[https://um-ecobox.vercel.app/](https://um-ecobox.vercel.app/)** in any browser.
*(Runs in Vercel Demo Mode using browser storage.)*

### 2. Windows (Full Java + React App)
1. Install **Java JDK 17+** and **Node.js (18+)**.
2. Double-click **`start-ecobox.bat`**.
3. Open **[http://localhost:8765](http://localhost:8765)** in your browser.

### 3. macOS / Linux (Full Java + React App)
1. Install **Java JDK 17+** and **Node.js (18+)**.
2. Build the frontend once:
   ```bash
   cd ai-studio-app && npm ci && npm run build:java && cd ..
   ```
3. Start the app:
   ```bash
   chmod +x java/run.sh
   ./java/run.sh --web --open
   ```
   *(Run `./java/run.sh` without flags for both the Scanner CLI menu and web GUI.)*

### 4. Java IDE (NetBeans / IntelliJ / VS Code)
1. Build the frontend (`cd ai-studio-app && npm ci && npm run build:java`).
2. Set working directory to `java/` and run `ecobox.MainApp` (JDK 17+).
3. *(Optional)* Add VM option `-Djava.net.preferIPv6Addresses=true` for Gemini/Gmail connectivity.

---

## Demo Accounts (Java Mode)

On first run, the backend automatically creates clean `.txt` data files and **110 containers across 11 KK hubs**.

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin / Committee** | `admin@um.edu.my` | `ecobox123` |
| **Student** | `u2301234@siswa.um.edu.my` | `ecobox123` |

*(New students can also register with any `@siswa.um.edu.my` email.)*

---

## Optional: Enable Live Gemini AI & Gmail Reminders

Without credentials, the app runs in **mock/offline mode**. To enable live services:
- **Gemini AI:** Copy `java/config.example.txt` → `java/config.txt`, add your API key, and set `EXTERNAL_SERVICES_MODE=live`.
- **Gmail SMTP:** Copy `.env.example` → `.env` in the root folder, add `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `EMAIL_FROM`, and set `EXTERNAL_SERVICES_MODE=live`.
- Never commit `.env` or `java/config.txt` (already excluded by `.gitignore`).

---

## Folder Structure

- `java/` — Java backend (`src/ecobox/`, 61 classes, `knowledge.txt`, `run.bat`, `run.sh`)
- `ai-studio-app/` — React + TypeScript + Vite frontend
- `tests/` — Automated verification scripts (see `tests/README.txt`)
- `docs/` & `updated-txt/` — Documentation and design notes
