import { useState, useEffect, useCallback } from "react";
import { X, ChevronLeft, ChevronRight, Download, ZoomIn, ZoomOut, RotateCw, Play, Pause, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface MediaFile {
  id: string;
  name: string;
  type: string;
  size: number;
  url: string;
  thumbnailUrl?: string;
  duration?: number;
}

interface MediaLightboxProps {
  files: MediaFile[];
  initialIndex: number;
  isOpen: boolean;
  onClose: () => void;
  onDownload?: (file: MediaFile) => void;
}

export function MediaLightbox({
  files,
  initialIndex,
  isOpen,
  onClose,
  onDownload
}: MediaLightboxProps) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const currentFile = files[currentIndex];
  const isImage = currentFile?.type.startsWith('image/');
  const isVideo = currentFile?.type.startsWith('video/');
  const isAudio = currentFile?.type.startsWith('audio/');

  // Navigation
  const goToPrevious = useCallback(() => {
    setCurrentIndex(prev => prev > 0 ? prev - 1 : files.length - 1);
    resetMediaControls();
  }, [files.length]);

  const goToNext = useCallback(() => {
    setCurrentIndex(prev => prev < files.length - 1 ? prev + 1 : 0);
    resetMediaControls();
  }, [files.length]);

  const resetMediaControls = () => {
    setZoom(1);
    setRotation(0);
    setIsPlaying(false);
    setCurrentTime(0);
  };

  // Keyboard navigation (using built-in keyboard handler)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'Escape':
          onClose();
          break;
        case 'ArrowLeft':
          goToPrevious();
          break;
        case 'ArrowRight':
          goToNext();
          break;
        case ' ':
          e.preventDefault();
          if (isVideo || isAudio) {
            setIsPlaying(prev => !prev);
          }
          break;
        case '+':
        case '=':
          if (isImage) setZoom(prev => Math.min(prev + 0.25, 3));
          break;
        case '-':
          if (isImage) setZoom(prev => Math.max(prev - 0.25, 0.25));
          break;
        case 'r':
          if (isImage) setRotation(prev => (prev + 90) % 360);
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isVideo, isAudio, isImage, onClose, goToPrevious, goToNext]);

  // Reset on file change
  useEffect(() => {
    setCurrentIndex(initialIndex);
    resetMediaControls();
  }, [initialIndex]);

  const formatTime = (time: number) => {
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const handleVideoRef = (video: HTMLVideoElement | null) => {
    if (!video) return;

    const updateTime = () => setCurrentTime(video.currentTime);
    const updateDuration = () => setDuration(video.duration);

    video.addEventListener('timeupdate', updateTime);
    video.addEventListener('loadedmetadata', updateDuration);
    video.volume = volume;
    video.muted = isMuted;

    if (isPlaying) {
      video.play();
    } else {
      video.pause();
    }

    return () => {
      video.removeEventListener('timeupdate', updateTime);
      video.removeEventListener('loadedmetadata', updateDuration);
    };
  };

  const handleAudioRef = (audio: HTMLAudioElement | null) => {
    if (!audio) return;

    const updateTime = () => setCurrentTime(audio.currentTime);
    const updateDuration = () => setDuration(audio.duration);

    audio.addEventListener('timeupdate', updateTime);
    audio.addEventListener('loadedmetadata', updateDuration);
    audio.volume = volume;
    audio.muted = isMuted;

    if (isPlaying) {
      audio.play();
    } else {
      audio.pause();
    }

    return () => {
      audio.removeEventListener('timeupdate', updateTime);
      audio.removeEventListener('loadedmetadata', updateDuration);
    };
  };

  if (!currentFile) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-7xl w-screen h-screen p-0 bg-black/95 border-0">
        <div className="relative w-full h-full flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between p-4 bg-black/50 text-white">
            <div className="flex items-center gap-4">
              <h2 className="text-lg font-medium truncate max-w-md">{currentFile.name}</h2>
              <span className="text-sm text-white/70">
                {currentIndex + 1} of {files.length}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {/* Image Controls */}
              {isImage && (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setZoom(prev => Math.max(prev - 0.25, 0.25))}
                    className="text-white hover:bg-white/20"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </Button>
                  <span className="text-sm min-w-[3rem] text-center">{Math.round(zoom * 100)}%</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setZoom(prev => Math.min(prev + 0.25, 3))}
                    className="text-white hover:bg-white/20"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setRotation(prev => (prev + 90) % 360)}
                    className="text-white hover:bg-white/20"
                  >
                    <RotateCw className="h-4 w-4" />
                  </Button>
                </>
              )}

              {onDownload && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onDownload(currentFile)}
                  className="text-white hover:bg-white/20"
                >
                  <Download className="h-4 w-4" />
                </Button>
              )}

              <Button
                size="sm"
                variant="ghost"
                onClick={onClose}
                className="text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Main Content */}
          <div className="flex-1 relative flex items-center justify-center overflow-hidden">
            {/* Navigation Buttons */}
            {files.length > 1 && (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={goToPrevious}
                  className="absolute left-4 top-1/2 -translate-y-1/2 z-10 text-white hover:bg-white/20 h-12 w-12 p-0"
                >
                  <ChevronLeft className="h-6 w-6" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={goToNext}
                  className="absolute right-4 top-1/2 -translate-y-1/2 z-10 text-white hover:bg-white/20 h-12 w-12 p-0"
                >
                  <ChevronRight className="h-6 w-6" />
                </Button>
              </>
            )}

            {/* Media Display */}
            <div className="w-full h-full flex items-center justify-center p-8">
              {isImage && (
                <img
                  src={currentFile.url}
                  alt={currentFile.name}
                  className="max-w-full max-h-full object-contain transition-transform duration-200"
                  style={{
                    transform: `scale(${zoom}) rotate(${rotation}deg)`,
                  }}
                />
              )}

              {isVideo && (
                <video
                  ref={handleVideoRef}
                  src={currentFile.url}
                  className="max-w-full max-h-full"
                  controls={false}
                  onClick={() => setIsPlaying(prev => !prev)}
                />
              )}

              {isAudio && (
                <div className="bg-muted/20 rounded-lg p-8 max-w-md w-full">
                  <audio ref={handleAudioRef} src={currentFile.url} className="hidden" />
                  <div className="text-center text-white">
                    <div className="w-24 h-24 mx-auto mb-4 bg-white/20 rounded-full flex items-center justify-center">
                      {isPlaying ? (
                        <Pause className="h-12 w-12" />
                      ) : (
                        <Play className="h-12 w-12 ml-1" />
                      )}
                    </div>
                    <h3 className="font-medium mb-2">{currentFile.name}</h3>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Media Controls */}
          {(isVideo || isAudio) && (
            <div className="p-4 bg-black/50 text-white">
              <div className="flex items-center gap-4">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setIsPlaying(prev => !prev)}
                  className="text-white hover:bg-white/20"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
                </Button>

                <span className="text-sm min-w-[3rem]">{formatTime(currentTime)}</span>

                <Slider
                  value={[currentTime]}
                  onValueChange={([value]) => {
                    setCurrentTime(value);
                    // Update actual media time
                    const media = document.querySelector(isVideo ? 'video' : 'audio') as HTMLMediaElement;
                    if (media) media.currentTime = value;
                  }}
                  max={duration}
                  step={1}
                  className="flex-1"
                />

                <span className="text-sm min-w-[3rem]">{formatTime(duration)}</span>

                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setIsMuted(prev => !prev)}
                  className="text-white hover:bg-white/20"
                >
                  {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </Button>

                <Slider
                  value={[isMuted ? 0 : volume * 100]}
                  onValueChange={([value]) => {
                    const newVolume = value / 100;
                    setVolume(newVolume);
                    setIsMuted(newVolume === 0);
                  }}
                  max={100}
                  className="w-20"
                />
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}