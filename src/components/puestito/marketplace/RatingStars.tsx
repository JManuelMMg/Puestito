import { Star } from "lucide-react";

/** Estrellas de calificación 1-5. Server-safe (sin estado). */
export default function RatingStars({
  value,
  count,
  size = 14,
}: {
  value: number | null;
  count?: number;
  size?: number;
}) {
  if (value == null) {
    return <span className="text-xs text-stone-400">Sin calificaciones</span>;
  }
  const rounded = Math.round(value);
  return (
    <span className="inline-flex items-center gap-1" title={`${value} de 5`}>
      <span className="inline-flex">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star
            key={i}
            size={size}
            className={i <= rounded ? "fill-[#D99D48] text-[#D99D48]" : "text-stone-300"}
          />
        ))}
      </span>
      <span className="text-xs font-semibold text-[#302D24]">{value.toFixed(1)}</span>
      {count != null && count > 0 && (
        <span className="text-xs text-stone-400">({count})</span>
      )}
    </span>
  );
}
