import { pipeline, env } from '@huggingface/transformers';

// Configure transformers.js to always download models
env.allowLocalModels = false;
env.useBrowserCache = false;

const MAX_IMAGE_DIMENSION = 1024;

interface BackgroundRemovalOptions {
  maxDimension?: number;
  quality?: number;
  outputFormat?: 'png' | 'webp';
}

interface ImageEditOptions {
  resize?: { width: number; height: number };
  quality?: number;
  format?: 'jpeg' | 'png' | 'webp';
  filters?: {
    brightness?: number;
    contrast?: number;
    saturation?: number;
    blur?: number;
    sharpen?: boolean;
  };
}

function resizeImageIfNeeded(
  canvas: HTMLCanvasElement, 
  ctx: CanvasRenderingContext2D, 
  image: HTMLImageElement,
  maxDimension: number = MAX_IMAGE_DIMENSION
) {
  let width = image.naturalWidth;
  let height = image.naturalHeight;

  if (width > maxDimension || height > maxDimension) {
    if (width > height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }

    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(image, 0, 0, width, height);
    return true;
  }

  canvas.width = width;
  canvas.height = height;
  ctx.drawImage(image, 0, 0);
  return false;
}

export const loadImage = (file: Blob): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
};

export const removeBackground = async (
  imageElement: HTMLImageElement, 
  options: BackgroundRemovalOptions = {}
): Promise<Blob> => {
  try {
    console.log('Starting background removal process...');
    const segmenter = await pipeline(
      'image-segmentation', 
      'Xenova/segformer-b0-finetuned-ade-512-512',
      { device: 'webgpu' }
    );
    
    // Convert HTMLImageElement to canvas
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    
    if (!ctx) throw new Error('Could not get canvas context');
    
    // Resize image if needed and draw it to canvas
    const maxDimension = options.maxDimension || MAX_IMAGE_DIMENSION;
    const wasResized = resizeImageIfNeeded(canvas, ctx, imageElement, maxDimension);
    console.log(`Image ${wasResized ? 'was' : 'was not'} resized. Final dimensions: ${canvas.width}x${canvas.height}`);
    
    // Get image data as base64
    const imageData = canvas.toDataURL('image/jpeg', 0.8);
    console.log('Image converted to base64');
    
    // Process the image with the segmentation model
    console.log('Processing with segmentation model...');
    const result = await segmenter(imageData);
    
    console.log('Segmentation result:', result);
    
    if (!result || !Array.isArray(result) || result.length === 0 || !result[0].mask) {
      throw new Error('Invalid segmentation result');
    }
    
    // Create a new canvas for the masked image
    const outputCanvas = document.createElement('canvas');
    outputCanvas.width = canvas.width;
    outputCanvas.height = canvas.height;
    const outputCtx = outputCanvas.getContext('2d');
    
    if (!outputCtx) throw new Error('Could not get output canvas context');
    
    // Draw original image
    outputCtx.drawImage(canvas, 0, 0);
    
    // Apply the mask
    const outputImageData = outputCtx.getImageData(
      0, 0,
      outputCanvas.width,
      outputCanvas.height
    );
    const data = outputImageData.data;
    
    // Apply inverted mask to alpha channel
    for (let i = 0; i < result[0].mask.data.length; i++) {
      // Invert the mask value (1 - value) to keep the subject instead of the background
      const alpha = Math.round((1 - result[0].mask.data[i]) * 255);
      data[i * 4 + 3] = alpha;
    }
    
    outputCtx.putImageData(outputImageData, 0, 0);
    console.log('Mask applied successfully');
    
    // Convert canvas to blob
    return new Promise((resolve, reject) => {
      outputCanvas.toBlob(
        (blob) => {
          if (blob) {
            console.log('Successfully created final blob');
            resolve(blob);
          } else {
            reject(new Error('Failed to create blob'));
          }
        },
        options.outputFormat === 'webp' ? 'image/webp' : 'image/png',
        options.quality || 1.0
      );
    });
  } catch (error) {
    console.error('Error removing background:', error);
    throw error;
  }
};

