import express from "express";
import axios from "axios";

const app = express();

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// API route to proxy 2D Live Data to avoid CORS issues
app.get("/api/2d/live", async (req, res) => {
  const fetchWithRetry = async (url: string, retries = 2): Promise<any> => {
    try {
      console.log(`Fetching 2D data from: ${url} (Retries left: ${retries})`);
      const response = await axios.get(url, {
        timeout: 10000, // 10 second timeout
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
        }
      });
      return response.data;
    } catch (error: any) {
      if (retries > 0) {
        console.log(`Fetch failed for ${url}, retrying...`);
        await new Promise(resolve => setTimeout(resolve, 2000));
        return fetchWithRetry(url, retries - 1);
      }
      throw error;
    }
  };

  try {
    // Primary source
    const data = await fetchWithRetry("https://api.thaistock2d.com/live");
    res.json(data);
  } catch (error: any) {
    console.error("Error fetching 2D data from external API:", error.message);
    
    // Fallback or detailed error
    res.status(502).json({ 
      error: "Failed to fetch live data from external source", 
      details: error.message 
    });
  }
});

export default app;
