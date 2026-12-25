import { useEffect, useState } from 'react';
import { saveFile, type ZFile } from '../lib/store';

type Props = { file: ZFile | null; onSaved: (f: ZFile) => void };

export function Editor({ file, onSaved }: Props) {
  const [text, setText] = useState('');
  const [name, setName] = useState('untitled.txt');
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!file) return;
    setName(file.name);
    file.blob.text().then((t) => {
      setText(t);
      setDirty(false);
    });
  }, [file]);

  const save = async () => {
    const saved = await saveFile(name, new Blob([text], { type: 'text/plain' }), file?.id);
    onSaved(saved);
    setDirty(false);
  };

  return (
    <div className="page" style={{ display: 'flex', flexDirection: 'column' }}>
      <h2>Editor</h2>
      <div className="row" style={{ margin: '8px 0' }}>
        <input value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 1, minWidth: 140 }} aria-label="File name" />
        <button className="primary" onClick={save}>
          {dirty ? 'Save *' : 'Save'}
        </button>
      </div>
      <textarea
        className="editor-area mono"
        value={text}
        spellCheck={false}
        onChange={(e) => {
          setText(e.target.value);
          setDirty(true);
        }}
        placeholder="Type here. Save writes to browser storage. Use Files → “→ Linux” to copy it into the Linux machine."
      />
      <p className="hint">Plain text only. Files stay in your browser after a reload.</p>
    </div>
  );
}
