import { useState } from "react";
import { Upload, Pause, Play, X, AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type UploadStatus = 'pending' | 'uploading' | 'paused' | 'completed' | 'error' | 'cancelled';

interface UploadItem {
  id: string;
  name: string;
  size: number;
  type: string;
  progress: number;
  status: UploadStatus;
  error?: string;
  speed?: number; // bytes per second
  estimatedTime?: number; // seconds remaining
  chunks?: {
    total: number;
    completed: number;
    failed: number;
  };
}

interface MediaUploadIndicatorProps {
  uploads: UploadItem[];
  onPause?: (id: string) => void;
  onResume?: (id: string) => void;
  onCancel?: (id: string) => void;
  onRetry?: (id: string) => void;
  onClear?: (id: string) => void;
  className?: string;
  compact?: boolean;
}

export function MediaUploadIndicator({
  uploads,
  onPause,
  onResume,
  onCancel,
  onRetry,
  onClear,
  className,
  compact = false
}: MediaUploadIndicatorProps) {
  const [collapsed, setCollapsed] = useState(false);

  const formatFileSize = (bytes: number) => {
    const sizes = ['B', 'KB', 'MB', 'GB'];
    if (bytes === 0) return '0 B';
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
  };

  const formatSpeed = (bytesPerSecond: number) => {
    return `${formatFileSize(bytesPerSecond)}/s`;
  };

  const formatTime = (seconds: number) => {
    if (seconds < 60) return `${Math.round(seconds)}s`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.round(seconds % 60);
    return `${minutes}m ${remainingSeconds}s`;
  };

  const getStatusIcon = (status: UploadStatus) => {
    switch (status) {
      case 'pending':
        return <Clock className="h-4 w-4 text-muted-foreground" />;
      case 'uploading':
        return <Upload className="h-4 w-4 text-blue-500 animate-pulse" />;
      case 'paused':
        return <Pause className="h-4 w-4 text-yellow-500" />;
      case 'completed':
        return <CheckCircle2 className="h-4 w-4 text-green-500" />;
      case 'error':
        return <AlertCircle className="h-4 w-4 text-red-500" />;
      case 'cancelled':
        return <X className="h-4 w-4 text-muted-foreground" />;
      default:
        return <Clock className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getStatusBadge = (status: UploadStatus) => {
    const variants: Record<UploadStatus, 'default' | 'secondary' | 'destructive' | 'outline'> = {
      pending: 'outline',
      uploading: 'default',
      paused: 'secondary',
      completed: 'default',
      error: 'destructive',
      cancelled: 'secondary'
    };

    const labels: Record<UploadStatus, string> = {
      pending: 'Pending',
      uploading: 'Uploading',
      paused: 'Paused',
      completed: 'Completed',
      error: 'Error',
      cancelled: 'Cancelled'
    };

    return (
      <Badge variant={variants[status]} className="text-xs">
        {labels[status]}
      </Badge>
    );
  };

  const activeUploads = uploads.filter(u => u.status !== 'completed' && u.status !== 'cancelled');
  const completedUploads = uploads.filter(u => u.status === 'completed');

  if (uploads.length === 0) return null;

  const totalProgress = uploads.length > 0 
    ? uploads.reduce((sum, upload) => sum + upload.progress, 0) / uploads.length 
    : 0;

  if (compact) {
    return (
      <Card className={cn("border-0 shadow-sm", className)}>
        <CardContent className="p-3">
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-2">
                <Upload className="h-4 w-4 text-blue-500" />
                <span className="text-sm font-medium">
                  {activeUploads.length > 0 ? 'Uploading files...' : 'Upload complete'}
                </span>
                <Badge variant="outline" className="text-xs">
                  {completedUploads.length}/{uploads.length}
                </Badge>
              </div>
              <Progress value={totalProgress} className="h-2" />
            </div>
            
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setCollapsed(!collapsed)}
              className="h-8 w-8 p-0"
            >
              {collapsed ? '+' : '−'}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={cn("", className)}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Upload className="h-5 w-5 text-blue-500" />
            <h3 className="font-medium">File Uploads</h3>
            <Badge variant="outline">
              {completedUploads.length}/{uploads.length}
            </Badge>
          </div>
          
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? 'Show' : 'Hide'}
          </Button>
        </div>

        {!collapsed && (
          <div className="space-y-3">
            {uploads.map((upload) => (
              <div key={upload.id} className="border rounded-lg p-3">
                <div className="flex items-center gap-3">
                  <div className="flex-shrink-0">
                    {getStatusIcon(upload.status)}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium truncate">{upload.name}</span>
                      {getStatusBadge(upload.status)}
                    </div>

                    <div className="text-sm text-muted-foreground mb-2">
                      {formatFileSize(upload.size)} • {upload.type}
                      {upload.status === 'uploading' && upload.speed && (
                        <> • {formatSpeed(upload.speed)}</>
                      )}
                      {upload.status === 'uploading' && upload.estimatedTime && (
                        <> • {formatTime(upload.estimatedTime)} remaining</>
                      )}
                    </div>

                    {upload.status !== 'pending' && upload.status !== 'cancelled' && (
                      <div className="space-y-1">
                        <Progress value={upload.progress} className="h-2" />
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>{Math.round(upload.progress)}% complete</span>
                          {upload.chunks && (
                            <span>
                              {upload.chunks.completed}/{upload.chunks.total} chunks
                              {upload.chunks.failed > 0 && (
                                <span className="text-red-500"> ({upload.chunks.failed} failed)</span>
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {upload.error && (
                      <div className="mt-2 text-sm text-red-600 bg-red-50 dark:bg-red-950 rounded p-2">
                        {upload.error}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {upload.status === 'uploading' && onPause && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onPause(upload.id)}
                        className="h-8 w-8 p-0"
                      >
                        <Pause className="h-4 w-4" />
                      </Button>
                    )}

                    {upload.status === 'paused' && onResume && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onResume(upload.id)}
                        className="h-8 w-8 p-0"
                      >
                        <Play className="h-4 w-4" />
                      </Button>
                    )}

                    {upload.status === 'error' && onRetry && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onRetry(upload.id)}
                        className="h-8 px-3"
                      >
                        Retry
                      </Button>
                    )}

                    {(upload.status === 'completed' || upload.status === 'cancelled') && onClear && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onClear(upload.id)}
                        className="h-8 w-8 p-0"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}

                    {(upload.status === 'pending' || upload.status === 'uploading' || upload.status === 'paused') && onCancel && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onCancel(upload.id)}
                        className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}