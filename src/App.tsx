import { useState } from 'react';
import type { Analysis } from '../shared/schema';
import { analyze } from './api/analyze';
import DropZone from './components/DropZone';
import Result from './components/Result';
import { addToHistory, clearHistory, loadHistory } from './lib/history';
import { validateFile } from './lib/validateFile';

type State =
  | { status: 'empty' }
  | { status: 'loading'; step: string }
  | { status: 'error'; message: string; file?: File }
  | { status: 'done'; analysis: Analysis; skippedPages: number[] };

export default function App() {
  const [state, setState] = useState<State>({ status: 'empty' });
  const [history, setHistory] = useState(loadHistory);
  const busy = state.status === 'loading';

  async function run(file: File) {
    const invalid = validateFile(file);
    if (invalid) return setState({ status: 'error', message: invalid });
    try {
      setState({ status: 'loading', step: 'Czytam tekst z PDF...' });
      // pdf.js jest duży, więc ładuje się dopiero przy pierwszym pliku.
      const { readPdf } = await import('./lib/pdf');
      const { text, pages, images, skippedPages } = await readPdf(file);
      setState({ status: 'loading', step: 'AI analizuje dokument...' });
      const analysis = await analyze({ fileName: file.name, pages, text, images });
      setHistory((entries) => addToHistory(entries, analysis));
      setState({ status: 'done', analysis, skippedPages });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Coś poszło nie tak.';
      setState({ status: 'error', message, file });
    }
  }

  return (
    <main>
      <h1>PDF Insight</h1>
      <p className="muted">Streszczenie i dane z dokumentu PDF.</p>
      <p className="notice">
        Tekst (a dla skanów także obraz strony) z Twojego pliku jest wysyłany do zewnętrznego API
        AI. Nie wgrywaj dokumentów, których nie możesz tam przekazać.
      </p>
      <DropZone disabled={busy} onFile={(file) => void run(file)} />

      <div aria-live="polite">
        {state.status === 'empty' && <p className="muted">Nie wybrano jeszcze dokumentu.</p>}
        {state.status === 'loading' && (
          <p className="loading">
            <span className="spinner" aria-hidden="true" /> {state.step}
          </p>
        )}
        {state.status === 'error' && (
          <div className="error" role="alert">
            <p>{state.message}</p>
            {state.file && (
              <button type="button" onClick={() => state.file && void run(state.file)}>
                Spróbuj ponownie
              </button>
            )}
          </div>
        )}
      </div>
      {state.status === 'done' && state.skippedPages.length > 0 && (
        <p className="error" role="alert">
          Uwaga: nie odczytano skanów ze stron {state.skippedPages.join(', ')}.
        </p>
      )}
      {state.status === 'done' && <Result analysis={state.analysis} />}

      {history.length > 0 && (
        <section className="history">
          <h2>Historia (tylko w tej przeglądarce)</h2>
          <ul>
            {history.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  className="link"
                  disabled={busy}
                  onClick={() =>
                    setState({ status: 'done', analysis: entry.analysis, skippedPages: [] })
                  }
                >
                  {entry.analysis.document.fileName}
                </button>
                <span className="muted">{new Date(entry.savedAt).toLocaleString('pl-PL')}</span>
              </li>
            ))}
          </ul>
          <button type="button" className="link" onClick={() => setHistory(clearHistory())}>
            Wyczyść historię
          </button>
        </section>
      )}
    </main>
  );
}
