"use client";

import { useState } from "react";
import { Star, MessageSquare } from "lucide-react";
import { Btn } from "@/components/puestito/ui";
import RatingStars from "./RatingStars";

interface Review {
  id: string;
  rating: number;
  comment: string | null;
  authorName: string | null;
  createdAt: string;
}

interface Props {
  stallId: string;
  initialAvg: number | null;
  initialCount: number;
  initialReviews: Review[];
}

export default function StallReviews({
  stallId,
  initialAvg,
  initialCount,
  initialReviews,
}: Props) {
  const [avg, setAvg] = useState(initialAvg);
  const [count, setCount] = useState(initialCount);
  const [reviews, setReviews] = useState(initialReviews);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [name, setName] = useState("");
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (rating < 1) {
      setError("Elige una calificación de 1 a 5 estrellas.");
      return;
    }
    setSaving(true);
    setError("");
    const res = await fetch(`/api/v1/stalls/${stallId}/reviews`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rating,
        name: name.trim() || undefined,
        comment: comment.trim() || undefined,
      }),
    });
    const j = await res.json();
    setSaving(false);
    if (!j.ok) {
      setError(j.error ?? "No se pudo guardar tu calificación.");
      return;
    }
    setAvg(j.data.ratingAvg);
    setCount(j.data.reviewCount);
    setDone(true);
    setRating(0);
    setComment("");
    const fresh = await fetch(`/api/v1/stalls/${stallId}/reviews`, { cache: "no-store" });
    const fj = await fresh.json();
    if (fj.ok) setReviews(fj.data.reviews);
  }

  return (
    <div className="bg-white rounded-2xl border border-[#E4D8C3] p-5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="font-bold text-[#302D24] flex items-center gap-2">
          <MessageSquare size={17} className="text-[#B75D29]" /> Calificaciones
        </h2>
        <RatingStars value={avg} count={count} size={16} />
      </div>

      {/* Formulario */}
      <form onSubmit={submit} className="mt-4 rounded-xl bg-[#F7F0E4] p-4 space-y-3">
        <div>
          <p className="text-xs font-semibold text-stone-500 mb-1.5">¿Cómo calificas este puesto?</p>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((i) => (
              <button
                key={i}
                type="button"
                onClick={() => setRating(i)}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(0)}
                aria-label={`${i} estrella${i === 1 ? "" : "s"}`}
                className="p-0.5 transition-transform active:scale-90"
              >
                <Star
                  size={26}
                  className={
                    i <= (hover || rating)
                      ? "fill-[#D99D48] text-[#D99D48]"
                      : "text-stone-300"
                  }
                />
              </button>
            ))}
            {rating > 0 && (
              <span className="ml-2 text-xs font-semibold text-[#302D24]">
                {["", "Muy malo", "Regular", "Bien", "Muy bien", "Excelente"][rating]}
              </span>
            )}
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tu nombre (opcional)"
            maxLength={80}
            className="rounded-lg border border-[#E4D8C3] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#B75D29]/30"
          />
          <input
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Comentario (opcional)"
            maxLength={500}
            className="rounded-lg border border-[#E4D8C3] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#B75D29]/30"
          />
        </div>
        {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
        {done && <p className="text-xs font-semibold text-[#B75D29]">Gracias por tu calificación.</p>}
        <Btn type="submit" disabled={saving} className="!py-2 text-sm">
          {saving ? "Enviando…" : "Enviar calificación"}
        </Btn>
      </form>

      {/* Lista de opiniones */}
      {reviews.length > 0 && (
        <ul className="mt-4 space-y-3">
          {reviews.map((r) => (
            <li key={r.id} className="border-t border-[#EFE3C9] pt-3 first:border-0 first:pt-0">
              <div className="flex items-center justify-between gap-2">
                <RatingStars value={r.rating} size={12} />
                <span className="text-[11px] text-stone-400">
                  {r.authorName ?? "Cliente"} ·{" "}
                  {new Date(r.createdAt).toLocaleDateString("es-MX", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </div>
              {r.comment && <p className="text-sm text-stone-600 mt-1">{r.comment}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
