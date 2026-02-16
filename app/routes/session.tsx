import { useRef, useState, useEffect, useCallback } from "react";
import { useParams } from "react-router";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { QRCodeSVG } from "qrcode.react";
import { Loader2 } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "~/components/ui/dialog";
import { generatePhotoStrip } from "~/lib/photoStrip";

type Phase =
  | "ready"
  | "countdown"
  | "capturing"
  | "uploading"
  | "qr"
  | "admin";

export default function Session() {
  const { id } = useParams<{ id: string }>();
  const sessionId = id as Id<"sessions">;
  const session = useQuery(api.sessions.get, { sessionId });

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [phase, setPhase] = useState<Phase>("ready");
  const [countdown, setCountdown] = useState(3);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [capturedPhotos, setCapturedPhotos] = useState<Blob[]>([]);
  const [qrPhotoSetId, setQrPhotoSetId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState(false);
  const [stripPreview, setStripPreview] = useState<string | null>(null);

  // Admin state
  const [adminPin, setAdminPin] = useState("");
  const [adminVerified, setAdminVerified] = useState(false);
  const [showAdminPrompt, setShowAdminPrompt] = useState(false);
  const [adminError, setAdminError] = useState("");

  const generateUploadUrl = useMutation(api.photos.generateUploadUrl);
  const savePhotoSet = useMutation(api.photos.savePhotoSet);
  const verifyPin = useMutation(api.sessions.verifyPin);

  // Admin photo list (only queried when verified)
  const adminPhotos = useQuery(
    api.photos.listBySession,
    adminVerified && adminPin
      ? { sessionId, pin: adminPin }
      : "skip"
  );

  // Start webcam
  useEffect(() => {
    let cancelled = false;

    async function startCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: 1280, height: 720 },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          try {
            await video.play();
          } catch {
            // autoPlay should handle it, but just in case
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError("Could not access camera. Please allow camera permissions.");
        }
      }
    }
    startCamera();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Capture a single photo from the video stream
  const capturePhoto = useCallback((): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) {
        reject(new Error("Video or canvas not available"));
        return;
      }
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Could not get canvas context"));
        return;
      }
      ctx.drawImage(video, 0, 0);
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("Failed to capture photo"));
        },
        "image/jpeg",
        0.9
      );
    });
  }, []);

  // Upload photos to Convex
  const uploadPhotos = useCallback(
    async (photos: Blob[]) => {
      const storageIds: Id<"_storage">[] = [];
      for (const photo of photos) {
        const uploadUrl = await generateUploadUrl({ sessionId });
        const result = await fetch(uploadUrl, {
          method: "POST",
          headers: { "Content-Type": "image/jpeg" },
          body: photo,
        });
        if (!result.ok) {
          throw new Error(`Upload failed with status ${result.status}`);
        }
        const { storageId } = await result.json();
        if (!storageId) {
          throw new Error("Upload response missing storageId");
        }
        storageIds.push(storageId as Id<"_storage">);
      }
      return storageIds;
    },
    [generateUploadUrl, sessionId]
  );

  // Full capture sequence: countdown -> 3 photos -> upload -> QR
  const startCapture = useCallback(async () => {
    if (phase !== "ready") return;

    setError("");
    setCapturedPhotos([]);
    setQrPhotoSetId(null);

    // Capture 3 photos: 3s countdown for first, 1s delay for the rest
    const photos: Blob[] = [];
    for (let i = 0; i < 3; i++) {
      setPhotoIndex(i + 1);
      if (i === 0) {
        // 3-second countdown for first photo
        setPhase("countdown");
        for (let c = 3; c >= 1; c--) {
          setCountdown(c);
          await new Promise((r) => setTimeout(r, 1000));
        }
      } else {
        // Delay for subsequent photos (no countdown shown)
        setPhase("capturing");
        await new Promise((r) => setTimeout(r, 2000));
      }

      // Capture
      setPhase("capturing");
      try {
        const blob = await capturePhoto();
        photos.push(blob);
      } catch (err) {
        setError("Failed to capture photo");
        setPhase("ready");
        return;
      }

      // Flash the screen white
      setFlash(true);
      await new Promise((r) => setTimeout(r, 150));
      setFlash(false);
    }
    setCapturedPhotos(photos);

    // Generate strip preview from captured photos
    const photoUrls = photos.map((blob) => URL.createObjectURL(blob));
    try {
      const strip = await generatePhotoStrip(photoUrls, {
        sessionName: session?.name,
        date: new Date(),
      });
      setStripPreview(strip);
    } catch (err) {
      console.error("Failed to generate strip preview:", err);
    }

    // Upload
    setPhase("uploading");
    try {
      const storageIds = await uploadPhotos(photos);
      const photoSetId = await savePhotoSet({
        sessionId,
        storageIds,
      });
      setQrPhotoSetId(photoSetId);
      setPhase("qr");
    } catch (err) {
      setError("Failed to upload photos");
      setPhase("ready");
    }
  }, [phase, capturePhoto, uploadPhotos, savePhotoSet, sessionId, session?.name]);

  // Dismiss QR dialog and return to ready state
  const dismissQr = useCallback(() => {
    setPhase("ready");
    setQrPhotoSetId(null);
    setCapturedPhotos([]);
    setStripPreview(null);
  }, []);

  // Auto-dismiss QR dialog after 30 seconds
  useEffect(() => {
    if (phase !== "qr") return;
    const timer = setTimeout(dismissQr, 30000);
    return () => clearTimeout(timer);
  }, [phase, dismissQr]);

  // Listen for space to start capture or dismiss QR
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== " ") return;
      e.preventDefault();

      // Ignore keypresses in inputs
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (phase === "ready") {
        startCapture();
      } else if (phase === "qr") {
        dismissQr();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [phase, startCapture, dismissQr]);

  // Admin handlers
  async function handleAdminSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAdminError("");
    try {
      const valid = await verifyPin({ sessionId, pin: adminPin });
      if (valid) {
        setAdminVerified(true);
        setShowAdminPrompt(false);
        setPhase("admin");
      } else {
        setAdminError("Incorrect PIN");
      }
    } catch {
      setAdminError("Verification failed");
    }
  }

  function handleAdminClose() {
    setPhase("ready");
    setAdminVerified(false);
    setAdminPin("");
  }

  const photoUrl = qrPhotoSetId
    ? `${window.location.origin}/photo/${qrPhotoSetId}`
    : "";

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black">
      {/* Hidden canvas for capture */}
      <canvas ref={canvasRef} className="hidden" />

      {/* Webcam video - always rendered so ref is available for camera init */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="h-full w-full object-cover -scale-x-100"
      />

      {/* Loading / not found states */}
      {session === undefined && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70">
          <p className="text-xl text-white">Loading...</p>
        </div>
      )}
      {session === null && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70">
          <p className="text-xl text-white">Session not found.</p>
        </div>
      )}
      {session === null || session === undefined ? null : (
        <>
          {/* Clouds banner + session name */}
          <div className="pointer-events-none absolute top-0 left-0 w-full overflow-hidden" style={{ height: "18vw" }}>
            {/* Clouds image - shifted up so only bottom half is visible */}
            <img
              src="/puzzle-clouds.png"
              alt=""
              className="absolute left-0 w-full opacity-90"
              style={{ top: "-80%", left: "100px" }}
            />
          </div>
          {/* Cloud image in top left */}
          <img
            src="/cloud-1.png"
            alt=""
            className="pointer-events-none absolute -top-44 -left-10 w-4xl -rotate-10"
          />
          {/* Cloud image bottom aligned */}
          <img
            src="/cloud-2.png"
            alt=""
            className="pointer-events-none absolute -bottom-32 -right-100 w-full max-w-7xl object-cover object-top -rotate-40"
          />
          {/* Session name */}
          <div
            className="pointer-events-none absolute top-4 left-6 z-10 text-6xl uppercase text-white"
            style={{
              fontFamily: '"Dream Planner", sans-serif',
              textShadow: "0 2px 12px rgba(0,0,0,0.3)",
            }}
          >
            Campfire {session.name}
          </div>

          {/* Error display */}
          {error && (
            <div className="absolute top-16 left-1/2 -translate-x-1/2 rounded bg-black/70 px-4 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          {/* Ready state */}
          {phase === "ready" && (
            <div className="pointer-events-none absolute bottom-12 right-12 text-3xl text-white drop-shadow-lg" style={{ fontFamily: '"Ember Fire", sans-serif' }}>
              Press space to take photos
            </div>
          )}

          {/* Flash overlay */}
          {flash && (
            <div className="pointer-events-none absolute inset-0 z-50 bg-white" />
          )}

          {/* Countdown overlay */}
          {phase === "countdown" && (
            <div className="pointer-events-none absolute bottom-12 right-12 flex flex-col items-end">
              <span className="text-2xl text-white mb-2" style={{ fontFamily: '"Ember Fire", sans-serif', textShadow: "0 2px 12px rgba(0,0,0,0.8), 0 0 40px rgba(0,0,0,0.5)" }}>
                Photo {photoIndex} of 3
              </span>
              <span className="text-[10rem] font-bold leading-none text-white" style={{ fontFamily: '"Ember Fire", sans-serif', textShadow: "0 4px 24px rgba(0,0,0,0.8), 0 0 60px rgba(0,0,0,0.5)" }}>
                {countdown}
              </span>
            </div>
          )}

          {/* Capturing overlay */}
          {phase === "capturing" && (
            <div className="pointer-events-none absolute bottom-12 right-12">
              <span className="text-4xl font-bold text-white" style={{ fontFamily: '"Ember Fire", sans-serif', textShadow: "0 2px 12px rgba(0,0,0,0.8), 0 0 40px rgba(0,0,0,0.5)" }}>
                Photo {photoIndex} of 3
              </span>
            </div>
          )}

          {/* Uploading / QR dialog */}
          <Dialog
            open={phase === "uploading" || phase === "qr"}
            onOpenChange={(open) => {
              if (!open && phase === "qr") dismissQr();
            }}
          >
            <DialogContent
              className="flex flex-col items-center w-full"
              onPointerDownOutside={(e) => {
                if (phase === "uploading") e.preventDefault();
              }}
              onEscapeKeyDown={(e) => {
                if (phase === "uploading") e.preventDefault();
              }}
            >
              {phase === "uploading" && (
                <>
                  <DialogHeader className="w-full">
                    <DialogTitle>Uploading photos...</DialogTitle>
                    <DialogDescription>
                      Please wait while your photos are being saved.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="py-8 flex justify-center">
                    <Loader2 className="h-16 w-16 animate-spin text-primary" />
                  </div>
                </>
              )}
              {phase === "qr" && qrPhotoSetId && (
                <>
                  <DialogHeader className="w-full">
                    <DialogTitle>Scan to view your photos</DialogTitle>
                    <DialogDescription>
                      Use your phone camera to scan the QR code below.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="flex gap-4 py-4 flex-col md:flex-row items-center">
                    {stripPreview && (
                      <div className="flex-shrink-0">
                        <img
                          src={stripPreview}
                          alt="Photo strip preview"
                          className="w-32 rounded-lg shadow-lg"
                        />
                      </div>
                    )}
                    <div className="flex-shrink-0">
                      <QRCodeSVG
                        value={photoUrl}
                        size={256}
                        bgColor="transparent"
                        fgColor="hsl(0, 0%, 100%)"
                      />
                    </div>
                  </div>
                  <DialogFooter className="w-full">
                    <Button
                      variant="secondary"
                      className="w-full"
                      onClick={dismissQr}
                    >
                      Done (press space)
                    </Button>
                  </DialogFooter>
                </>
              )}
            </DialogContent>
          </Dialog>

          {/* Admin panel overlay */}
          {phase === "admin" && adminVerified && (
            <div className="absolute inset-0 overflow-auto bg-black/95 p-6">
              <div className="mx-auto max-w-4xl">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-xl font-bold text-white">Admin - All Photos</h2>
                  <Button variant="outline" onClick={handleAdminClose}>
                    Close
                  </Button>
                </div>
                {adminPhotos === undefined && (
                  <p className="text-muted-foreground">Loading photos...</p>
                )}
                {adminPhotos && adminPhotos.length === 0 && (
                  <p className="text-muted-foreground">No photos taken yet.</p>
                )}
                {adminPhotos &&
                  adminPhotos.map((photoSet) => (
                    <Card key={photoSet._id} className="mb-4">
                      <CardHeader className="pb-2">
                        <p className="text-xs text-muted-foreground">
                          {new Date(photoSet.createdAt).toLocaleString()}
                        </p>
                      </CardHeader>
                      <CardContent>
                        <div className="flex flex-wrap gap-3">
                          {photoSet.urls.map((url, i) => (
                            <div key={i} className="space-y-1">
                              <img
                                src={url}
                                alt={`Photo ${i + 1}`}
                                className="w-48 rounded-md"
                              />
                              <Button variant="link" size="xs" asChild>
                                <a
                                  href={url}
                                  download={`photo-${photoSet._id}-${i + 1}.jpg`}
                                >
                                  Download
                                </a>
                              </Button>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
              </div>
            </div>
          )}

          {/* Admin PIN dialog */}
          <Dialog
            open={showAdminPrompt && !adminVerified}
            onOpenChange={(open) => {
              if (!open) {
                setShowAdminPrompt(false);
                setAdminPin("");
                setAdminError("");
              }
            }}
          >
            <DialogContent>
              <form onSubmit={handleAdminSubmit}>
                <DialogHeader>
                  <DialogTitle>Admin Access</DialogTitle>
                </DialogHeader>
                <div className="my-4 space-y-2">
                  <Label htmlFor="admin-pin">PIN</Label>
                  <Input
                    id="admin-pin"
                    type="password"
                    value={adminPin}
                    onChange={(e) => setAdminPin(e.target.value)}
                    placeholder="Enter PIN"
                    autoFocus
                  />
                  {adminError && (
                    <p className="text-sm text-destructive">{adminError}</p>
                  )}
                </div>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setShowAdminPrompt(false);
                      setAdminPin("");
                      setAdminError("");
                    }}
                  >
                    Cancel
                  </Button>
                  <Button type="submit">Verify</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          {/* Admin button - small, in bottom-right corner */}
          {phase !== "admin" && !showAdminPrompt && (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setShowAdminPrompt(true)}
              className="absolute bottom-2 right-2 text-white/30 hover:text-white/60"
            >
              Admin
            </Button>
          )}
        </>
      )}
    </div>
  );
}
