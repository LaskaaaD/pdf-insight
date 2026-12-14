import { useState, type DragEvent } from 'react';

interface Props {
  disabled: boolean;
  onFile: (file: File) => void;
}

export default function DropZone({ disabled, onFile }: Props) {
  const [over, setOver] = useState(false);

  function drop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files[0];
    if (file && !disabled) onFile(file);
  }

  return (
    <label
      className={`dropzone${over ? ' over' : ''}${disabled ? ' disabled' : ''}`}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      <strong>Przeciągnij PDF tutaj</strong>
      <span>albo wybierz plik z dysku (maks. 10 MB)</span>
      {/* Natywne pole jest ukryte wizualnie (nadal działa z klawiatury), bo jego napisy
          ("Choose File") zależą od języka przeglądarki. */}
      <input
        className="visually-hidden"
        type="file"
        accept="application/pdf,.pdf"
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          event.target.value = '';
        }}
      />
      <span className="pick" aria-hidden="true">
        Wybierz plik
      </span>
    </label>
  );
}
