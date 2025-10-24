export interface ThumbnailOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  format?: 'jpeg' | 'png' | 'webp';
}

export interface GeneratedThumbnail {
  dataUrl: string;
  width: number;
  height: number;
  size: number;
}

class ThumbnailGenerator {
  private readonly DEFAULT_MAX_WIDTH = 300;
  private readonly DEFAULT_MAX_HEIGHT = 300;
  private readonly DEFAULT_QUALITY = 0.8;

  /**
   * Generate thumbnail for image file
   */
  async generateImageThumbnail(
    file: File,
    options: ThumbnailOptions = {}
  ): Promise<GeneratedThumbnail> {
    const {
      maxWidth = this.DEFAULT_MAX_WIDTH,
      maxHeight = this.DEFAULT_MAX_HEIGHT,
      quality = this.DEFAULT_QUALITY,
      format = 'jpeg'
    } = options;

    return new Promise((resolve, reject) => {
      const img = new Image();
      
      img.onload = () => {
        try {
          // Calculate thumbnail dimensions
          const { width, height } = this.calculateThumbnailDimensions(
            img.naturalWidth,
            img.naturalHeight,
            maxWidth,
            maxHeight
          );

          // Create canvas
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Could not get canvas context'));
            return;
          }

          // Enable image smoothing for better quality
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';

          // Draw image onto canvas
          ctx.drawImage(img, 0, 0, width, height);

          // Convert to data URL
          const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
          const dataUrl = canvas.toDataURL(mimeType, quality);
          
          // Calculate size
          const base64Data = dataUrl.split(',')[1];
          const size = Math.ceil(base64Data.length * 0.75); // Approximate bytes

          resolve({
            dataUrl,
            width,
            height,
            size
          });

          // Cleanup
          URL.revokeObjectURL(img.src);
        } catch (error) {
          reject(new Error(`Failed to generate thumbnail: ${error}`));
        }
      };

      img.onerror = () => {
        reject(new Error('Failed to load image for thumbnail generation'));
      };

      // Load image
      img.src = URL.createObjectURL(file);
    });
  }

  /**
   * Generate thumbnail for video file
   */
  async generateVideoThumbnail(
    file: File,
    options: ThumbnailOptions = {}
  ): Promise<GeneratedThumbnail> {
    const {
      maxWidth = this.DEFAULT_MAX_WIDTH,
      maxHeight = this.DEFAULT_MAX_HEIGHT,
      quality = this.DEFAULT_QUALITY,
      format = 'jpeg'
    } = options;

    return new Promise((resolve, reject) => {
      const video = document.createElement('video');
      
      video.onloadedmetadata = () => {
        // Seek to 10% of video duration for thumbnail
        const seekTime = Math.min(video.duration * 0.1, 10); // Max 10 seconds
        video.currentTime = seekTime;
      };

      video.onseeked = () => {
        try {
          // Calculate thumbnail dimensions
          const { width, height } = this.calculateThumbnailDimensions(
            video.videoWidth,
            video.videoHeight,
            maxWidth,
            maxHeight
          );

          // Create canvas
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Could not get canvas context'));
            return;
          }

          // Enable image smoothing
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';

          // Draw video frame onto canvas
          ctx.drawImage(video, 0, 0, width, height);

          // Convert to data URL
          const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
          const dataUrl = canvas.toDataURL(mimeType, quality);
          
          // Calculate size
          const base64Data = dataUrl.split(',')[1];
          const size = Math.ceil(base64Data.length * 0.75);

          resolve({
            dataUrl,
            width,
            height,
            size
          });

          // Cleanup
          URL.revokeObjectURL(video.src);
        } catch (error) {
          reject(new Error(`Failed to generate video thumbnail: ${error}`));
        }
      };

      video.onerror = () => {
        reject(new Error('Failed to load video for thumbnail generation'));
      };

      // Configure video element
      video.muted = true;
      video.preload = 'metadata';
      video.src = URL.createObjectURL(file);
    });
  }

  /**
   * Generate file icon thumbnail for non-media files
   */
  async generateFileIconThumbnail(
    filename: string,
    mimeType: string,
    options: ThumbnailOptions = {}
  ): Promise<GeneratedThumbnail> {
    const {
      maxWidth = this.DEFAULT_MAX_WIDTH,
      maxHeight = this.DEFAULT_MAX_HEIGHT
    } = options;

    return new Promise((resolve) => {
      // Create canvas
      const canvas = document.createElement('canvas');
      canvas.width = maxWidth;
      canvas.height = maxHeight;
      
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not get canvas context');
      }

      // Background
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(0, 0, maxWidth, maxHeight);

      // File icon background
      const iconSize = Math.min(maxWidth, maxHeight) * 0.6;
      const x = (maxWidth - iconSize) / 2;
      const y = (maxHeight - iconSize) / 2;

      // Get file type color
      const color = this.getFileTypeColor(mimeType);
      ctx.fillStyle = color;
      ctx.roundRect(x, y, iconSize, iconSize, 8);
      ctx.fill();

      // File extension
      const extension = this.getFileExtension(filename, mimeType);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.max(12, iconSize * 0.15)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(extension.toUpperCase(), maxWidth / 2, maxHeight / 2);

      // Convert to data URL
      const dataUrl = canvas.toDataURL('image/png', 0.9);
      
      // Calculate size
      const base64Data = dataUrl.split(',')[1];
      const size = Math.ceil(base64Data.length * 0.75);

      resolve({
        dataUrl,
        width: maxWidth,
        height: maxHeight,
        size
      });
    });
  }

  /**
   * Calculate optimal thumbnail dimensions maintaining aspect ratio
   */
  private calculateThumbnailDimensions(
    originalWidth: number,
    originalHeight: number,
    maxWidth: number,
    maxHeight: number
  ): { width: number; height: number } {
    const aspectRatio = originalWidth / originalHeight;
    
    let width = maxWidth;
    let height = maxWidth / aspectRatio;
    
    if (height > maxHeight) {
      height = maxHeight;
      width = maxHeight * aspectRatio;
    }
    
    // Ensure dimensions are integers
    return {
      width: Math.round(width),
      height: Math.round(height)
    };
  }

  /**
   * Get color based on file type
   */
  private getFileTypeColor(mimeType: string): string {
    if (mimeType.startsWith('image/')) return '#10b981'; // Green
    if (mimeType.startsWith('video/')) return '#3b82f6'; // Blue  
    if (mimeType.startsWith('audio/')) return '#8b5cf6'; // Purple
    if (mimeType.includes('pdf')) return '#ef4444'; // Red
    if (mimeType.includes('text/') || mimeType.includes('document')) return '#f59e0b'; // Yellow
    if (mimeType.includes('spreadsheet') || mimeType.includes('excel')) return '#22c55e'; // Light green
    if (mimeType.includes('presentation') || mimeType.includes('powerpoint')) return '#f97316'; // Orange
    if (mimeType.includes('zip') || mimeType.includes('archive')) return '#64748b'; // Gray
    
    return '#6b7280'; // Default gray
  }

  /**
   * Get file extension from filename or mime type
   */
  private getFileExtension(filename: string, mimeType: string): string {
    // Try to get from filename first
    const filenameExt = filename.split('.').pop()?.toLowerCase();
    if (filenameExt && filenameExt !== filename.toLowerCase()) {
      return filenameExt;
    }

    // Fallback to mime type mapping
    const mimeMap: Record<string, string> = {
      'application/pdf': 'pdf',
      'application/msword': 'doc',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
      'application/vnd.ms-excel': 'xls',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
      'application/vnd.ms-powerpoint': 'ppt',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
      'application/zip': 'zip',
      'application/x-zip-compressed': 'zip',
      'text/plain': 'txt',
      'text/html': 'html',
      'text/css': 'css',
      'application/javascript': 'js',
      'application/json': 'json'
    };

    return mimeMap[mimeType] || 'file';
  }

  /**
   * Check if file type supports thumbnail generation
   */
  canGenerateThumbnail(mimeType: string): boolean {
    return (
      mimeType.startsWith('image/') ||
      mimeType.startsWith('video/') ||
      true // We can generate icon thumbnails for any file
    );
  }

  /**
   * Generate thumbnail based on file type
   */
  async generateThumbnail(
    file: File,
    options: ThumbnailOptions = {}
  ): Promise<GeneratedThumbnail> {
    try {
      if (file.type.startsWith('image/')) {
        return await this.generateImageThumbnail(file, options);
      } else if (file.type.startsWith('video/')) {
        return await this.generateVideoThumbnail(file, options);
      } else {
        return await this.generateFileIconThumbnail(file.name, file.type, options);
      }
    } catch (error) {
      console.error('Thumbnail generation failed, falling back to file icon:', error);
      // Fallback to file icon if other methods fail
      return await this.generateFileIconThumbnail(file.name, file.type, options);
    }
  }
}

export const thumbnailGenerator = new ThumbnailGenerator();