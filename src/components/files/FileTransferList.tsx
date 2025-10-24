import { useState, useEffect } from "react";
import { 
  Download, 
  Pause, 
  Play, 
  X, 
  Check, 
  AlertCircle, 
  Clock,
  FileIcon,
  Image,
  Video,
  Music,
  Archive,
  FileText
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { fileTransferManager, type FileTransfer, type TransferStatus } from "@/lib/files/transfer-manager";
import { cn } from "@/lib/utils";

interface FileTransferListProps {
  className?: string;
  onFileReceived?: (blob: Blob, filename: string) => void;
}

export function FileTransferList({ className, onFileReceived }: FileTransferListProps) {
  const [transfers, setTransfers] = useState<FileTransfer[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadTransfers();
    
    // Refresh transfers periodically
    const interval = setInterval(loadTransfers, 5000);
    
    return () => clearInterval(interval);
  }, []);

  const loadTransfers = async () => {
    try {
      const activeTransfers = await fileTransferManager.getActiveTransfers();
      setTransfers(activeTransfers);
    } catch (error) {
      console.error('Failed to load transfers:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAcceptTransfer = async (transfer: FileTransfer) => {
    try {
      await fileTransferManager.acceptTransfer(
        transfer.transferId,
        (progress) => {
          // Update progress in UI
          setTransfers(prev => prev.map(t => 
            t.transferId === transfer.transferId 
              ? { ...t, progressPercentage: progress.percentage }
              : t
          ));
        },
        (blob) => {
          // File received successfully
          if (onFileReceived) {
            onFileReceived(blob, transfer.filename);
          }
          
          // Remove from list after completion
          setTransfers(prev => prev.filter(t => t.transferId !== transfer.transferId));
        }
      );
    } catch (error) {
      console.error('Failed to accept transfer:', error);
    }
  };

  const handlePauseTransfer = async (transferId: string) => {
    try {
      await fileTransferManager.pauseTransfer(transferId);
      await loadTransfers();
    } catch (error) {
      console.error('Failed to pause transfer:', error);
    }
  };

  const handleResumeTransfer = async (transferId: string) => {
    try {
      await fileTransferManager.resumeTransfer(transferId);
      await loadTransfers();
    } catch (error) {
      console.error('Failed to resume transfer:', error);
    }
  };

  const handleCancelTransfer = async (transferId: string) => {
    try {
      await fileTransferManager.cancelTransfer(transferId);
      await loadTransfers();
    } catch (error) {
      console.error('Failed to cancel transfer:', error);
    }
  };

  const getFileIcon = (mimeType: string) => {
    if (mimeType.startsWith('image/')) return <Image className="h-5 w-5" />;
    if (mimeType.startsWith('video/')) return <Video className="h-5 w-5" />;
    if (mimeType.startsWith('audio/')) return <Music className="h-5 w-5" />;
    if (mimeType.includes('archive') || mimeType.includes('zip')) return <Archive className="h-5 w-5" />;
    if (mimeType.includes('text') || mimeType.includes('document')) return <FileText className="h-5 w-5" />;
    return <FileIcon className="h-5 w-5" />;
  };

  const getStatusIcon = (status: TransferStatus) => {
    switch (status) {
      case 'completed':
        return <Check className="h-4 w-4 text-green-600" />;
      case 'failed':
        return <AlertCircle className="h-4 w-4 text-red-600" />;
      case 'paused':
        return <Pause className="h-4 w-4 text-yellow-600" />;
      case 'transferring':
        return <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />;
      default:
        return <Clock className="h-4 w-4 text-gray-600" />;
    }
  };

  const getStatusBadge = (status: TransferStatus) => {
    const variants = {
      pending: 'secondary',
      transferring: 'default',
      completed: 'secondary',
      failed: 'destructive',
      paused: 'outline',
      cancelled: 'secondary'
    } as const;

    return (
      <Badge variant={variants[status]} className="text-xs">
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </Badge>
    );
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatTimeAgo = (date: Date) => {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    
    if (diffMinutes < 1) return 'Just now';
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
  };

  if (isLoading) {
    return (
      <Card className={className}>
        <CardContent className="p-6 text-center">
          <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-2" />
          <p className="text-muted-foreground">Loading transfers...</p>
        </CardContent>
      </Card>
    );
  }

  if (transfers.length === 0) {
    return (
      <Card className={className}>
        <CardContent className="p-6 text-center">
          <FileIcon className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
          <h3 className="text-lg font-medium mb-2">No Active Transfers</h3>
          <p className="text-muted-foreground">
            File transfers will appear here when you send or receive files
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className={cn("space-y-4", className)}>
      <Card>
        <CardHeader>
          <CardTitle>File Transfers ({transfers.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {transfers.map((transfer) => (
            <div
              key={transfer.transferId}
              className="p-4 border border-border rounded-lg space-y-3"
            >
              {/* Transfer Header */}
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  {/* Thumbnail or Icon */}
                  <div className="w-12 h-12 flex-shrink-0 rounded-md overflow-hidden bg-muted flex items-center justify-center">
                    {transfer.thumbnailData ? (
                      <img
                        src={transfer.thumbnailData}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-muted-foreground">
                        {getFileIcon(transfer.mimeType)}
                      </div>
                    )}
                  </div>

                  {/* File Info */}
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-medium">{transfer.filename}</h4>
                      {getStatusBadge(transfer.transferStatus)}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {formatFileSize(transfer.fileSize)} • {formatTimeAgo(transfer.createdAt)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {transfer.totalChunks} chunks • {formatFileSize(transfer.chunkSize)} each
                    </p>
                  </div>
                </div>

                {/* Status Icon */}
                <div className="flex items-center gap-2">
                  {getStatusIcon(transfer.transferStatus)}
                </div>
              </div>

              {/* Progress Bar */}
              {(transfer.transferStatus === 'transferring' || transfer.transferStatus === 'paused') && (
                <div className="space-y-2">
                  <Progress value={transfer.progressPercentage} className="h-2" />
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>{Math.round(transfer.progressPercentage)}% complete</span>
                    <span>
                      {formatFileSize(Math.floor((transfer.progressPercentage / 100) * transfer.fileSize))} / {formatFileSize(transfer.fileSize)}
                    </span>
                  </div>
                </div>
              )}

              {/* Error Message */}
              {transfer.transferStatus === 'failed' && transfer.errorMessage && (
                <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-md">
                  <p className="text-sm text-destructive">{transfer.errorMessage}</p>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex gap-2">
                {transfer.transferStatus === 'pending' && (
                  <>
                    <Button
                      size="sm"
                      onClick={() => handleAcceptTransfer(transfer)}
                      className="flex-1"
                    >
                      <Download className="h-4 w-4 mr-2" />
                      Accept Transfer
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCancelTransfer(transfer.transferId)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </>
                )}

                {transfer.transferStatus === 'transferring' && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handlePauseTransfer(transfer.transferId)}
                    >
                      <Pause className="h-4 w-4 mr-2" />
                      Pause
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCancelTransfer(transfer.transferId)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </>
                )}

                {transfer.transferStatus === 'paused' && (
                  <>
                    <Button
                      size="sm"
                      onClick={() => handleResumeTransfer(transfer.transferId)}
                    >
                      <Play className="h-4 w-4 mr-2" />
                      Resume
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCancelTransfer(transfer.transferId)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </>
                )}

                {transfer.transferStatus === 'failed' && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleCancelTransfer(transfer.transferId)}
                    className="flex-1"
                  >
                    Remove
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}