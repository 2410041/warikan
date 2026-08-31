import { useNavigate, useParams } from 'react-router-dom';

/** 下部固定の支払い追加ボタン */
export default function Fab() {
  const navigate = useNavigate();
  const { tripId } = useParams();
  return (
    <button
      type="button"
      className="fab"
      aria-label="支払いを追加"
      onClick={() => navigate(`/trips/${tripId}/expenses/new`)}
    >
      ＋ 支払いを追加
    </button>
  );
}
