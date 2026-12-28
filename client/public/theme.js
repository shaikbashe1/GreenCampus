// Runs before the first paint so dark mode never flashes white.
try {
  var saved = localStorage.getItem('gc-theme')
  var dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
} catch (error) {
  document.documentElement.dataset.theme = 'light'
}
