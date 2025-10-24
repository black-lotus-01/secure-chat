import { Wifi, WifiOff, Clock, RefreshCw, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface ConnectionStatusBannerProps {
  isOnline: boolean;
  isConnectedToRelay?: boolean;
  queuedMessageCount?: number;
  lastSyncAt?: number;
  onRetryConnection?: () => void;
  className?: string;
}

export function ConnectionStatusBanner({
  isOnline,
  isConnectedToRelay = false,
  queuedMessageCount = 0,
  lastSyncAt,
  onRetryConnection,
  className
}: ConnectionStatusBannerProps) {
  if (isOnline && isConnectedToRelay && queuedMessageCount === 0) {
    return null; // Don't show banner when everything is working fine
  }

  const getStatusInfo = () => {
    if (!isOnline) {
      return {
        icon: <WifiOff className="h-4 w-4" />,
        title: "You're offline",
        description: "Messages will be sent when connection is restored",
        variant: "destructive" as const,
        showRetry: false
      };
    }

    if (!isConnectedToRelay) {
      return {
        icon: <AlertCircle className="h-4 w-4" />,
        title: "Connection issues",
        description: "Unable to reach message relay",
        variant: "destructive" as const,
        showRetry: true
      };
    }

    if (queuedMessageCount > 0) {
      return {
        icon: <Clock className="h-4 w-4" />,
        title: `${queuedMessageCount} message${queuedMessageCount > 1 ? 's' : ''} queued`,
        description: "Sending when connection improves",
        variant: "secondary" as const,
        showRetry: true
      };
    }

    return null;
  };

  const statusInfo = getStatusInfo();
  if (!statusInfo) return null;

  const formatLastSync = (timestamp?: number) => {
    if (!timestamp) return '';
    const now = Date.now();
    const diff = now - timestamp;
    
    if (diff < 60000) return 'just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return `${Math.floor(diff / 86400000)}d ago`;
  };

  return (
    <div className={cn(
      "flex items-center justify-between px-4 py-2 border-b border-border",
      statusInfo.variant === "destructive" 
        ? "bg-destructive/10 text-destructive" 
        : "bg-secondary/50 text-secondary-foreground",
      className
    )}>
      <div className="flex items-center gap-3">
        {statusInfo.icon}
        
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className="font-medium text-sm">{statusInfo.title}</span>
            {queuedMessageCount > 0 && (
              <Badge variant="outline" className="text-xs px-1.5 py-0">
                {queuedMessageCount}
              </Badge>
            )}
          </div>
          
          <div className="flex items-center gap-2 text-xs opacity-80">
            <span>{statusInfo.description}</span>
            {lastSyncAt && (
              <>
                <span>•</span>
                <span>Last sync: {formatLastSync(lastSyncAt)}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {statusInfo.showRetry && onRetryConnection && (
        <Button
          size="sm"
          variant="ghost"
          onClick={onRetryConnection}
          className="h-8 px-2 text-xs"
        >
          <RefreshCw className="h-3 w-3 mr-1" />
          Retry
        </Button>
      )}
    </div>
  );
}