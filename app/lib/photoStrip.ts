/**
 * Generates branded Campfire photo layouts from exactly 3 photos.
 */

const DEFAULT_QUALITY = 0.95;

export type PhotoStripPresetId =
  | "classic_strip"
  | "instagram_post_portrait"
  | "instagram_story";

interface CanvasSize {
  width: number;
  height: number;
}

type LayoutKind =
  | "vertical_strip"
  | "portrait_poster"
  | "story_collage";

export interface PhotoStripPreset {
  id: PhotoStripPresetId;
  name: string;
  description: string;
  size: CanvasSize;
  layout: LayoutKind;
}

export const PHOTO_STRIP_PRESETS: PhotoStripPreset[] = [
  {
    id: "classic_strip",
    name: "Classic Strip",
    description: "440x1120 - vertical photobooth strip",
    size: { width: 440, height: 1120 },
    layout: "vertical_strip",
  },
  {
    id: "instagram_post_portrait",
    name: "Instagram Post (Portrait)",
    description: "1080x1350 - social feed portrait",
    size: { width: 1080, height: 1350 },
    layout: "portrait_poster",
  },
  {
    id: "instagram_story",
    name: "Instagram Story",
    description: "1080x1920 - full-screen vertical story",
    size: { width: 1080, height: 1920 },
    layout: "story_collage",
  },
];

export interface PhotoStripOptions {
  sessionName?: string;
  date?: Date;
}

// Cache loaded fonts and images across renders
let dreamPlannerFont: FontFace | null = null;
let emberFireFont: FontFace | null = null;
const imageCache = new Map<string, Promise<HTMLImageElement>>();

async function loadDreamPlannerFont(): Promise<void> {
  if (dreamPlannerFont) return;

  try {
    const font = new FontFace("Dream Planner", "url(/fonts/dreamplanner.otf)");
    dreamPlannerFont = await font.load();
    document.fonts.add(dreamPlannerFont);
  } catch (err) {
    console.warn("Failed to load Dream Planner font:", err);
  }
}

async function loadEmberFireFont(): Promise<void> {
  if (emberFireFont) return;

  try {
    const font = new FontFace("Ember Fire", "url(/fonts/ember-fire.otf)");
    emberFireFont = await font.load();
    document.fonts.add(emberFireFont);
  } catch (err) {
    console.warn("Failed to load Ember Fire font:", err);
  }
}

function getPresetById(id: PhotoStripPresetId): PhotoStripPreset {
  const preset = PHOTO_STRIP_PRESETS.find((item) => item.id === id);
  if (!preset) {
    throw new Error(`Unknown photo strip preset: ${id}`);
  }
  return preset;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split("\n");
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.split(" ");
    let currentLine = "";

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const width = ctx.measureText(testLine).width;

      if (width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }

    if (currentLine) {
      lines.push(currentLine);
    }
  }

  return lines;
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const imgAspect = img.width / img.height;
  const targetAspect = width / height;

  let sourceWidth = img.width;
  let sourceHeight = img.height;
  let sourceX = 0;
  let sourceY = 0;

  if (imgAspect > targetAspect) {
    sourceWidth = img.height * targetAspect;
    sourceX = (img.width - sourceWidth) / 2;
  } else {
    sourceHeight = img.width / targetAspect;
    sourceY = (img.height - sourceHeight) / 2;
  }

  ctx.save();
  roundRect(ctx, x, y, width, height, radius);
  ctx.clip();
  ctx.drawImage(
    img,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    x,
    y,
    width,
    height
  );
  ctx.restore();
}

function drawBaseBackground(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  pattern: HTMLImageElement | null,
  cloud: HTMLImageElement | null
) {
  ctx.fillStyle = "#68b5ef";
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  if (pattern) {
    const p = ctx.createPattern(pattern, "repeat");
    if (p) {
      ctx.fillStyle = p;
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    }
  }

  if (cloud) {
    const cloudAspect = cloud.width / cloud.height;
    const cloudWidth = canvasWidth * 2;
    const cloudHeight = cloudWidth / cloudAspect;
    const cloudX = -(cloudWidth - canvasWidth) / 2;
    const cloudY = canvasHeight - cloudHeight;
    ctx.drawImage(cloud, cloudX, cloudY, cloudWidth, cloudHeight);
  }
}

