/**
 * Generates a classic photobooth strip from 3 photos
 * Creates a vertical strip with rounded images, background pattern, and event branding
 */

const PHOTO_WIDTH = 400; // Width of each photo in the strip
const PHOTO_HEIGHT = 300; // Height of each photo in the strip
const BORDER = 20; // Border around and between photos
const HEADER_HEIGHT = 80; // Space for "Campfire + Event Name"
const FOOTER_HEIGHT = 50; // Space for date
const STRIP_WIDTH = PHOTO_WIDTH + BORDER * 2;
const STRIP_HEIGHT = PHOTO_HEIGHT * 3 + BORDER * 4 + HEADER_HEIGHT + FOOTER_HEIGHT;
const CORNER_RADIUS = 20; // Radius for rounded corners

export interface PhotoStripOptions {
  sessionName?: string;
  date?: Date;
}

// Cache for loaded fonts
let dreamPlannerFont: FontFace | null = null;
let emberFireFont: FontFace | null = null;

async function loadDreamPlannerFont(): Promise<void> {
  if (dreamPlannerFont) return;
  
  try {
    const font = new FontFace(
      'Dream Planner',
      'url(/fonts/dreamplanner.otf)'
    );
    dreamPlannerFont = await font.load();
    document.fonts.add(dreamPlannerFont);
  } catch (err) {
    console.warn("Failed to load Dream Planner font:", err);
  }
}

async function loadEmberFireFont(): Promise<void> {
  if (emberFireFont) return;
  
  try {
    const font = new FontFace(
      'Ember Fire',
      'url(/fonts/ember-fire.otf)'
    );
    emberFireFont = await font.load();
    document.fonts.add(emberFireFont);
  } catch (err) {
    console.warn("Failed to load Ember Fire font:", err);
  }
}

export async function generatePhotoStrip(
  photoUrls: string[], 
  options: PhotoStripOptions = {}
): Promise<string> {
  if (photoUrls.length !== 3) {
    throw new Error("Photo strip requires exactly 3 photos");
  }

  console.log("Generating photo strip with options:", options);

  // Load the fonts
  await loadDreamPlannerFont();
  await loadEmberFireFont();

  // Create a canvas for the photo strip
  const canvas = document.createElement("canvas");
  canvas.width = STRIP_WIDTH;
  canvas.height = STRIP_HEIGHT;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Failed to get canvas context");
  }

  // Fill background with Campfire blue
  ctx.fillStyle = "#68b5ef";
  ctx.fillRect(0, 0, STRIP_WIDTH, STRIP_HEIGHT);

  // Load and draw background pattern
  try {
    const bgImage = await loadImage("/sky-shine.webp");
    // Fill the entire canvas with the pattern, tiled if necessary
    const pattern = ctx.createPattern(bgImage, "repeat");
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, STRIP_WIDTH, STRIP_HEIGHT);
    }
  } catch (err) {
    console.warn("Failed to load background pattern, using solid color:", err);
  }

  // Load all photos
  const images = await Promise.all(
    photoUrls.map((url) => loadImage(url))
  );

  // Draw each photo onto the strip with rounded corners
  images.forEach((img, index) => {
    const y = HEADER_HEIGHT + BORDER + index * (PHOTO_HEIGHT + BORDER);
    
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

    // Save context state
    ctx.save();
    
    // Create rounded rectangle clipping path
    ctx.beginPath();
    roundRect(ctx, BORDER, y, PHOTO_WIDTH, PHOTO_HEIGHT, CORNER_RADIUS);
    ctx.clip();

    // Draw image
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

    // Restore context state
    ctx.restore();
  });

  // Draw header text: "Campfire" + Event Name
  // Always draw header - if no session name, just show "Campfire"
  const headerText = options.sessionName 
    ? `Campfire ${options.sessionName}`.toUpperCase()
    : "CAMPFIRE";
  
  console.log("Drawing header text:", headerText);
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  // Try Dream Planner first, fallback to Georgia serif, then sans-serif
  ctx.font = '48px "Dream Planner", Georgia, serif';
  ctx.shadowColor = "rgba(0, 0, 0, 0.3)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  ctx.fillText(headerText, BORDER, HEADER_HEIGHT / 2);
  ctx.restore();

  // Draw footer text: Date (right aligned) and URL (left aligned)
  // Always draw footer - if no date provided, use current date
  const dateToShow = options.date || new Date();
  
  console.log("Drawing footer text:", dateToShow);
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "middle";
  ctx.font = '18px "Ember Fire", sans-serif';
  ctx.shadowColor = "rgba(0, 0, 0, 0.3)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 1;
  
  // Right-aligned date
  ctx.textAlign = "right";
  const dateStr = dateToShow.toLocaleDateString('en-US', { 
    month: 'long', 
    day: 'numeric', 
    year: 'numeric' 
  });
  ctx.fillText(dateStr, STRIP_WIDTH - BORDER, STRIP_HEIGHT - FOOTER_HEIGHT / 2);
  
  // Left-aligned URL
  ctx.textAlign = "left";
  ctx.fillText("campfire.hackclub.com", BORDER, STRIP_HEIGHT - FOOTER_HEIGHT / 2);
  
  ctx.restore();

  // Convert canvas to data URL
  return canvas.toDataURL("image/jpeg", 0.95);
}

/**
 * Helper function to draw a rounded rectangle path
 */
function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.arcTo(x + width, y, x + width, y + radius, radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.arcTo(x + width, y + height, x + width - radius, y + height, radius);
  ctx.lineTo(x + radius, y + height);
  ctx.arcTo(x, y + height, x, y + height - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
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
