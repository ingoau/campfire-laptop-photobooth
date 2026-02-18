import { useParams } from "react-router";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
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
      <div className="flex min-h-screen items-center justify-center bg-black text-white">
        <p className="text-lg text-muted-foreground">Loading photo strip...</p>
      </div>
    );
  }

  if (photoSet === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black text-white">
        <p className="text-lg text-muted-foreground">Photos not found.</p>
      </div>
    );
  }

  const handleDownload = () => {
    if (stripUrl) {
      downloadPhotoStrip(stripUrl, `photobooth-${id}.jpg`);
    }
  };

  return (
    <main className="min-h-screen bg-black px-4 py-6 text-white sm:px-6 sm:py-8">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-6xl items-center justify-center sm:min-h-[calc(100vh-4rem)]">
        <section className="mx-auto flex w-full max-w-sm flex-col items-center gap-4 text-center sm:max-w-md">

          {isGenerating && (
            <p className="text-sm text-white/80 sm:text-base">
              Generating your photo strip...
            </p>
          )}

          {stripUrl && (
            <>
              <img
                src={stripUrl}
                alt="Photobooth strip"
                className="w-full rounded-2xl border border-white/20 shadow-[0_18px_40px_rgba(0,0,0,0.45)]"
              />
              <Button onClick={handleDownload} size="lg" className="w-full">
                Download Photo Strip
              </Button>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
