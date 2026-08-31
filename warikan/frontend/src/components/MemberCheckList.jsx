import MemberBadge from './MemberBadge';

/** 割り勘対象メンバーのチェックボックス選択 */
export default function MemberCheckList({ members, selectedIds, onChange, error }) {
  const toggle = (id) => {
    const next = selectedIds.includes(id)
      ? selectedIds.filter((x) => x !== id)
      : [...selectedIds, id];
    onChange(next);
  };

  const allSelected = members.length > 0 && selectedIds.length === members.length;

  return (
    <div className="member-checklist">
      <div className="member-checklist-header">
        <button
          type="button"
          className="btn btn-small btn-ghost"
          onClick={() => onChange(allSelected ? [] : members.map((m) => m.id))}
        >
          {allSelected ? '全員はずす' : '全員えらぶ'}
        </button>
        <span className="member-checklist-count">{selectedIds.length}人選択中</span>
      </div>
      <div className="member-checklist-grid">
        {members.map((m) => {
          const checked = selectedIds.includes(m.id);
          return (
            <label key={m.id} className={`member-check ${checked ? 'checked' : ''}`}>
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggle(m.id)}
              />
              <MemberBadge member={m} size="sm" />
              <span className="member-check-name">{m.name}</span>
            </label>
          );
        })}
      </div>
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}
