// Dzieli JSON na napisy (z dwukropkiem = klucz) i liczby, żeby je pokolorować.
const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?)/g;

export default function JsonView({ data }: { data: unknown }) {
  const parts = JSON.stringify(data, null, 2).split(TOKEN);
  // split z trzema grupami daje powtarzający się układ: tekst, napis, dwukropek, liczba.
  return (
    <pre tabIndex={0} aria-label="Wynik w formacie JSON">
      {parts.map((part, index) => {
        const group = index % 4;
        if (group === 1 && part) {
          return parts[index + 1] ? (
            <span key={index} className="json-key">
              {part}
            </span>
          ) : (
            part
          );
        }
        if (group === 3 && part) {
          return (
            <span key={index} className="json-number">
              {part}
            </span>
          );
        }
        return part;
      })}
    </pre>
  );
}
