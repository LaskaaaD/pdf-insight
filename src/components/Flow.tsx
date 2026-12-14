const STEPS = [
  ['Wgranie PDF', 'Przeciągnięcie lub wybór pliku'],
  ['Odczyt tekstu', 'Treść dokumentu'],
  ['Analiza AI', 'Podsumowanie i dane JSON'],
  ['Wynik', 'Widok i eksport JSON'],
];

// `active` to numer bieżącego kroku (od 0).
export default function Flow({ active }: { active: number }) {
  return (
    <ol className="flow">
      {STEPS.map(([title, text], index) => (
        <li key={title} aria-current={index === active ? 'step' : undefined}>
          <span className="step">Krok {index + 1}</span>
          <strong>{title}</strong>
          <span className="muted">{text}</span>
        </li>
      ))}
    </ol>
  );
}
