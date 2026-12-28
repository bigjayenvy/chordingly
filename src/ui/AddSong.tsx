// Temporary: step 7 builds this screen.
export function AddSong({ onBack }: { onBack: () => void }) {
  return (
    <main className="page ready">
      <button className="link label back" onClick={onBack}>
        Back
      </button>
      <h1 className="title">Add a song</h1>
      <p className="body">Pasting your own songs is coming next. For now, try one of the songs on the home screen.</p>
    </main>
  )
}
