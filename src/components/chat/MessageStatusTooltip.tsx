import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { MessageStatusIndicator } from "./MessageStatusIndicator";

interface MessageStatusTooltipProps {
  status: 'sending' | 'sent' | 'delivered' | 'read' | 'failed';
  timestamp: string;
  isEncrypted?: boolean;
  recipientName?: string;
}

export function MessageStatusTooltip({
  status,
  timestamp,
  isEncrypted = true,
  recipientName
}: MessageStatusTooltipProps) {
  const getTooltipContent = () => {
    const baseTime = `at ${timestamp}`;
    
    switch (status) {
      case 'sending':
        return `Sending message...`;
      case 'sent':
        return `Sent ${baseTime}`;
      case 'delivered':
        return `Delivered ${baseTime}${recipientName ? ` to ${recipientName}` : ''}`;
      case 'read':
        return `Read ${baseTime}${recipientName ? ` by ${recipientName}` : ''}`;
      case 'failed':
        return `Failed to send ${baseTime}. Tap to retry.`;
      default:
        return `Message status: ${status}`;
    }
  };

  return (
    <TooltipProvider>
      <Tooltip delayDuration={300}>
        <TooltipTrigger asChild>
          <div className="cursor-help">
            <MessageStatusIndicator 
              status={status}
              isEncrypted={isEncrypted}
              size="sm"
            />
          </div>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs">
          <div className="text-center">
            <p className="text-sm">{getTooltipContent()}</p>
            {isEncrypted && (
              <p className="text-xs text-muted-foreground mt-1">
                🔒 End-to-end encrypted
              </p>
            )}
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}