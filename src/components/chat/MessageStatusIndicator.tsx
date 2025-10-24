import { Check, CheckCheck, Clock, AlertCircle, Wifi, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";

interface MessageStatusIndicatorProps {
  status: 'sending' | 'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'expired';
  isEncrypted?: boolean;
  isOffline?: boolean;
  size?: 'sm' | 'md';
  showLabel?: boolean;
}

export function MessageStatusIndicator({ 
  status, 
  isEncrypted = true, 
  isOffline = false,
  size = 'sm',
  showLabel = false 
}: MessageStatusIndicatorProps) {
  const iconSize = size === 'sm' ? 'h-3 w-3' : 'h-4 w-4';
  const textSize = size === 'sm' ? 'text-xs' : 'text-sm';

  const getStatusInfo = () => {
    switch (status) {
      case 'sending':
        return {
          icon: <Clock className={cn(iconSize, "text-muted-foreground animate-spin")} />,
          label: 'Sending',
          color: 'text-muted-foreground'
        };
      case 'queued':
        return {
          icon: <Clock className={cn(iconSize, "text-yellow-500")} />,
          label: 'Queued',
          color: 'text-yellow-500'
        };
      case 'sent':
        return {
          icon: <Check className={cn(iconSize, "text-muted-foreground")} />,
          label: 'Sent',
          color: 'text-muted-foreground'
        };
      case 'delivered':
        return {
          icon: <CheckCheck className={cn(iconSize, "text-muted-foreground")} />,
          label: 'Delivered',
          color: 'text-muted-foreground'
        };
      case 'read':
        return {
          icon: <CheckCheck className={cn(iconSize, "text-primary")} />,
          label: 'Read',
          color: 'text-primary'
        };
      case 'failed':
        return {
          icon: <AlertCircle className={cn(iconSize, "text-destructive")} />,
          label: 'Failed',
          color: 'text-destructive'
        };
      case 'expired':
        return {
          icon: <AlertCircle className={cn(iconSize, "text-orange-500")} />,
          label: 'Expired',
          color: 'text-orange-500'
        };
    }
  };

  const statusInfo = getStatusInfo();

  return (
    <div className="flex items-center gap-1" title={`Message ${statusInfo.label}${isEncrypted ? ' (Encrypted)' : ''}`}>
      {/* Connection status indicator */}
      {status !== 'failed' && (
        <div className="relative">
          {isOffline ? (
            <WifiOff className={cn(iconSize, "text-muted-foreground/50")} />
          ) : (
            <Wifi className={cn(iconSize, "text-green-500/60")} />
          )}
        </div>
      )}
      
      {/* Main status icon */}
      {statusInfo.icon}
      
      {/* Optional text label */}
      {showLabel && (
        <span className={cn(textSize, statusInfo.color)}>
          {statusInfo.label}
        </span>
      )}
      
      {/* Encryption indicator */}
      {isEncrypted && status !== 'sending' && (
        <div className="w-1 h-1 bg-primary rounded-full" title="End-to-end encrypted" />
      )}
    </div>
  );
}