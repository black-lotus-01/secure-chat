import { cn } from "@/lib/utils";

interface AvatarProps {
  name: string;
  src?: string;
  status?: 'online' | 'away' | 'offline';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  showStatus?: boolean;
}

const sizeClasses = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm', 
  lg: 'h-12 w-12 text-base'
};

const statusClasses = {
  online: 'bg-online',
  away: 'bg-away',
  offline: 'bg-offline'
};

export function Avatar({ 
  name, 
  src, 
  status, 
  size = 'md', 
  className, 
  showStatus = true 
}: AvatarProps) {
  const initials = name
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className={cn("relative inline-block", className)}>
      <div className={cn(
        "rounded-full bg-primary text-primary-foreground font-medium",
        "flex items-center justify-center flex-shrink-0",
        "overflow-hidden border-2 border-background",
        sizeClasses[size]
      )}>
        {src ? (
          <img
            src={src}
            alt={name}
            className="h-full w-full object-cover"
          />
        ) : (
          <span>{initials}</span>
        )}
      </div>

      {status && showStatus && (
        <div className={cn(
          "absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-background",
          statusClasses[status]
        )} />
      )}
    </div>
  );
}