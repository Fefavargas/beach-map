import React, { useEffect, useRef, useState } from 'react'
import L from 'leaflet'

export default function App() {
  const mapRef = useRef(null)
  const markerGroupRef = useRef(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    // initialize map
    mapRef.current = L.map('map', { center: [0, 0], zoom: 2 })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(mapRef.current)

  // featureGroup provides getBounds(), which we use to fit the map to markers
  markerGroupRef.current = L.featureGroup().addTo(mapRef.current)

    return () => mapRef.current.remove()
  }, [])

  const doSearch = async (q) => {
    setLoading(true)
    setError(null)
    setResults([])
    markerGroupRef.current.clearLayers()

    try {
      // Try relative URL first (works in production when backend is same origin).
      // In development the frontend dev server may not proxy /api to the backend,
      // so fall back to the backend host on localhost:4000.
      const tryRelative = () => fetch(`/api/geocode?q=${encodeURIComponent(q)}`)

      let res = null
      let triedFallback = false
      try {
        res = await tryRelative()
      } catch (relErr) {
        // network error when contacting dev server (no proxy); try backend directly
        console.warn('Relative fetch failed, falling back to http://localhost:4000', relErr)
        res = await fetch(`http://localhost:4000/api/geocode?q=${encodeURIComponent(q)}`)
        triedFallback = true
      }

      // Some dev servers (like Vite) will respond to unknown /api paths with the
      // frontend's index.html (status 200 + HTML). Trying to parse that HTML as
      // JSON causes "Unexpected token '<'". Detect non-JSON responses and
      // attempt the backend fallback when appropriate.
      const contentType = (res && res.headers && res.headers.get('content-type')) || ''
      if (!res.ok || !contentType.includes('application/json')) {
        const bodySnippet = await res.text().catch(() => '')
        if (!res.ok) {
          console.error('Geocode request failed', res.status, bodySnippet)
        } else {
          console.warn('Received non-JSON response for /api/geocode (likely HTML). Snippet:', bodySnippet.slice(0, 200))
        }

        if (!triedFallback && !res.url.includes('localhost:4000')) {
          // try backend directly as a fallback
          console.warn('Attempting backend fallback to http://localhost:4000')
          res = await fetch(`http://localhost:4000/api/geocode?q=${encodeURIComponent(q)}`)
          const ct2 = (res && res.headers && res.headers.get('content-type')) || ''
          if (!res.ok || !ct2.includes('application/json')) {
            const txt2 = await res.text().catch(() => '')
            console.error('Fallback geocode failed', res.status, txt2)
            throw new Error('network error')
          }
        } else {
          throw new Error('network error')
        }
      }

      const data = await res.json()
      if (!data.results || data.results.length === 0) {
        setResults([])
        setError('No results found')
      } else {
        setResults(data.results)
        // add markers
        data.results.forEach(r => {
          const m = L.marker([r.lat, r.lon]).addTo(markerGroupRef.current)
          m.bindPopup(`<strong>${escapeHtml(r.display_name)}</strong><br/>lat: ${r.lat}, lon: ${r.lon}`)
        })
        // fit map to markers
        const group = markerGroupRef.current
        const bounds = group.getBounds()
        if (bounds.isValid()) mapRef.current.fitBounds(bounds.pad(0.2))
      }
    } catch (err) {
      console.error('Search error:', err)
      setError('Error searching location (see console for details)')
    } finally {
      setLoading(false)
    }
  }

  const onSubmit = (e) => {
    e.preventDefault()
    if (!query.trim()) return
    doSearch(query.trim())
  }

  const onSelectResult = (r) => {
    markerGroupRef.current.clearLayers()
    const m = L.marker([r.lat, r.lon]).addTo(markerGroupRef.current)
    m.bindPopup(`<strong>${escapeHtml(r.display_name)}</strong>`).openPopup()
    mapRef.current.setView([r.lat, r.lon], 13)
  }

  return (
    <div className="app">
      <div className="header">
        <h1>Beach Map</h1>
      </div>

      <form className="controls" onSubmit={onSubmit}>
        <input
          type="text"
          placeholder="Type a beach name (e.g. Copacabana, Praia da Joaquina, Waimea Beach)"
          value={query}
          onChange={e => setQuery(e.target.value)}
        />
        <button type="submit" disabled={loading}>Search</button>
      </form>

      <div style={{display:'flex', gap:'1rem', height:'100%'}}>
        <div style={{width:320, display:'flex', flexDirection:'column'}}>
          <div className="results">
            {loading && <div>Searching...</div>}
            {error && <div style={{color:'crimson'}}>{error}</div>}
            {results.map((r, i) => (
              <div key={i} style={{padding:'0.4rem', borderBottom:'1px solid #eee', cursor:'pointer'}} onClick={() => onSelectResult(r)}>
                <div style={{fontWeight:600}}>{r.display_name.split(',')[0]}</div>
                <div style={{fontSize:12, color:'#555'}}>{r.display_name}</div>
              </div>
            ))}
          </div>
          <div style={{padding:'0.5rem', fontSize:12, color:'#666'}}>Results come from OpenStreetMap Nominatim.</div>
        </div>

        <div id="map" className="map" style={{flex:1, minHeight: '60vh'}}></div>
      </div>
    </div>
  )
}

function escapeHtml(str) {
  if (!str) return ''
  return String(str).replace(/[&<>"']/g, function (s) {
    return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'})[s]
  })
}