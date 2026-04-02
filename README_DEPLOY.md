# Render Deployment Guide for VIBE2D AI

This guide will help you deploy your VIBE2D AI app to Render for free.

## Prerequisites
1. A [GitHub](https://github.com) account.
2. A [Render](https://render.com) account.

## Step 1: Push to GitHub
If you haven't already, push your code to a GitHub repository.

## Step 2: Create a Web Service on Render
1. Log in to [Render Dashboard](https://dashboard.render.com).
2. Click **New +** and select **Web Service**.
3. Connect your GitHub account and select the repository for this app.

## Step 3: Configure the Web Service
- **Name:** `vibe2d-ai` (or any name you like)
- **Region:** Choose the one closest to you.
- **Branch:** `main` (or your primary branch)
- **Runtime:** `Node`
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npx tsx server.ts`
- **Instance Type:** `Free`

## Step 4: Add Environment Variables
Click on **Advanced** and add the following environment variables:
1. `NODE_ENV`: `production`
2. `GEMINI_API_KEY`: (Your Gemini API Key)
3. `PORT`: `3000` (Optional, Render sets this automatically)

## Step 5: Firebase Configuration
Since this app uses Firebase, you need to make sure the `firebase-applet-config.json` file is present in your repository. If you don't want to commit it to GitHub for security reasons, you can:
1. Add it to `.gitignore`.
2. On Render, go to the **Environment** tab.
3. Click **Add Secret File**.
4. Filename: `firebase-applet-config.json`
5. Content: Copy and paste the content of your local `firebase-applet-config.json`.

## Step 6: Deploy
Click **Create Web Service**. Render will now build and deploy your app. Once finished, you'll get a URL like `https://vibe2d-ai.onrender.com`.

---
**Note:** The Free tier on Render will "spin down" after 15 minutes of inactivity. The first request after a spin-down may take 30 seconds or more to respond.
