const express = require('express');
const fetch = require('node-fetch');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// Simple in-memory cache to avoid hammering the geocoding provider during
// development. Cache keys are the query string and values expire after TTL.
const geocodeCache = new Map()
const CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes

function getCached(q) {
  const item = geocodeCache.get(q)
  if (!item) return null
  if (Date.now() > item.expires) {
    geocodeCache.delete(q)
    return null
  }
  return item.value
}

function setCached(q, value) {
  geocodeCache.set(q, { value, expires: Date.now() + CACHE_TTL_MS })
}

// Simple geocoding endpoint using OpenStreetMap Nominatim
app.get('/api/geocode', async (req, res) => {
  try {
    const q = req.query.q;
    if (!q) return res.status(400).json({ error: 'query param q is required' });

    // return cached value when available
    const cached = getCached(q)
    if (cached) {
      return res.json({ query: q, results: cached })
    }


    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=5&addressdetails=1`;

    // Use a contact string (email or URL) as required by Nominatim policy.
    const contact = process.env.GEOCODER_CONTACT || 'your-email@example.com'
    const response = await fetch(url, {
      headers: {
        'User-Agent': `BeachMapApp/1.0 (${contact})`
      }
    });

    if (!response.ok) {
      // Read provider body for debugging (trim to 1kb)
      const body = await response.text().catch(() => '')
      console.error('Geocoding provider returned non-ok:', response.status, body.slice(0, 1000))
      return res.status(502).json({ error: 'geocoding provider error', providerStatus: response.status, providerBodySnippet: body.slice(0, 200) });
    }

    const results = await response.json();

    // Map to a smaller payload
    const mapped = results.map(r => ({
      lat: parseFloat(r.lat),
      lon: parseFloat(r.lon),
      display_name: r.display_name,
      type: r.type,
      class: r.class,
      importance: r.importance,
      address: r.address
    }));

    res.json({ query: q, results: mapped });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'internal server error' });
  }
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));