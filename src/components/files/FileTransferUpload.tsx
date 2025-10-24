import { useState, useRef, useCallback } from "react";
import { Upload, File, Image, Video, Music, Archive, FileText, X, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { fileTransferManager } from "@/lib/files/transfer-manager";
import { thumbnailGenerator } from "@/lib/files/thumbnail-generator";
import { fileChunkingManager } from "@/lib/files/file-chunking";
import { cn } from "@/lib/utils";

interface FilePreview {
  file: File;
  thumbnail?: string;
  id: string;
}

interface FileTransferUploadProps {
  receiverDeviceId: string;
  onTransferInitiated?: (transferId: string) => void;
  className?: string;
}

export function FileTransferUpload({ 
  receiverDeviceId, 
  onTransferInitiated,
  className 
}: FileTransferUploadProps) {
  const [files, setFiles] = useState<FilePreview[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = useCallback(async (selectedFiles: FileList) => {
    const newFiles: FilePreview[] = [];

    for (let i = 0; i < selectedFiles.length; i++) {
      const file = selectedFiles[i];
      
      // Validate file
      const validation = fileChunkingManager.validateFile(file);
      if (!validation.valid) {
        console.warn(`File ${file.name} validation failed:`, validation.error);
        continue;
      }

      const filePreview: FilePreview = {
        file,
        id: `${file.name}-${Date.now()}-${i}`
      };

      // Generate thumbnail
      try {
        if (thumbnailGenerator.canGenerateThumbnail(file.type)) {
          const thumbnail = await thumbnailGenerator.generateThumbnail(file, {
            maxWidth: 100,
            maxHeight: 100
          });
          filePreview.thumbnail = thumbnail.dataUrl;
        }
      } catch (error) {
        console.warn('Failed to generate thumbnail for', file.name, error);
      }

      newFiles.push(filePreview);
    }

    setFiles(prev => [...prev, ...newFiles]);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const droppedFiles = e.dataTransfer.files;
    if (droppedFiles.length > 0) {
      handleFileSelect(droppedFiles);
    }
  }, [handleFileSelect]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleFileInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files;
    if (selectedFiles) {
      handleFileSelect(selectedFiles);
    }
  }, [handleFileSelect]);

  const removeFile = useCallback((fileId: string) => {
    setFiles(prev => prev.filter(f => f.id !== fileId));
    setUploadProgress(prev => {
      const updated = { ...prev };
      delete updated[fileId];
      return updated;
    });
  }, []);

  const uploadFiles = useCallback(async () => {
    if (files.length === 0 || isUploading) return;

    setIsUploading(true);

    try {
      for (const filePreview of files) {
        console.log(`Starting upload for: ${filePreview.file.name}`);
        
        const transferId = await fileTransferManager.initiateTransfer(
          filePreview.file,
          receiverDeviceId,
          (progress) => {
            setUploadProgress(prev => ({
              ...prev,
              [filePreview.id]: progress.percentage
            }));
          }
        );

        if (onTransferInitiated) {
          onTransferInitiated(transferId);
        }
      }

      // Clear files after successful upload initiation
      setTimeout(() => {
        setFiles([]);
        setUploadProgress({});
      }, 2000);
    } catch (error) {
      console.error('Failed to upload files:', error);
    } finally {
      setIsUploading(false);
    }
  }, [files, receiverDeviceId, onTransferInitiated, isUploading]);

  const getFileIcon = (mimeType: string) => {
    if (mimeType.startsWith('image/')) return <Image className="h-5 w-5" />;
    if (mimeType.startsWith('video/')) return <Video className="h-5 w-5" />;
    if (mimeType.startsWith('audio/')) return <Music className="h-5 w-5" />;
    if (mimeType.includes('archive') || mimeType.includes('zip')) return <Archive className="h-5 w-5" />;
    if (mimeType.includes('text') || mimeType.includes('document')) return <FileText className="h-5 w-5" />;
    return <File className="h-5 w-5" />;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getEstimatedTime = (file: File) => {
    return fileChunkingManager.estimateTransferTime(file.size);
  };

  return (
    <div className={cn("space-y-4", className)}>
      {/* Upload Area */}
      <Card className={cn(
        "border-2 border-dashed transition-colors cursor-pointer",
        isDragging ? "border-primary bg-primary/5" : "border-muted-foreground/25",
        files.length > 0 && "border-solid border-border"
      )}>
        <CardContent
          className="p-6 text-center"
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={handleFileInputChange}
          />

          {files.length === 0 ? (
            <div className="space-y-4">
              <div className={cn(
                "w-12 h-12 mx-auto rounded-full flex items-center justify-center transition-colors",
                isDragging ? "bg-primary text-primary-foreground" : "bg-muted"
              )}>
                <Upload className="h-6 w-6" />
              </div>
              
              <div>
                <h3 className="text-lg font-medium">
                  {isDragging ? "Drop files here" : "Choose files or drag and drop"}
                </h3>
                <p className="text-muted-foreground mt-1">
                  Images, videos, documents, and more
                </p>
                <p className="text-sm text-muted-foreground mt-2">
                  Maximum file size: 5GB
                </p>
              </div>

              <Button variant="outline" size="sm">
                Browse Files
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-left">
                <h3 className="text-lg font-medium">Selected Files ({files.length})</h3>
                <p className="text-muted-foreground">
                  Total size: {formatFileSize(files.reduce((sum, f) => sum + f.file.size, 0))}
                </p>
              </div>

              <div className="max-h-48 overflow-y-auto space-y-2">
                {files.map((filePreview) => (
                  <div
                    key={filePreview.id}
                    className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg"
                  >
                    {/* Thumbnail or Icon */}
                    <div className="w-12 h-12 flex-shrink-0 rounded-md overflow-hidden bg-muted flex items-center justify-center">
                      {filePreview.thumbnail ? (
                        <img
                          src={filePreview.thumbnail}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="text-muted-foreground">
                          {getFileIcon(filePreview.file.type)}
                        </div>
                      )}
                    </div>

                    {/* File Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-medium truncate">{filePreview.file.name}</p>
                        <Badge variant="outline" className="text-xs flex-shrink-0">
                          {formatFileSize(filePreview.file.size)}
                        </Badge>
                      </div>
                      
                      <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground">
                        <span>Est. {getEstimatedTime(filePreview.file)}</span>
                        <span>•</span>
                        <span>{filePreview.file.type || 'Unknown type'}</span>
                      </div>

                      {/* Progress Bar */}
                      {uploadProgress[filePreview.id] !== undefined && (
                        <div className="mt-2">
                          <Progress 
                            value={uploadProgress[filePreview.id]} 
                            className="h-2"
                          />
                          <p className="text-xs text-muted-foreground mt-1">
                            {Math.round(uploadProgress[filePreview.id])}% uploaded
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Remove Button */}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFile(filePreview.id);
                      }}
                      disabled={isUploading}
                      className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 pt-2">
                <Button 
                  onClick={uploadFiles} 
                  disabled={isUploading}
                  className="flex-1"
                >
                  <Send className="h-4 w-4 mr-2" />
                  {isUploading ? 'Sending...' : `Send ${files.length} File${files.length > 1 ? 's' : ''}`}
                </Button>
                <Button 
                  variant="outline" 
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                >
                  Add More
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}