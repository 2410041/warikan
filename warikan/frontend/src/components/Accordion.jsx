import { useState } from 'react';

/**
 * 見出し行をタップして中身を開閉できる折りたたみ枠。
 * 見出しの右側(right)は常に表示、childrenは開いている時だけ表示する。
 */
export default function Accordion({ title, right, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="accordion">
      <button
        type="button"
        className="accordion-header"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="accordion-title-row">
          <span className={`accordion-caret ${open ? 'open' : ''}`} aria-hidden="true">▶</span>
          <h3 className="card-title">{title}</h3>
        </span>
        {right}
      </button>
      {open && <div className="accordion-body">{children}</div>}
    </div>
  );
}
