import type { Analysis } from '../../shared/schema';
import JsonView from './JsonView';

/** Nazwa języka po polsku ("pl" → "polski"); nieznany kod zostaje bez zmian. */
function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(['pl'], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
}

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <section>
      <h3>{title}</h3>
      {items.length === 0 ? (
        <p className="muted">Brak w dokumencie.</p>
      ) : (
        <ul>
          {items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

// Kwoty i daty jako wiersze: wartość po lewej, opis po prawej.
function Rows({ title, rows }: { title: string; rows: { value: string; context: string }[] }) {
  return (
    <section>
      <h3>{title}</h3>
      {rows.length === 0 ? (
        <p className="muted">Brak w dokumencie.</p>
      ) : (
        <ul className="rows">
          {rows.map((row, index) => (
            <li key={index}>
              <span className="value">{row.value}</span>
              <span>{row.context}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const withPage = (context: string, page?: number | null) =>
  page ? `${context} (str. ${page})` : context;

function download(analysis: Analysis) {
  const blob = new Blob([JSON.stringify(analysis, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${analysis.document.fileName.replace(/\.pdf$/i, '')}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  // Część przeglądarek zaczyna pobieranie asynchronicznie, więc adres zwalniamy później.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export default function Result({ analysis }: { analysis: Analysis }) {
  const { document: doc, entities } = analysis;
  const money = (value: number, currency: string) =>
    new Intl.NumberFormat('pl-PL', { style: 'currency', currency }).format(value);

  return (
    <article className="card">
      <header>
        <h2 tabIndex={-1} id="result-title">
          {doc.title ?? doc.fileName}
        </h2>
        <p className="muted">
          <span className="capitalize">{doc.type}</span> · {doc.pages} str. · język:{' '}
          {languageName(doc.language)} · data: {doc.date ?? 'brak'}
        </p>
      </header>
      <section>
        <h3>Streszczenie</h3>
        <p>{analysis.summary}</p>
      </section>
      <List title="Najważniejsze punkty" items={analysis.keyPoints} />
      <Rows
        title="Kwoty"
        rows={analysis.amounts.map((a) => ({
          value: money(a.value, a.currency),
          context: withPage(a.context, a.page),
        }))}
      />
      <Rows
        title="Daty"
        rows={analysis.dates.map((d) => ({ value: d.date, context: withPage(d.context, d.page) }))}
      />
      <List title="Organizacje" items={entities.organizations} />
      <List title="Osoby" items={entities.people} />
      <List title="Słowa kluczowe" items={analysis.keywords} />
      <details>
        <summary>Podgląd JSON</summary>
        <JsonView data={analysis} />
      </details>
      <button type="button" onClick={() => download(analysis)}>
        Pobierz .json
      </button>
    </article>
  );
}
