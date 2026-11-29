# MPerfume Deployment Guide (Vercel Frontend + Render Backend)

This repository is structured for split production hosting:
- **Frontend (`frontend/`)** → Deployed on **Vercel**
- **Backend (`backend/`)** → Deployed on **Render** (`render.yaml` Blueprint included)
- **Database** → **MongoDB Atlas**

---

## 1. MongoDB Atlas Setup (Before Deploying Backend)

1. Go to **MongoDB Atlas → Network Access → IP Access List**.
2. Add **`0.0.0.0/0`** (*Allow Access from Anywhere*) so Render's dynamic outbound IPs can connect.
3. Verify your database connection string points to your cluster database (e.g., `/Mperfume`).

---

## 2. Backend Deployment on Render

Create a **New Web Service** connected to `https://github.com/Hamza-Mansuri/MPerfume.git` (or use **Blueprint** with `render.yaml`):

- **Root Directory**: `backend`
- **Environment / Runtime**: `Node` (Node `>= 20`)
- **Build Command**: `npm install`
- **Start Command**: `npm start`
- **Health Check Path**: `/api/health`

### Required Render Environment Variables
- `NODE_ENV` = `production`
- `MONGODB_URI` = *Your MongoDB Atlas connection URI*
- `JWT_ACCESS_SECRET` = *Strong random secret (32+ chars)*
- `JWT_REFRESH_SECRET` = *Strong random secret (32+ chars)*
- `CLIENT_URL` = *Your Vercel frontend URL(s), comma-separated if multiple, e.g.* `https://mperfume.vercel.app`
- `RATE_LIMIT_WINDOW_MS` = `900000`
- `RATE_LIMIT_MAX` = `10000`

*(Render injects `PORT` automatically; `server.js` reads `process.env.PORT`.)*

After deployment finishes, open `https://<your-render-service>.onrender.com/api/health` and verify `ok: true` and `dbConnected: true`.

---

## 3. Frontend Deployment on Vercel

Your existing Vercel project should stay connected to `https://github.com/Hamza-Mansuri/MPerfume.git` with:

- **Root Directory**: `frontend`
- **Framework Preset**: `Vite`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`

### Required Vercel Environment Variable
Go to **Vercel Project → Settings → Environment Variables** and add:

- **Name**: `VITE_API_URL`
- **Value**: `https://<your-render-service>.onrender.com/api`
- **Environments**: Production, Preview, Development

> **Important**: Vite embeds `VITE_*` variables at build time, so **trigger a Redeploy** on Vercel after adding or changing `VITE_API_URL`.

*(Client-side routing fallback for `/ar/*` and `/perfumes/*` is already configured in `frontend/vercel.json`.)*
