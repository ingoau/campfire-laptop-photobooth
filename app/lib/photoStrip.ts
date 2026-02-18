/**
 * Generates a classic photobooth strip from 3 photos
 * Creates a vertical strip with rounded images, background pattern, and event branding
 */

const PHOTO_WIDTH = 400; // Width of each photo in the strip
const BORDER = 20; // Border around and between photos
const PADDING = 10; // Padding for text
const HEADER_FONT_SIZE = 48;
const FOOTER_FONT_SIZE = 18;
const LINE_HEIGHT = 0.9; // Multiplier for line spacing
const STRIP_WIDTH = PHOTO_WIDTH + BORDER * 2;
const STRIP_HEIGHT = 1120; // Fixed height for the strip (slightly shorter)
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

/**
 * Helper function to wrap text and return array of lines
 */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  // First split by explicit newlines
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  // Then wrap each paragraph
  for (const paragraph of paragraphs) {
    const words = paragraph.split(' ');
    let currentLine = '';

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const metrics = ctx.measureText(testLine);
      
      if (metrics.width > maxWidth && currentLine) {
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

  // Create a temporary canvas to measure text
  const tempCanvas = document.createElement("canvas");
  const tempCtx = tempCanvas.getContext("2d");
  if (!tempCtx) {
    throw new Error("Failed to get canvas context");
  }

  // Measure header text height
  const headerText = options.sessionName 
    ? `Campfire\n${options.sessionName}`.toUpperCase()
    : "CAMPFIRE";
  
  tempCtx.font = `${HEADER_FONT_SIZE}px "Dream Planner", Georgia, serif`;
  const headerLines = wrapText(tempCtx, headerText, PHOTO_WIDTH);
  const headerHeight = PADDING + (headerLines.length * HEADER_FONT_SIZE * LINE_HEIGHT);

  // Measure footer text height
  tempCtx.font = `${FOOTER_FONT_SIZE}px "Ember Fire", sans-serif`;
  const footerHeight = PADDING * 2 + (FOOTER_FONT_SIZE * LINE_HEIGHT);

  // Calculate photo height based on available space
  // STRIP_HEIGHT is fixed, so we calculate how much space is left for photos
  // 0.65 border after header, full borders between photos (2), full border at bottom
  const availablePhotoSpace = STRIP_HEIGHT - headerHeight - footerHeight - (BORDER * 3.65);
  const PHOTO_HEIGHT = availablePhotoSpace / 3;

  // Create the actual canvas for the photo strip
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

  // Draw cloud image at the bottom
  try {
    const cloudImage = await loadImage("/cloud-2.png");
    // Position cloud at bottom, scaled to 2x the strip width
    const cloudAspect = cloudImage.width / cloudImage.height;
    const cloudWidth = STRIP_WIDTH * 2;
    const cloudHeight = cloudWidth / cloudAspect;
    const cloudY = STRIP_HEIGHT - cloudHeight;
    const cloudX = -(cloudWidth - STRIP_WIDTH) / 2; // Center horizontally
    
    ctx.drawImage(cloudImage, cloudX, cloudY, cloudWidth, cloudHeight);
  } catch (err) {
    console.warn("Failed to load cloud image:", err);
  }

  // Load all photos
  const images = await Promise.all(
    photoUrls.map((url) => loadImage(url))
  );

  // Draw each photo onto the strip with rounded corners
  images.forEach((img, index) => {
    const y = headerHeight + BORDER * 0.65 + index * (PHOTO_HEIGHT + BORDER);
    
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

  // Draw grass image over the cloud and photos, bottom aligned
  try {
    const grassImage = await loadImage("/landing-grass.webp");
    // Position grass at bottom, scaled up 1.3x for taller grass
    const grassAspect = grassImage.width / grassImage.height;
    const grassWidth = STRIP_WIDTH * 1.3;
    const grassHeight = grassWidth / grassAspect;
    const grassY = STRIP_HEIGHT - grassHeight;
    const grassX = -(grassWidth - STRIP_WIDTH) / 2; // Center horizontally
    
    ctx.drawImage(grassImage, grassX, grassY, grassWidth, grassHeight);
  } catch (err) {
    console.warn("Failed to load grass image:", err);
  }

  // Draw fish characters over the photos
  try {
    const fish1 = await loadImage("/fish-1.webp");
    const fish2 = await loadImage("/fish-2.webp");
    
    const fishScale = 0.25; // Scale fish to 25% of strip width (increased from 15%)
    
    // Fish 2 - positioned on upper right
    const fish2Width = STRIP_WIDTH * fishScale;
    const fish2Height = (fish2.height / fish2.width) * fish2Width;
    const fish2X = STRIP_WIDTH * 0.8 - fish2Width * 0.3; // Further right
    const fish2Y = headerHeight + BORDER * 0.5; // Near top of first photo
    ctx.drawImage(fish2, fish2X, fish2Y, fish2Width, fish2Height);
    
    // Fish 1 - positioned on left, overlapping second photo, flipped horizontally
    const fish1Width = STRIP_WIDTH * fishScale;
    const fish1Height = (fish1.height / fish1.width) * fish1Width;
    const fish1X = STRIP_WIDTH * 0.05; // Further left (5% from left edge)
    const fish1Y = headerHeight + BORDER + PHOTO_HEIGHT + BORDER * 0.5; // Overlapping second photo
    
    // Save context, flip horizontally, draw, then restore
    ctx.save();
    ctx.translate(fish1X + fish1Width / 2, fish1Y + fish1Height / 2); // Move to center of fish
    ctx.scale(-1, 1); // Flip horizontally
    ctx.drawImage(fish1, -fish1Width / 2, -fish1Height / 2, fish1Width, fish1Height);
    ctx.restore();
  } catch (err) {
    console.warn("Failed to load fish images:", err);
  }

  // Draw header text: "Campfire" + Event Name with wrapping
  console.log("Drawing header text:", headerText);
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `${HEADER_FONT_SIZE}px "Dream Planner", Georgia, serif`;
  ctx.shadowColor = "rgba(0, 0, 0, 0.3)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  
  // Draw each line of wrapped text
  headerLines.forEach((line, index) => {
    const y = PADDING + (index * HEADER_FONT_SIZE * LINE_HEIGHT);
    ctx.fillText(line, BORDER, y);
  });
  ctx.restore();

  // Draw footer text: Date (right aligned) and URL (left aligned)
  // Always draw footer - if no date provided, use current date
  const dateToShow = options.date || new Date();
  
  console.log("Drawing footer text:", dateToShow);
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "middle";
  ctx.font = `${FOOTER_FONT_SIZE}px "Ember Fire", sans-serif`;
  ctx.shadowColor = "rgba(0, 0, 0, 0.3)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 1;
  
  const footerY = STRIP_HEIGHT - footerHeight / 2;
  
  // Right-aligned date
  ctx.textAlign = "right";
  const dateStr = dateToShow.toLocaleDateString('en-US', { 
    month: 'long', 
    day: 'numeric', 
    year: 'numeric' 
  });
  ctx.fillText(dateStr, STRIP_WIDTH - BORDER, footerY);
  
  // Left-aligned URL
  ctx.textAlign = "left";
  ctx.fillText("campfire.hackclub.com", BORDER, footerY);
  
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
