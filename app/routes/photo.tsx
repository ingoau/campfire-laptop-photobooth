import { useParams } from "react-router";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Button } from "~/components/ui/button";
import { useEffect, useState } from "react";
import {
  PHOTO_STRIP_PRESETS,
  downloadPhotoStrip,
  generatePhotoStripWithPreset,
  type PhotoStripPreset,
} from "~/lib/photoStrip";

interface GeneratedPreset {
  preset: PhotoStripPreset;
  dataUrl: string;
}

export default function Photo() {
  const { id } = useParams<{ id: string }>();
  const photoSetId = id as Id<"photoSets">;
  const photoSet = useQuery(api.photos.get, { photoSetId });
  const [generated, setGenerated] = useState<GeneratedPreset[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function renderAllPresets() {
      if (!photoSet?.urls || photoSet.urls.length !== 3) {
        return;
      }

      setIsGenerating(true);
      setGenerated([]);

      const results = await Promise.all(
        PHOTO_STRIP_PRESETS.map(async (preset) => {
          try {
            const dataUrl = await generatePhotoStripWithPreset(photoSet.urls, preset.id, {
              sessionName: photoSet.sessionName,
              date: new Date(photoSet.createdAt),
            });
            return { preset, dataUrl };
          } catch (error) {
            console.error(`Failed to generate ${preset.id}:`, error);
            return null;
          }
        })
      );

      if (!cancelled) {
        setGenerated(results.filter((item): item is GeneratedPreset => item !== null));
        setIsGenerating(false);
      }
    }

    renderAllPresets().catch((error) => {
      console.error("Failed to generate photo layouts:", error);
      if (!cancelled) {
        setIsGenerating(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [photoSet?.urls, photoSet?.sessionName, photoSet?.createdAt]);

  if (photoSet === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black text-white">
        <p className="text-lg text-muted-foreground">Loading photo layouts...</p>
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

  return (
    <main className="min-h-screen bg-black px-4 py-6 text-white sm:px-6 sm:py-8">
      <div className="mx-auto w-full max-w-6xl">
        <section className="mb-6 text-center sm:mb-8">
          <h1 className="text-2xl font-semibold sm:text-3xl">Your Photo Layouts</h1>
          <p className="mt-2 text-sm text-white/70 sm:text-base">
            Download whichever format you want to post.
          </p>
        </section>

        {isGenerating && (
          <p className="mb-4 text-center text-sm text-white/80 sm:text-base">
            Generating layouts...
          </p>
        )}

        <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {generated.map(({ preset, dataUrl }) => (
            <article
              key={preset.id}
              className="rounded-2xl border border-white/20 bg-white/5 p-4 shadow-[0_18px_40px_rgba(0,0,0,0.45)]"
            >
              <div className="mb-3">
                <h2 className="text-lg font-medium">{preset.name}</h2>
                <p className="text-sm text-white/70">{preset.description}</p>
              </div>

              <img
                src={dataUrl}
                alt={preset.name}
                className="mb-4 w-full rounded-xl border border-white/15"
              />

              <Button
                onClick={() => downloadPhotoStrip(dataUrl, `photobooth-${id}-${preset.id}.jpg`)}
                size="lg"
                className="w-full"
              >
                Download {preset.name}
              </Button>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
