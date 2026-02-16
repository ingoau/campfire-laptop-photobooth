import { useParams } from "react-router";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Button } from "~/components/ui/button";
import { useEffect, useState } from "react";
import { generatePhotoStrip, downloadPhotoStrip } from "~/lib/photoStrip";

export default function Photo() {
  const { id } = useParams<{ id: string }>();
  const photoSetId = id as Id<"photoSets">;
  const photoSet = useQuery(api.photos.get, { photoSetId });
  const [stripUrl, setStripUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  useEffect(() => {
    if (photoSet?.urls && photoSet.urls.length === 3) {
      console.log("Photo set data:", photoSet);
      setIsGenerating(true);
      generatePhotoStrip(photoSet.urls, {
        sessionName: photoSet.sessionName,
        date: new Date(photoSet.createdAt),
      })
        .then((dataUrl) => {
          setStripUrl(dataUrl);
        })
        .catch((error) => {
          console.error("Failed to generate photo strip:", error);
        })
        .finally(() => {
          setIsGenerating(false);
        });
    }
  }, [photoSet?.urls, photoSet?.sessionName, photoSet?.createdAt]);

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

  const handleDownload = () => {
    if (stripUrl) {
      downloadPhotoStrip(stripUrl, `photobooth-${id}.jpg`);
    }
  };

  return (
    <main className="flex min-h-screen justify-center p-4">
      <Card className="w-full max-w-lg">
        <CardHeader className="text-center">
          <CardTitle>Your Photobooth Strip</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-4">
          {isGenerating && (
            <p className="text-muted-foreground">Generating your photo strip...</p>
          )}
          {stripUrl && (
            <>
              <img
                src={stripUrl}
                alt="Photobooth strip"
                className="w-full rounded-lg shadow-lg"
              />
              <Button onClick={handleDownload} size="lg" className="w-full">
                Download Photo Strip
              </Button>
            </>
          )}
          <p className="text-xs text-muted-foreground">
            {new Date(photoSet.createdAt).toLocaleString()}
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
