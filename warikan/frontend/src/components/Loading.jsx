export default function Loading({ text = '読み込み中…' }) {
  return (
    <div className="loading" role="status">
      <div className="spinner" aria-hidden="true" />
      <p>{text}</p>
    </div>
  );
}
