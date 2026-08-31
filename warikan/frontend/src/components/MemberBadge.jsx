export default function MemberBadge({ member, size = 'md' }) {
  if (!member) return <span className="member-badge unknown">?</span>;
  return (
    <span
      className={`member-badge member-badge-${size}`}
      style={{ backgroundColor: member.icon_color || '#999' }}
      title={member.name}
    >
      {member.name?.slice(0, 2) || '?'}
    </span>
  );
}
