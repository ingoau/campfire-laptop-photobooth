import { useParams } from "react-router";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

export default function Photo() {
  const { id } = useParams<{ id: string }>();
  const photoSetId = id as Id<"photoSets">;
  const photoSet = useQuery(api.photos.get, { photoSetId });

  if (photoSet === undefined) {
    return <p style={{ padding: "2rem", textAlign: "center" }}>Loading...</p>;
  }

  if (photoSet === null) {
    return <p style={{ padding: "2rem", textAlign: "center" }}>Photos not found.</p>;
  }

  return (
    <main
      style={{
        padding: "1rem",
        maxWidth: "600px",
        margin: "0 auto",
        textAlign: "center",
      }}
    >
      <h1 style={{ fontSize: "1.25rem", marginBottom: "1rem" }}>Your Photos</h1>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "1rem",
          alignItems: "center",
        }}
      >
        {photoSet.urls.map((url, i) => (
          <img
            key={i}
            src={url}
            alt={`Photo ${i + 1}`}
            style={{
              width: "100%",
              maxWidth: "500px",
              borderRadius: "8px",
            }}
          />
        ))}
      </div>
      <p
        style={{
          marginTop: "1rem",
          fontSize: "0.75rem",
          color: "#888",
        }}
      >
        {new Date(photoSet.createdAt).toLocaleString()}
      </p>
    </main>
  );
}
