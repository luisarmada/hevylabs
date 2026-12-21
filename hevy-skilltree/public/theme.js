// Resolve before first paint. A future Hevy preference can replace the fallback.
  const themeKey='skilltree:theme'
  function initialTheme(hevyPreference='light'){
    try {
      const saved=localStorage.getItem(themeKey)
      if(saved==='dark' || saved==='light') return saved
    } catch {}
    return hevyPreference
  }
  document.documentElement.dataset.theme=initialTheme()
