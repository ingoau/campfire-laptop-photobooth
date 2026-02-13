import { useParams } from "react-router";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";

export default function Photo() {
  const { id } = useParams<{ id: string }>();
  const photoSetId = id as Id<"photoSets">;
  const photoSet = useQuery(api.photos.get, { photoSetId });

  if (photoSet === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (photoSet === null) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground">Photos not found.</p>
      </div>
    );
  }

  return (
    <main className="flex min-h-screen justify-center p-4">
      <Card className="w-full max-w-lg">
        <CardHeader className="text-center">
          <CardTitle>Your Photos</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-4">
          {photoSet.urls.map((url, i) => (
            <img
              key={i}
              src={url}
              alt={`Photo ${i + 1}`}
              className="w-full rounded-lg"
            />
          ))}
          <p className="text-xs text-muted-foreground">
            {new Date(photoSet.createdAt).toLocaleString()}
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
