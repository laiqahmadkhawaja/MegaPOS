# MegaPOS — Cloud Multi-Tenant POS & Khata SaaS

MegaPOS is a modern multi-tenant SaaS Point of Sale, Inventory, and Khata/Udhaar platform designed for **Web**, **Android**, and **iOS** sharing one unified REST API (`/api/v1/*`) and offline-first sync contract (`/api/v1/sync/pull` & `/api/v1/sync/push`).

## Project Structure
- `backend/` — Laravel 12 REST API + Sanctum Auth + MySQL (`megapos`)
- `web/` — React 19 + TypeScript + Vite + Tailwind CSS Web Portal

## Quick Local Run
1. **Backend API (`http://127.0.0.1:8000`)**
   ```powershell
   cd backend
   php artisan migrate --seed
   php artisan serve --port=8000
   ```
2. **Web Portal (`http://localhost:5173`)**
   ```powershell
   cd web
   npm run dev
   ```

## Demo Accounts
- **Shop Owner:** `demo@megapos.pk` / `Demo@12345`
- **Cashier (Cost-Price Restricted):** `cashier@megapos.pk` / `Cashier@12345`
- **SaaS Super Admin:** `admin@megapos.pk` / `Admin@12345`
