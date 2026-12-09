import './App.css'

function App() {
  return (
    <main className="shell">
      <h1>Album Timeline</h1>
      <p>Place each album in release order. Game coming soon.</p>
      {import.meta.env.DEV && (
        <p className="dev-links">
          <a href="/spikes/audio/">Audio spike test page</a>
        </p>
      )}
    </main>
  )
}

export default App