function drawGrassOverlay(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  grass: HTMLImageElement | null
) {
  if (grass) {
    const grassAspect = grass.width / grass.height;
    const grassWidth = canvasWidth * 1.3;
    const grassHeight = grassWidth / grassAspect;
    const grassX = -(grassWidth - canvasWidth) / 2;
    const grassY = canvasHeight - grassHeight;
    ctx.drawImage(grass, grassX, grassY, grassWidth, grassHeight);
  }
}

function drawBrandHeader(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  sessionName: string | undefined
): { bottomY: number } {
  const base = Math.min(canvasWidth, canvasHeight);
  const paddingX = canvasWidth * 0.05;
  const paddingTop = canvasHeight * 0.03;
  const fontSize = Math.max(40, Math.round(base * 0.09));

  const title = sessionName
    ? `Campfire\n${sessionName}`.toUpperCase()
    : "CAMPFIRE";

  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `${fontSize}px "Dream Planner", Georgia, serif`;
  ctx.shadowColor = "rgba(0, 0, 0, 0.30)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;

  const lines = wrapText(ctx, title, canvasWidth - paddingX * 2);
  const lineHeight = fontSize * 0.9;
  lines.forEach((line, index) => {
    ctx.fillText(line, paddingX, paddingTop + index * lineHeight);
  });
  ctx.restore();

  return {
    bottomY: paddingTop + lines.length * lineHeight + canvasHeight * 0.025,
  };
}

function drawBrandFooter(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  date: Date | undefined
): { topY: number } {
  const base = Math.min(canvasWidth, canvasHeight);
  const fontSize = Math.max(18, Math.round(base * 0.03));
  const paddingX = canvasWidth * 0.05;
  const footerHeight = fontSize * 2.4;
  const footerY = canvasHeight - footerHeight / 2;

  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "middle";
  ctx.font = `${fontSize}px "Ember Fire", sans-serif`;
  ctx.shadowColor = "rgba(0, 0, 0, 0.30)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;

  ctx.textAlign = "left";
  ctx.fillText("campfire.hackclub.com", paddingX, footerY);

  ctx.textAlign = "right";
  const dateText = (date || new Date()).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  ctx.fillText(dateText, canvasWidth - paddingX, footerY);
  ctx.restore();

  return {
    topY: canvasHeight - footerHeight,
  };
}

function drawFishDecorations(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  topBound: number,
  fish1: HTMLImageElement | null,
  fish2: HTMLImageElement | null
) {
  if (!fish1 || !fish2) return;

  const fishScale = Math.min(canvasWidth, canvasHeight) * 0.28;

  const fish2Width = fishScale;
  const fish2Height = (fish2.height / fish2.width) * fish2Width;
  const fish2X = canvasWidth * 0.74;
  const fish2Y = topBound + canvasHeight * 0.02;
  ctx.drawImage(fish2, fish2X, fish2Y, fish2Width, fish2Height);

  const fish1Width = fishScale;
  const fish1Height = (fish1.height / fish1.width) * fish1Width;
  const fish1X = canvasWidth * 0.04;
  const fish1Y = topBound + canvasHeight * 0.28;

  ctx.save();
  ctx.translate(fish1X + fish1Width / 2, fish1Y + fish1Height / 2);
  ctx.scale(-1, 1);
  ctx.drawImage(fish1, -fish1Width / 2, -fish1Height / 2, fish1Width, fish1Height);
  ctx.restore();
}

