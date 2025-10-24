import { useState } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ChevronDown, Circle } from 'lucide-react';
import { UserStatus } from '@/hooks/use-user-status';

interface StatusSelectorProps {
  currentStatus: UserStatus;
  currentMessage: string;
  onStatusChange: (status: UserStatus, message?: string) => void;
}

export function StatusSelector({
  currentStatus,
  currentMessage,
  onStatusChange
}: StatusSelectorProps) {
  const [customMessage, setCustomMessage] = useState(currentMessage);
  const [isEditingMessage, setIsEditingMessage] = useState(false);

  const statuses: { value: UserStatus; label: string; color: string }[] = [
    { value: 'online', label: 'Online', color: 'bg-online' },
    { value: 'away', label: 'Away', color: 'bg-away' },
    { value: 'offline', label: 'Offline', color: 'bg-offline' }
  ];

  const currentStatusInfo = statuses.find(s => s.value === currentStatus);

  const handleStatusChange = (status: UserStatus) => {
    onStatusChange(status, customMessage);
  };

  const handleMessageUpdate = () => {
    onStatusChange(currentStatus, customMessage);
    setIsEditingMessage(false);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-2">
          <Circle className={`h-2 w-2 fill-current ${currentStatusInfo?.color}`} />
          <span className="text-sm">{currentStatusInfo?.label}</span>
          <ChevronDown className="h-3 w-3" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 bg-background border-border">
        {statuses.map((status) => (
          <DropdownMenuItem
            key={status.value}
            onClick={() => handleStatusChange(status.value)}
            className="cursor-pointer"
          >
            <Circle className={`mr-2 h-2 w-2 fill-current ${status.color}`} />
            {status.label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        {isEditingMessage ? (
          <div className="p-2 space-y-2">
            <Input
              placeholder="Status message..."
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleMessageUpdate();
                if (e.key === 'Escape') setIsEditingMessage(false);
              }}
              autoFocus
            />
            <div className="flex gap-2">
              <Button size="sm" onClick={handleMessageUpdate} className="flex-1">
                Save
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsEditingMessage(false)}
                className="flex-1"
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <DropdownMenuItem
            onClick={() => setIsEditingMessage(true)}
            className="cursor-pointer"
          >
            <span className="text-sm text-muted-foreground">
              {customMessage || 'Set status message...'}
            </span>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
