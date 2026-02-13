import { useRef, useState, useEffect, useCallback } from "react";
import { useParams } from "react-router";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { QRCodeSVG } from "qrcode.react";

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
        // 1-second delay for subsequent photos (no countdown shown)
        setPhase("capturing");
        await new Promise((r) => setTimeout(r, 1000));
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
  }, [phase, capturePhoto, uploadPhotos, savePhotoSet, sessionId]);

  // Listen for keypress to start capture or dismiss QR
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
        setPhase("ready");
        setQrPhotoSetId(null);
        setCapturedPhotos([]);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [phase, startCapture]);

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
    <div
      style={{
        position: "relative",
        width: "100vw",
        height: "100vh",
        overflow: "hidden",
        background: "#000",
      }}
    >
      {/* Hidden canvas for capture */}
      <canvas ref={canvasRef} style={{ display: "none" }} />

      {/* Webcam video - always rendered so ref is available for camera init */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: "scaleX(-1)",
        }}
      />

      {/* Loading / not found states */}
      {session === undefined && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,0.7)",
            color: "#fff",
            fontSize: "1.25rem",
          }}
        >
          Loading...
        </div>
      )}
      {session === null && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,0.7)",
            color: "#fff",
            fontSize: "1.25rem",
          }}
        >
          Session not found.
        </div>
      )}
      {session === null || session === undefined ? null : (
        <>

      {/* Session name header */}
      <div
        style={{
          position: "absolute",
          top: "1rem",
          left: "50%",
          transform: "translateX(-50%)",
          color: "#fff",
          fontSize: "1.5rem",
          fontWeight: "bold",
          textShadow: "0 2px 8px rgba(0,0,0,0.7)",
          pointerEvents: "none",
        }}
      >
        {session.name}
      </div>

      {/* Error display */}
      {error && (
        <div
          style={{
            position: "absolute",
            top: "4rem",
            left: "50%",
            transform: "translateX(-50%)",
            color: "red",
            background: "rgba(0,0,0,0.7)",
            padding: "0.5rem 1rem",
            borderRadius: "4px",
          }}
        >
          {error}
        </div>
      )}

      {/* Ready state */}
      {phase === "ready" && (
        <div
          style={{
            position: "absolute",
            bottom: "3rem",
            left: "50%",
            transform: "translateX(-50%)",
            color: "#fff",
            fontSize: "1.25rem",
            textShadow: "0 2px 8px rgba(0,0,0,0.7)",
            pointerEvents: "none",
          }}
        >
          Press space to take photos
        </div>
      )}

      {/* Flash overlay */}
      {flash && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "#fff",
            zIndex: 100,
            pointerEvents: "none",
          }}
        />
      )}

      {/* Countdown overlay */}
      {phase === "countdown" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,0.3)",
          }}
        >
          <span
            style={{
              fontSize: "1.5rem",
              color: "#fff",
              textShadow: "0 2px 10px rgba(0,0,0,0.5)",
              marginBottom: "1rem",
            }}
          >
            Photo {photoIndex} of 3
          </span>
          <span
            style={{
              fontSize: "12rem",
              fontWeight: "bold",
              color: "#fff",
              textShadow: "0 4px 20px rgba(0,0,0,0.5)",
            }}
          >
            {countdown}
          </span>
        </div>
      )}

      {/* Capturing overlay */}
      {phase === "capturing" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,0.3)",
          }}
        >
          <span
            style={{
              fontSize: "3rem",
              fontWeight: "bold",
              color: "#fff",
              textShadow: "0 2px 10px rgba(0,0,0,0.5)",
            }}
          >
            Photo {photoIndex} of 3
          </span>
        </div>
      )}

      {/* Uploading overlay */}
      {phase === "uploading" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,0.5)",
          }}
        >
          <span style={{ fontSize: "2rem", color: "#fff" }}>
            Uploading photos...
          </span>
        </div>
      )}

      {/* QR code overlay */}
      {phase === "qr" && qrPhotoSetId && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,0.8)",
          }}
        >
          <p style={{ color: "#fff", fontSize: "1.5rem", marginBottom: "1rem" }}>
            Scan to view your photos
          </p>
          <div style={{ background: "#fff", padding: "1rem", borderRadius: "8px" }}>
            <QRCodeSVG value={photoUrl} size={256} />
          </div>
          <p
            style={{
              color: "#aaa",
              fontSize: "0.875rem",
              marginTop: "1.5rem",
            }}
          >
            Press space to continue
          </p>
        </div>
      )}

      {/* Admin panel overlay */}
      {phase === "admin" && adminVerified && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "rgba(0,0,0,0.95)",
            color: "#fff",
            overflow: "auto",
            padding: "2rem",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "1rem",
            }}
          >
            <h2 style={{ margin: 0 }}>Admin - All Photos</h2>
            <button onClick={handleAdminClose} style={{ padding: "0.5rem 1rem" }}>
              Close
            </button>
          </div>
          {adminPhotos === undefined && <p>Loading photos...</p>}
          {adminPhotos && adminPhotos.length === 0 && (
            <p>No photos taken yet.</p>
          )}
          {adminPhotos &&
            adminPhotos.map((photoSet) => (
              <div
                key={photoSet._id}
                style={{
                  marginBottom: "1.5rem",
                  borderBottom: "1px solid #333",
                  paddingBottom: "1rem",
                }}
              >
                <p style={{ fontSize: "0.75rem", color: "#888" }}>
                  {new Date(photoSet.createdAt).toLocaleString()}
                </p>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                  {photoSet.urls.map((url, i) => (
                    <div key={i}>
                      <img
                        src={url}
                        alt={`Photo ${i + 1}`}
                        style={{
                          width: "200px",
                          height: "auto",
                          borderRadius: "4px",
                        }}
                      />
                      <br />
                      <a
                        href={url}
                        download={`photo-${photoSet._id}-${i + 1}.jpg`}
                        style={{ color: "#4af", fontSize: "0.75rem" }}
                      >
                        Download
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            ))}
        </div>
      )}

      {/* Admin PIN prompt modal */}
      {showAdminPrompt && !adminVerified && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,0.7)",
          }}
        >
          <form
            onSubmit={handleAdminSubmit}
            style={{
              background: "#222",
              padding: "2rem",
              borderRadius: "8px",
              color: "#fff",
            }}
          >
            <h3 style={{ marginTop: 0 }}>Admin Access</h3>
            <input
              type="password"
              value={adminPin}
              onChange={(e) => setAdminPin(e.target.value)}
              placeholder="Enter PIN"
              autoFocus
              style={{ padding: "0.5rem", width: "100%", boxSizing: "border-box" }}
            />
            {adminError && (
              <p style={{ color: "red", margin: "0.5rem 0 0" }}>{adminError}</p>
            )}
            <div style={{ marginTop: "1rem", display: "flex", gap: "0.5rem" }}>
              <button type="submit" style={{ padding: "0.5rem 1rem" }}>
                Verify
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAdminPrompt(false);
                  setAdminPin("");
                  setAdminError("");
                }}
                style={{ padding: "0.5rem 1rem" }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin button - small, in bottom-right corner */}
      {phase !== "admin" && !showAdminPrompt && (
        <button
          onClick={() => setShowAdminPrompt(true)}
          style={{
            position: "absolute",
            bottom: "0.5rem",
            right: "0.5rem",
            padding: "0.25rem 0.5rem",
            fontSize: "0.625rem",
            opacity: 0.3,
            background: "rgba(255,255,255,0.1)",
            color: "#fff",
            border: "1px solid rgba(255,255,255,0.2)",
            borderRadius: "4px",
            cursor: "pointer",
          }}
        >
          Admin
        </button>
      )}
      </>
      )}
    </div>
  );
}