function drawLayout(
  ctx: CanvasRenderingContext2D,
  preset: PhotoStripPreset,
  images: HTMLImageElement[],
  photoAreaTop: number,
  photoAreaBottom: number
) {
  const { width, height } = preset.size;
  const radius = Math.max(12, Math.round(width * 0.03));
  const contentPadding = width * 0.045;
  const areaHeight = photoAreaBottom - photoAreaTop;

  switch (preset.layout) {
    case "vertical_strip": {
      const gap = Math.max(16, Math.round(width * 0.035));
      const photoHeight = (areaHeight - gap * 2) / 3;
      const photoWidth = width - contentPadding * 2;

      images.forEach((img, index) => {
        const y = photoAreaTop + index * (photoHeight + gap);
        drawImageCover(ctx, img, contentPadding, y, photoWidth, photoHeight, radius);
      });
      return;
    }

    case "portrait_poster": {
      const gap = Math.max(18, Math.round(width * 0.03));
      const bigHeight = areaHeight * 0.62;
      const smallHeight = areaHeight - bigHeight - gap;
      const smallWidth = (width - contentPadding * 2 - gap) / 2;

      drawImageCover(
        ctx,
        images[0],
        contentPadding,
        photoAreaTop,
        width - contentPadding * 2,
        bigHeight,
        radius
      );
      drawImageCover(
        ctx,
        images[1],
        contentPadding,
        photoAreaTop + bigHeight + gap,
        smallWidth,
        smallHeight,
        radius
      );
      drawImageCover(
        ctx,
        images[2],
        contentPadding + smallWidth + gap,
        photoAreaTop + bigHeight + gap,
        smallWidth,
        smallHeight,
        radius
      );
      return;
    }

    case "story_collage": {
      const cardWidth = width * 0.58;
      const cardHeight = areaHeight * 0.36;
      const topY = photoAreaTop + areaHeight * 0.03;
      const middleY = photoAreaTop + areaHeight * 0.34;
      const bottomY = photoAreaTop + areaHeight * 0.62;

      drawImageCover(ctx, images[0], width * 0.12, topY, cardWidth, cardHeight, radius);
      drawImageCover(ctx, images[1], width * 0.30, middleY, cardWidth, cardHeight, radius);
      drawImageCover(ctx, images[2], width * 0.08, bottomY, cardWidth, cardHeight, radius);
      return;
    }

    default:
      return;
  }
}

export async function generatePhotoStrip(
  photoUrls: string[],
  options: PhotoStripOptions = {}
): Promise<string> {
  return generatePhotoStripWithPreset(photoUrls, "classic_strip", options);
}

export async function generatePhotoStripWithPreset(
  photoUrls: string[],
  presetId: PhotoStripPresetId,
  options: PhotoStripOptions = {}
): Promise<string> {
  if (photoUrls.length !== 3) {
    throw new Error("Photo strip requires exactly 3 photos");
  }

  const preset = getPresetById(presetId);

  await Promise.all([loadDreamPlannerFont(), loadEmberFireFont()]);

  const [photos, pattern, cloud, grass, fish1, fish2] = await Promise.all([
    Promise.all(photoUrls.map((url) => loadImage(url))),
    loadImageSafe("/sky-shine.webp"),
    loadImageSafe("/cloud-2.png"),
    loadImageSafe("/landing-grass.webp"),
    loadImageSafe("/fish-1.webp"),
    loadImageSafe("/fish-2.webp"),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = preset.size.width;
  canvas.height = preset.size.height;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Failed to get canvas context");
  }

  drawBaseBackground(ctx, canvas.width, canvas.height, pattern, cloud);

  const headerMetrics = drawBrandHeader(
    ctx,
    canvas.width,
    canvas.height,
    options.sessionName
  );
  const footerMetrics = drawBrandFooter(ctx, canvas.width, canvas.height, options.date);

  drawLayout(
    ctx,
    preset,
    photos,
    headerMetrics.bottomY,
    footerMetrics.topY - canvas.height * 0.02
  );
  drawGrassOverlay(ctx, canvas.width, canvas.height, grass);
  drawBrandHeader(ctx, canvas.width, canvas.height, options.sessionName);
  drawBrandFooter(ctx, canvas.width, canvas.height, options.date);

  drawFishDecorations(ctx, canvas.width, canvas.height, headerMetrics.bottomY, fish1, fish2);

  return canvas.toDataURL("image/jpeg", DEFAULT_QUALITY);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.arcTo(x + width, y, x + width, y + r, r);
  ctx.lineTo(x + width, y + height - r);
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
  ctx.lineTo(x + r, y + height);
  ctx.arcTo(x, y + height, x, y + height - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function loadImage(url: string): Promise<HTMLImageElement> {
  if (imageCache.has(url)) {
    return imageCache.get(url)!;
  }

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });

  imageCache.set(url, promise);
  return promise;
}

async function loadImageSafe(url: string): Promise<HTMLImageElement | null> {
  try {
    return await loadImage(url);
  } catch (err) {
    console.warn(`Failed to load image: ${url}`, err);
    return null;
  }
}

/**
 * Downloads a generated image with a given filename.
 */
export function downloadPhotoStrip(
  dataUrl: string,
  filename: string = "photobooth-strip.jpg"
) {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
