import { useState } from "react";
import { Play, Download, Eye, FileText, Music, Video, Image as ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface MediaFile {
  id: string;
  name: string;
  type: string;
  size: number;
  url: string;
  thumbnailUrl?: string;
  duration?: number; // for audio/video in seconds
}

interface MediaThumbnailGalleryProps {
  files: MediaFile[];
  onFileClick: (file: MediaFile, index: number) => void;
  onDownload?: (file: MediaFile) => void;
  className?: string;
  maxItems?: number;
}

export function MediaThumbnailGallery({
  files,
  onFileClick,
  onDownload,
  className,
  maxItems = 4
}: MediaThumbnailGalleryProps) {
  const [imageErrors, setImageErrors] = useState<Set<string>>(new Set());

  const displayFiles = files.slice(0, maxItems);
  const remainingCount = files.length - maxItems;

  const getFileIcon = (type: string) => {
    if (type.startsWith('image/')) return ImageIcon;
    if (type.startsWith('video/')) return Video;
    if (type.startsWith('audio/')) return Music;
    return FileText;
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const formatFileSize = (bytes: number) => {
    const sizes = ['B', 'KB', 'MB', 'GB'];
    if (bytes === 0) return '0 B';
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
  };

  const handleImageError = (fileId: string) => {
    setImageErrors(prev => new Set([...prev, fileId]));
  };

  if (files.length === 0) return null;

  return (
    <div className={cn("grid gap-2", className)}>
      {/* Main Grid */}
      <div className={cn(
        "grid gap-2",
        files.length === 1 ? "grid-cols-1" : "grid-cols-2",
        files.length > 2 && "grid-rows-2"
      )}>
        {displayFiles.map((file, index) => {
          const FileIcon = getFileIcon(file.type);
          const isImage = file.type.startsWith('image/');
          const isVideo = file.type.startsWith('video/');
          const isAudio = file.type.startsWith('audio/');
          const hasError = imageErrors.has(file.id);

          return (
            <div
              key={file.id}
              className={cn(
                "relative group cursor-pointer rounded-lg overflow-hidden bg-muted",
                "hover:bg-muted/80 transition-colors",
                files.length === 1 ? "aspect-video max-h-64" : "aspect-square"
              )}
              onClick={() => onFileClick(file, index)}
            >
              {/* Media Content */}
              {isImage && file.thumbnailUrl && !hasError ? (
                <img
                  src={file.thumbnailUrl}
                  alt={file.name}
                  className="w-full h-full object-cover"
                  onError={() => handleImageError(file.id)}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <FileIcon className="h-8 w-8 text-muted-foreground" />
                </div>
              )}

              {/* Overlay */}
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />

              {/* Play Button for Videos */}
              {isVideo && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-12 h-12 rounded-full bg-black/60 flex items-center justify-center group-hover:bg-black/80 transition-colors">
                    <Play className="h-6 w-6 text-white ml-1" />
                  </div>
                </div>
              )}

              {/* Duration Badge */}
              {(isVideo || isAudio) && file.duration && (
                <Badge 
                  variant="secondary" 
                  className="absolute bottom-2 right-2 text-xs bg-black/60 text-white border-0"
                >
                  {formatDuration(file.duration)}
                </Badge>
              )}

              {/* File Size */}
              <Badge 
                variant="secondary" 
                className="absolute top-2 right-2 text-xs bg-black/60 text-white border-0 opacity-0 group-hover:opacity-100 transition-opacity"
              >
                {formatFileSize(file.size)}
              </Badge>

              {/* Actions */}
              <div className="absolute top-2 left-2 opacity-0 group-hover:opacity-100 transition-opacity space-x-1">
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-8 w-8 p-0 bg-black/60 hover:bg-black/80 border-0"
                  onClick={(e) => {
                    e.stopPropagation();
                    onFileClick(file, index);
                  }}
                >
                  <Eye className="h-4 w-4 text-white" />
                </Button>
                
                {onDownload && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-8 w-8 p-0 bg-black/60 hover:bg-black/80 border-0"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDownload(file);
                    }}
                  >
                    <Download className="h-4 w-4 text-white" />
                  </Button>
                )}
              </div>

              {/* Last Item Overlay */}
              {index === maxItems - 1 && remainingCount > 0 && (
                <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                  <span className="text-white text-lg font-medium">
                    +{remainingCount} more
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* File Names */}
      {files.length === 1 && (
        <div className="text-sm text-muted-foreground truncate">
          {files[0].name}
        </div>
      )}
    </div>
  );
}