export const processImage = async (
  imageElement: HTMLImageElement,
  options: ImageEditOptions = {}
): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      
      if (!ctx) {
        reject(new Error('Could not get canvas context'));
        return;
      }

      // Set canvas dimensions
      const targetWidth = options.resize?.width || imageElement.naturalWidth;
      const targetHeight = options.resize?.height || imageElement.naturalHeight;
      
      canvas.width = targetWidth;
      canvas.height = targetHeight;

      // Apply filters if specified
      if (options.filters) {
        const filters = [];
        
        if (options.filters.brightness !== undefined) {
          filters.push(`brightness(${options.filters.brightness}%)`);
        }
        if (options.filters.contrast !== undefined) {
          filters.push(`contrast(${options.filters.contrast}%)`);
        }
        if (options.filters.saturation !== undefined) {
          filters.push(`saturate(${options.filters.saturation}%)`);
        }
        if (options.filters.blur !== undefined) {
          filters.push(`blur(${options.filters.blur}px)`);
        }
        
        ctx.filter = filters.join(' ');
      }

      // Draw the image
      ctx.drawImage(imageElement, 0, 0, targetWidth, targetHeight);

      // Apply sharpening if requested
      if (options.filters?.sharpen) {
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const sharpened = applySharpenFilter(imageData);
        ctx.putImageData(sharpened, 0, 0);
      }

      // Convert to blob
      const outputFormat = options.format || 'jpeg';
      const mimeType = outputFormat === 'jpeg' ? 'image/jpeg' : 
                       outputFormat === 'png' ? 'image/png' : 'image/webp';
      
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error('Failed to create processed image blob'));
          }
        },
        mimeType,
        options.quality || 0.9
      );
    } catch (error) {
      reject(error);
    }
  });
};

function applySharpenFilter(imageData: ImageData): ImageData {
  const data = imageData.data;
  const width = imageData.width;
  const height = imageData.height;
  const output = new ImageData(width, height);
  
  // Sharpening kernel
  const kernel = [
    0, -1, 0,
    -1, 5, -1,
    0, -1, 0
  ];
  
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      for (let c = 0; c < 3; c++) { // RGB channels only
        let sum = 0;
        
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const pos = ((y + ky) * width + (x + kx)) * 4 + c;
            const kernelPos = (ky + 1) * 3 + (kx + 1);
            sum += data[pos] * kernel[kernelPos];
          }
        }
        
        const outputPos = (y * width + x) * 4 + c;
        output.data[outputPos] = Math.max(0, Math.min(255, sum));
      }
      
      // Copy alpha channel
      const alphaPos = (y * width + x) * 4 + 3;
      output.data[alphaPos] = data[alphaPos];
    }
  }
  
  return output;
}

export const convertImageFormat = async (
  imageFile: File,
  targetFormat: 'jpeg' | 'png' | 'webp',
  quality: number = 0.9
): Promise<Blob> => {
  const image = await loadImage(imageFile);
  return processImage(image, {
    format: targetFormat,
    quality
  });
};

export const resizeImage = async (
  imageFile: File,
  maxWidth: number,
  maxHeight: number,
  quality: number = 0.9
): Promise<Blob> => {
  const image = await loadImage(imageFile);
  
  // Calculate new dimensions maintaining aspect ratio
  let { width, height } = image;
  
  if (width > maxWidth || height > maxHeight) {
    const ratio = Math.min(maxWidth / width, maxHeight / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }
  
  return processImage(image, {
    resize: { width, height },
    quality
  });
};

export const compressImage = async (
  imageFile: File,
  targetSizeKB: number,
  maxIterations: number = 10
): Promise<Blob> => {
  const image = await loadImage(imageFile);
  let quality = 0.9;
  let iteration = 0;
  
  while (iteration < maxIterations) {
    const compressed = await processImage(image, { quality });
    
    if (compressed.size <= targetSizeKB * 1024 || quality <= 0.1) {
      return compressed;
    }
    
    quality *= 0.8; // Reduce quality by 20% each iteration
    iteration++;
  }
  
  // If we couldn't reach target size, return the best we got
  return processImage(image, { quality: 0.1 });
};
