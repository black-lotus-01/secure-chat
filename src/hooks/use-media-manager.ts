import { useState, useCallback, useRef } from "react";
import { fileTransferManager } from "@/lib/files/transfer-manager";
import { thumbnailGenerator } from "@/lib/files/thumbnail-generator";

interface MediaFile {
  id: string;
  name: string;
  type: string;
  size: number;
  url: string;
  thumbnailUrl?: string;
  duration?: number;
}

interface UseMediaManagerOptions {
  onDownload?: (file: MediaFile) => void;
  onError?: (error: string) => void;
}

export function useMediaManager(options: UseMediaManagerOptions = {}) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxFiles, setLightboxFiles] = useState<MediaFile[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const fullscreenRef = useRef<HTMLElement>(null);

  const openLightbox = useCallback((files: MediaFile[], initialIndex: number = 0) => {
    setLightboxFiles(files);
    setLightboxIndex(initialIndex);
    setLightboxOpen(true);
  }, []);

  const closeLightbox = useCallback(() => {
    setLightboxOpen(false);
    setLightboxFiles([]);
    setLightboxIndex(0);
    if (isFullscreen) {
      exitFullscreen();
    }
  }, [isFullscreen]);

  const handleFileClick = useCallback((file: MediaFile, index: number, files?: MediaFile[]) => {
    const mediaFiles = files || [file];
    openLightbox(mediaFiles, index);
  }, [openLightbox]);

  const downloadFile = useCallback(async (file: MediaFile) => {
    try {
      if (options.onDownload) {
        options.onDownload(file);
        return;
      }

      // Default download implementation
      const response = await fetch(file.url);
      const blob = await response.blob();
      const downloadUrl = URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = file.name;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      URL.revokeObjectURL(downloadUrl);
    } catch (error) {
      console.error('Failed to download file:', error);
      options.onError?.('Failed to download file');
    }
  }, [options]);

  const copyFileLink = useCallback(async (file: MediaFile) => {
    try {
      await navigator.clipboard.writeText(file.url);
    } catch (error) {
      console.error('Failed to copy link:', error);
      options.onError?.('Failed to copy link to clipboard');
    }
  }, [options]);

  const shareFile = useCallback(async (file: MediaFile) => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: file.name,
          text: `Check out this file: ${file.name}`,
          url: file.url
        });
      } else {
        // Fallback to copying link
        await copyFileLink(file);
      }
    } catch (error) {
      console.error('Failed to share file:', error);
      options.onError?.('Failed to share file');
    }
  }, [copyFileLink, options]);

  const openInNewTab = useCallback((file: MediaFile) => {
    window.open(file.url, '_blank');
  }, []);

  const enterFullscreen = useCallback(async (element?: HTMLElement) => {
    try {
      const targetElement = element || fullscreenRef.current || document.documentElement;
      
      if (targetElement.requestFullscreen) {
        await targetElement.requestFullscreen();
      } else if ((targetElement as any).webkitRequestFullscreen) {
        await (targetElement as any).webkitRequestFullscreen();
      } else if ((targetElement as any).msRequestFullscreen) {
        await (targetElement as any).msRequestFullscreen();
      }
      
      setIsFullscreen(true);
    } catch (error) {
      console.error('Failed to enter fullscreen:', error);
      options.onError?.('Failed to enter fullscreen mode');
    }
  }, [options]);

  const exitFullscreen = useCallback(async () => {
    try {
      if (document.exitFullscreen) {
        await document.exitFullscreen();
      } else if ((document as any).webkitExitFullscreen) {
        await (document as any).webkitExitFullscreen();
      } else if ((document as any).msExitFullscreen) {
        await (document as any).msExitFullscreen();
      }
      
      setIsFullscreen(false);
    } catch (error) {
      console.error('Failed to exit fullscreen:', error);
      options.onError?.('Failed to exit fullscreen mode');
    }
  }, [options]);

  const generateThumbnail = useCallback(async (file: File): Promise<string | null> => {
    try {
      if (!thumbnailGenerator.canGenerateThumbnail(file.type)) {
        return null;
      }

      const thumbnail = await thumbnailGenerator.generateThumbnail(file, {
        maxWidth: 200,
        maxHeight: 200,
        quality: 0.8
      });

      return thumbnail.dataUrl;
    } catch (error) {
      console.error('Failed to generate thumbnail:', error);
      return null;
    }
  }, []);

  const extractMediaDuration = useCallback(async (file: File): Promise<number | undefined> => {
    return new Promise((resolve) => {
      if (file.type.startsWith('video/')) {
        const video = document.createElement('video');
        video.preload = 'metadata';
        
        video.onloadedmetadata = () => {
          resolve(video.duration);
          URL.revokeObjectURL(video.src);
        };
        
        video.onerror = () => {
          resolve(undefined);
          URL.revokeObjectURL(video.src);
        };
        
        video.src = URL.createObjectURL(file);
      } else if (file.type.startsWith('audio/')) {
        const audio = document.createElement('audio');
        audio.preload = 'metadata';
        
        audio.onloadedmetadata = () => {
          resolve(audio.duration);
          URL.revokeObjectURL(audio.src);
        };
        
        audio.onerror = () => {
          resolve(undefined);
          URL.revokeObjectURL(audio.src);
        };
        
        audio.src = URL.createObjectURL(file);
      } else {
        resolve(undefined);
      }
    });
  }, []);

  const processMediaFile = useCallback(async (file: File): Promise<MediaFile> => {
    const url = URL.createObjectURL(file);
    const [thumbnailUrl, duration] = await Promise.all([
      generateThumbnail(file),
      extractMediaDuration(file)
    ]);

    return {
      id: `${file.name}-${Date.now()}`,
      name: file.name,
      type: file.type,
      size: file.size,
      url,
      thumbnailUrl: thumbnailUrl || undefined,
      duration
    };
  }, [generateThumbnail, extractMediaDuration]);

  return {
    // State
    lightboxOpen,
    lightboxFiles,
    lightboxIndex,
    isFullscreen,
    fullscreenRef,

    // Actions
    openLightbox,
    closeLightbox,
    handleFileClick,
    downloadFile,
    copyFileLink,
    shareFile,
    openInNewTab,
    enterFullscreen,
    exitFullscreen,
    processMediaFile,

    // Utilities
    generateThumbnail,
    extractMediaDuration
  };
}