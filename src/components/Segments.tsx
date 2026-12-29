/** A bar in blocks, like a scoreboard. Decoration only: the numbers are always written beside it. */
export function Segments({ filled, total }: { filled: number; total: number }) {
  if (total < 1) return null;
  return (
    <div className={`segments ${total > 30 ? 'segments-tight' : ''}`} aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < filled ? 'segment-on' : ''} />
      ))}
    </div>
  );
}
