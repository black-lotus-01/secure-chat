import { useEffect, useState } from 'react';
import { Avatar } from './Avatar';

interface TypingIndicatorProps {
  contactName: string;
  isVisible: boolean;
}

export function TypingIndicator({ contactName, isVisible }: TypingIndicatorProps) {
  const [dots, setDots] = useState('');

  useEffect(() => {
    if (!isVisible) {
      setDots('');
      return;
    }

    const interval = setInterval(() => {
      setDots(prev => {
        if (prev === '...') return '';
        return prev + '.';
      });
    }, 500);

    return () => clearInterval(interval);
  }, [isVisible]);

  if (!isVisible) return null;

  return (
    <div className="flex items-center gap-2 px-4 py-2 animate-fade-in">
      <Avatar name={contactName} size="sm" showStatus={false} />
      <div className="flex items-center gap-1 px-3 py-2 rounded-bubble bg-chat-bubble-other border border-border/50">
        <span className="text-sm text-muted-foreground">
          {contactName} is typing{dots}
        </span>
        <div className="flex gap-1 ml-2">
          <div className="w-2 h-2 bg-muted-foreground/60 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
          <div className="w-2 h-2 bg-muted-foreground/60 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
          <div className="w-2 h-2 bg-muted-foreground/60 rounded-full animate-bounce"></div>
        </div>
      </div>
    </div>
  );
}