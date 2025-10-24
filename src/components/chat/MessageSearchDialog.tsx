import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatDistanceToNow } from 'date-fns';

interface SearchResult {
  id: string;
  content: string;
  timestamp: Date;
  senderId: string;
}

interface MessageSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSearch: (query: string) => void;
  searchResults: SearchResult[];
  isSearching: boolean;
  onResultClick?: (result: SearchResult) => void;
}

export function MessageSearchDialog({
  open,
  onOpenChange,
  onSearch,
  searchResults,
  isSearching,
  onResultClick
}: MessageSearchDialogProps) {
  const [query, setQuery] = useState('');

  const handleSearch = (value: string) => {
    setQuery(value);
    if (value.trim()) {
      onSearch(value);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Search Messages</DialogTitle>
        </DialogHeader>
        
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search for messages..."
            value={query}
            onChange={(e) => handleSearch(e.target.value)}
            className="pl-9 pr-9"
          />
          {query && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleSearch('')}
              className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 p-0"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        <ScrollArea className="h-[400px] mt-4">
          {isSearching ? (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              Searching...
            </div>
          ) : searchResults.length > 0 ? (
            <div className="space-y-2">
              {searchResults.map((result) => (
                <div
                  key={result.id}
                  onClick={() => onResultClick?.(result)}
                  className="p-3 rounded-lg border border-border hover:bg-accent cursor-pointer transition-colors"
                >
                  <p className="text-sm line-clamp-2">{result.content}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {formatDistanceToNow(result.timestamp, { addSuffix: true })}
                  </p>
                </div>
              ))}
            </div>
          ) : query ? (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              No messages found
            </div>
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              Enter a search query to find messages
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
