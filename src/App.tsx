import './App.css'
import { albums } from './data/albums.ts'
import { Game } from './ui/Game.tsx'

function App() {
  return (
    <main className="shell">
      <Game albums={albums} />
    </main>
  )
}

export default App
