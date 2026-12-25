type Props = {
  ctrl: boolean;
  onCtrl: () => void;
  onSend: (s: string) => void;
  onPaste: () => void;
};

const SEQ: [string, string][] = [
  ['Esc', '\x1b'],
  ['Tab', '\t'],
  ['Up', '\x1b[A'],
  ['Down', '\x1b[B'],
  ['Left', '\x1b[D'],
  ['Right', '\x1b[C'],
  ['|', '|'],
  ['-', '-'],
  ['/', '/'],
  ['~', '~'],
  ['*', '*'],
  ['Home', '\x01'],
  ['End', '\x05'],
  ['Del', '\x7f'],
];

export function KeyBar({ ctrl, onCtrl, onSend, onPaste }: Props) {
  return (
    <div className="keybar" role="toolbar" aria-label="Terminal keys">
      <button className={ctrl ? 'on' : ''} onClick={onCtrl} aria-pressed={ctrl}>
        Ctrl
      </button>
      {SEQ.map(([label, seq]) => (
        <button key={label} onClick={() => onSend(seq)}>
          {label}
        </button>
      ))}
      <button onClick={onPaste}>Paste</button>
      <button onClick={() => onSend('\x03')}>^C</button>
      <button onClick={() => onSend('clear\n')}>clear</button>
    </div>
  );
}
