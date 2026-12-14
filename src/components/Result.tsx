import type { Analysis } from '../../shared/schema';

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

function download(analysis: Analysis) {
  const blob = new Blob([JSON.stringify(analysis, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${analysis.document.fileName.replace(/\.pdf$/i, '')}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function Result({ analysis }: { analysis: Analysis }) {
  const { document: doc, entities } = analysis;
  const money = (value: number, currency: string) =>
    new Intl.NumberFormat('pl-PL', { style: 'currency', currency }).format(value);

  return (
    <article className="card">
      <header>
        <h2>{doc.title ?? doc.fileName}</h2>
        <p className="muted">
          {doc.type} · {doc.pages} str. · język: {doc.language} · data: {doc.date ?? 'brak'}
        </p>
      </header>
      <section>
        <h3>Streszczenie</h3>
        <p>{analysis.summary}</p>
      </section>
      <List title="Najważniejsze punkty" items={analysis.keyPoints} />
      <List
        title="Kwoty"
        items={analysis.amounts.map((a) => `${money(a.value, a.currency)}: ${a.context}`)}
      />
      <List title="Daty" items={analysis.dates.map((d) => `${d.date}: ${d.context}`)} />
      <List title="Organizacje" items={entities.organizations} />
      <List title="Osoby" items={entities.people} />
      <List title="Słowa kluczowe" items={analysis.keywords} />
      <details>
        <summary>Podgląd JSON</summary>
        <pre tabIndex={0}>{JSON.stringify(analysis, null, 2)}</pre>
      </details>
      <button type="button" onClick={() => download(analysis)}>
        Pobierz .json
      </button>
    </article>
  );
}
