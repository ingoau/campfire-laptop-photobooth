/**
 * Generates a classic photobooth strip from 3 photos
 * Creates a vertical strip with white borders similar to traditional photobooths
 */

const PHOTO_WIDTH = 400; // Width of each photo in the strip
const PHOTO_HEIGHT = 300; // Height of each photo in the strip
const BORDER = 20; // White border around and between photos
const STRIP_WIDTH = PHOTO_WIDTH + BORDER * 2;
const STRIP_HEIGHT = PHOTO_HEIGHT * 3 + BORDER * 4;

export async function generatePhotoStrip(photoUrls: string[]): Promise<string> {
  if (photoUrls.length !== 3) {
    throw new Error("Photo strip requires exactly 3 photos");
  }

  // Create a canvas for the photo strip
  const canvas = document.createElement("canvas");
  canvas.width = STRIP_WIDTH;
  canvas.height = STRIP_HEIGHT;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Failed to get canvas context");
  }

  // Fill background with white
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, STRIP_WIDTH, STRIP_HEIGHT);

  // Load all images
  const images = await Promise.all(
    photoUrls.map((url) => loadImage(url))
  );

  // Draw each photo onto the strip
  images.forEach((img, index) => {
    const y = BORDER + index * (PHOTO_HEIGHT + BORDER);
    
    // Calculate dimensions to maintain aspect ratio and cover the space
    const imgAspect = img.width / img.height;
    const targetAspect = PHOTO_WIDTH / PHOTO_HEIGHT;
    
    let drawWidth = img.width;
    let drawHeight = img.height;
    let offsetX = 0;
    let offsetY = 0;

    if (imgAspect > targetAspect) {
      // Image is wider, crop sides
      drawHeight = img.height;
      drawWidth = img.height * targetAspect;
      offsetX = (img.width - drawWidth) / 2;
    } else {
      // Image is taller, crop top/bottom
      drawWidth = img.width;
      drawHeight = img.width / targetAspect;
      offsetY = (img.height - drawHeight) / 2;
    }

    ctx.drawImage(
      img,
      offsetX,
      offsetY,
      drawWidth,
      drawHeight,
      BORDER,
      y,
      PHOTO_WIDTH,
      PHOTO_HEIGHT
    );
  });

  // Convert canvas to data URL
  return canvas.toDataURL("image/jpeg", 0.95);
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous"; // Enable CORS for external images
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

/**
 * Downloads the photo strip with a given filename
 */
export function downloadPhotoStrip(dataUrl: string, filename: string = "photobooth-strip.jpg") {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
