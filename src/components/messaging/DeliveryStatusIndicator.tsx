import React from 'react';
import { Check, CheckCheck, Clock, AlertCircle, Package, Timer } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

interface DeliveryStatusIndicatorProps {
  status: 'sending' | 'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'expired';
  timestamp?: number;
  className?: string;
  showLabel?: boolean;
}

export function DeliveryStatusIndicator({ 
  status, 
  timestamp, 
  className,
  showLabel = false 
}: DeliveryStatusIndicatorProps) {
  const getStatusInfo = (status: string) => {
    switch (status) {
      case 'sending':
        return {
          icon: Clock,
          color: 'text-blue-500',
          bgColor: 'bg-blue-500/10',
          borderColor: 'border-blue-500/20',
          label: 'Sending',
          description: 'Message is being processed and encrypted'
        };
      case 'queued':
        return {
          icon: Package,
          color: 'text-yellow-500',
          bgColor: 'bg-yellow-500/10',
          borderColor: 'border-yellow-500/20',
          label: 'Queued',
          description: 'Message is queued for offline delivery'
        };
      case 'sent':
        return {
          icon: Check,
          color: 'text-blue-600',
          bgColor: 'bg-blue-500/10',
          borderColor: 'border-blue-500/20',
          label: 'Sent',
          description: 'Message has been sent to relay server'
        };
      case 'delivered':
        return {
          icon: CheckCheck,
          color: 'text-green-600',
          bgColor: 'bg-green-500/10',
          borderColor: 'border-green-500/20',
          label: 'Delivered',
          description: 'Message has been delivered to recipient'
        };
      case 'read':
        return {
          icon: CheckCheck,
          color: 'text-primary',
          bgColor: 'bg-primary/10',
          borderColor: 'border-primary/20',
          label: 'Read',
          description: 'Message has been read by recipient'
        };
      case 'failed':
        return {
          icon: AlertCircle,
          color: 'text-red-500',
          bgColor: 'bg-red-500/10',
          borderColor: 'border-red-500/20',
          label: 'Failed',
          description: 'Message delivery failed after maximum retries'
        };
      case 'expired':
        return {
          icon: Timer,
          color: 'text-gray-500',
          bgColor: 'bg-gray-500/10',
          borderColor: 'border-gray-500/20',
          label: 'Expired',
          description: 'Message expired before delivery'
        };
      default:
        return {
          icon: Clock,
          color: 'text-gray-500',
          bgColor: 'bg-gray-500/10',
          borderColor: 'border-gray-500/20',
          label: 'Unknown',
          description: 'Unknown delivery status'
        };
    }
  };

  const statusInfo = getStatusInfo(status);
  const Icon = statusInfo.icon;

  const formatTimestamp = (timestamp: number) => {
    const now = Date.now();
    const diff = now - timestamp;
    
    if (diff < 60000) { // Less than 1 minute
      return 'Just now';
    } else if (diff < 3600000) { // Less than 1 hour
      const minutes = Math.floor(diff / 60000);
      return `${minutes}m ago`;
    } else if (diff < 86400000) { // Less than 1 day
      const hours = Math.floor(diff / 3600000);
      return `${hours}h ago`;
    } else {
      const days = Math.floor(diff / 86400000);
      return `${days}d ago`;
    }
  };

  const tooltipContent = (
    <div className="space-y-1">
      <p className="font-medium">{statusInfo.label}</p>
      <p className="text-sm text-muted-foreground">{statusInfo.description}</p>
      {timestamp && (
        <p className="text-xs text-muted-foreground">
          {formatTimestamp(timestamp)}
        </p>
      )}
    </div>
  );

  if (showLabel) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge 
              variant="outline" 
              className={cn(
                'flex items-center gap-1 cursor-help',
                statusInfo.bgColor,
                statusInfo.borderColor,
                statusInfo.color,
                className
              )}
            >
              <Icon className="h-3 w-3" />
              <span className="text-xs">{statusInfo.label}</span>
            </Badge>
          </TooltipTrigger>
          <TooltipContent>
            {tooltipContent}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div className={cn(
            'flex items-center cursor-help',
            className
          )}>
            <Icon className={cn('h-4 w-4', statusInfo.color)} />
          </div>
        </TooltipTrigger>
        <TooltipContent>
          {tooltipContent}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}