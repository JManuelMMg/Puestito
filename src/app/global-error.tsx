"use client";

export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="es">
      <body style={{ margin: 0, fontFamily: "Inter, system-ui, sans-serif", background: "#F7F9F7" }}>
        <div
          style={{
            minHeight: "100vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
        >
          <div
            style={{
              maxWidth: "24rem",
              width: "100%",
              background: "#fff",
              border: "1px solid #E4E9E6",
              borderRadius: "1rem",
              padding: "2rem",
              textAlign: "center",
              boxShadow: "0 4px 16px rgba(23,34,28,0.06)",
            }}
          >
            <div
              style={{
                width: "4rem",
                height: "4rem",
                margin: "0 auto 1rem",
                borderRadius: "1rem",
                background: "#FBEAEA",
                display: "grid",
                placeItems: "center",
                fontSize: "1.75rem",
              }}
              aria-hidden="true"
            >
              !
            </div>
            <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 800, color: "#17221C" }}>
              Algo salió mal
            </h2>
            <p style={{ margin: "0.5rem 0 1.5rem", fontSize: "0.875rem", color: "#68756D", lineHeight: 1.5 }}>
              Ocurrió un error inesperado. Puede ser temporal — intenta de
              nuevo en un momento.
            </p>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                width: "100%",
                border: "none",
                borderRadius: "0.75rem",
                background: "#168653",
                color: "#fff",
                fontSize: "0.875rem",
                fontWeight: 600,
                padding: "0.75rem",
                cursor: "pointer",
              }}
            >
              Reintentar
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
