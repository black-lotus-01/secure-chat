import { useState, useRef, useEffect } from "react";
import { Play, Pause, Volume2, VolumeX, Maximize2, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface MediaPlayerProps {
  src: string;
  type: 'video' | 'audio';
  title?: string;
  poster?: string;
  className?: string;
  onDownload?: () => void;
  onFullscreen?: () => void;
  autoPlay?: boolean;
  muted?: boolean;
}

export function MediaPlayer({
  src,
  type,
  title,
  poster,
  className,
  onDownload,
  onFullscreen,
  autoPlay = false,
  muted = false
}: MediaPlayerProps) {
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(muted);
  const [isLoading, setIsLoading] = useState(true);
  const [showControls, setShowControls] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Update media properties when refs change
  useEffect(() => {
    const media = mediaRef.current;
    if (!media) return;

    const handleTimeUpdate = () => setCurrentTime(media.currentTime);
    const handleDurationChange = () => setDuration(media.duration);
    const handleLoadStart = () => setIsLoading(true);
    const handleCanPlay = () => setIsLoading(false);
    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    const handleError = () => {
      setError('Failed to load media');
      setIsLoading(false);
    };

    // Use passive listeners for performance
    media.addEventListener('timeupdate', handleTimeUpdate, { passive: true });
    media.addEventListener('durationchange', handleDurationChange, { passive: true });
    media.addEventListener('loadstart', handleLoadStart, { passive: true });
    media.addEventListener('canplay', handleCanPlay, { passive: true });
    media.addEventListener('play', handlePlay, { passive: true });
    media.addEventListener('pause', handlePause, { passive: true });
    media.addEventListener('error', handleError, { passive: true });

    // Set initial properties
    media.volume = volume;
    media.muted = isMuted;

    if (autoPlay) {
      media.play().catch(() => {
        setError('Autoplay failed - user interaction required');
      });
    }

    return () => {
      media.removeEventListener('timeupdate', handleTimeUpdate);
      media.removeEventListener('durationchange', handleDurationChange);
      media.removeEventListener('loadstart', handleLoadStart);
      media.removeEventListener('canplay', handleCanPlay);
      media.removeEventListener('play', handlePlay);
      media.removeEventListener('pause', handlePause);
      media.removeEventListener('error', handleError);
    };
  }, [volume, isMuted, autoPlay]);

  // Auto-hide controls for video
  useEffect(() => {
    if (type !== 'video' || !isPlaying) return;

    const hideTimer = setTimeout(() => {
      setShowControls(false);
    }, 3000);

    return () => clearTimeout(hideTimer);
  }, [type, isPlaying, showControls]);

  const togglePlayPause = () => {
    const media = mediaRef.current;
    if (!media) return;

    if (isPlaying) {
      media.pause();
    } else {
      media.play().catch((err) => {
        console.error('Play failed:', err);
        setError('Failed to play media');
      });
    }
  };

  const handleSeek = (value: number[]) => {
    const media = mediaRef.current;
    if (!media) return;

    const newTime = value[0];
    media.currentTime = newTime;
    setCurrentTime(newTime);
  };

  const handleVolumeChange = (value: number[]) => {
    const media = mediaRef.current;
    if (!media) return;

    const newVolume = value[0] / 100;
    setVolume(newVolume);
    media.volume = newVolume;
    setIsMuted(newVolume === 0);
    media.muted = newVolume === 0;
  };

  const toggleMute = () => {
    const media = mediaRef.current;
    if (!media) return;

    const newMuted = !isMuted;
    setIsMuted(newMuted);
    media.muted = newMuted;
  };

  const formatTime = (time: number) => {
    if (isNaN(time)) return '0:00';
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const handleMediaClick = () => {
    if (type === 'video') {
      setShowControls(true);
      togglePlayPause();
    }
  };

  const handleMouseMove = () => {
    if (type === 'video') {
      setShowControls(true);
    }
  };

  return (
    <Card className={cn("relative overflow-hidden bg-black", className)}>
      {/* Media Element */}
      <div
        className="relative"
        onClick={handleMediaClick}
        onMouseMove={handleMouseMove}
      >
        {type === 'video' ? (
          <video
            ref={mediaRef as React.RefObject<HTMLVideoElement>}
            src={src}
            poster={poster}
            className="w-full h-auto cursor-pointer"
            preload="metadata"
          />
        ) : (
          <div className="bg-muted/20 aspect-video flex items-center justify-center">
            <audio
              ref={mediaRef as React.RefObject<HTMLAudioElement>}
              src={src}
              preload="metadata"
              className="hidden"
            />
            <div className="text-center text-foreground p-8">
              <div className="w-16 h-16 mx-auto mb-4 bg-primary/20 rounded-full flex items-center justify-center">
                {isPlaying ? (
                  <Pause className="h-8 w-8 text-primary" />
                ) : (
                  <Play className="h-8 w-8 text-primary ml-1" />
                )}
              </div>
              {title && <h3 className="font-medium">{title}</h3>}
            </div>
          </div>
        )}

        {/* Loading Overlay */}
        {isLoading && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
            <div className="animate-spin w-8 h-8 border-2 border-white/30 border-t-white rounded-full" />
          </div>
        )}

        {/* Error Overlay */}
        {error && (
          <div className="absolute inset-0 bg-black/80 flex items-center justify-center text-white text-center p-4">
            <div>
              <p className="font-medium mb-2">Error</p>
              <p className="text-sm text-white/70">{error}</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setError(null);
                  setIsLoading(true);
                  mediaRef.current?.load();
                }}
                className="mt-4"
              >
                Retry
              </Button>
            </div>
          </div>
        )}

        {/* Video Controls Overlay */}
        {type === 'video' && (
          <div
            className={cn(
              "absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/30",
              "transition-opacity duration-300",
              showControls ? "opacity-100" : "opacity-0"
            )}
          >
            {/* Top Actions */}
            <div className="absolute top-4 right-4 flex gap-2">
              {onDownload && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDownload();
                  }}
                  className="text-white hover:bg-white/20"
                >
                  <Download className="h-4 w-4" />
                </Button>
              )}
              {onFullscreen && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={(e) => {
                    e.stopPropagation();
                    onFullscreen();
                  }}
                  className="text-white hover:bg-white/20"
                >
                  <Maximize2 className="h-4 w-4" />
                </Button>
              )}
            </div>

            {/* Center Play Button */}
            {!isPlaying && !isLoading && (
              <div className="absolute inset-0 flex items-center justify-center">
                <Button
                  size="lg"
                  variant="ghost"
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePlayPause();
                  }}
                  className="w-16 h-16 rounded-full bg-black/50 hover:bg-black/70 text-white"
                >
                  <Play className="h-8 w-8 ml-1" />
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div
        className={cn(
          "bg-background border-t p-4 space-y-3",
          type === 'video' && !showControls && "hidden"
        )}
      >
        {/* Progress Bar */}
        <div className="space-y-2">
          <Slider
            value={[currentTime]}
            onValueChange={handleSeek}
            max={duration || 100}
            step={1}
            className="cursor-pointer"
          />
          <div className="flex justify-between text-sm text-muted-foreground">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        {/* Control Buttons */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={togglePlayPause}
              disabled={isLoading}
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
            </Button>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={toggleMute}
              >
                {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </Button>
              <Slider
                value={[isMuted ? 0 : volume * 100]}
                onValueChange={handleVolumeChange}
                max={100}
                className="w-20"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {title && type === 'audio' && (
              <span className="text-sm font-medium truncate max-w-[200px]">{title}</span>
            )}
            
            {onDownload && (
              <Button size="sm" variant="ghost" onClick={onDownload}>
                <Download className="h-4 w-4" />
              </Button>
            )}
            
            {onFullscreen && type === 'video' && (
              <Button size="sm" variant="ghost" onClick={onFullscreen}>
                <Maximize2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}