import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar } from './Avatar';
import { Input } from '@/components/ui/input';
import { Search, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Contact {
  id: string;
  name: string;
  deviceId: string;
  status?: 'online' | 'away' | 'offline';
}

interface ForwardMessageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contacts: Contact[];
  onForward: (contactIds: string[]) => void;
  messagePreview?: string;
}

export function ForwardMessageDialog({
  open,
  onOpenChange,
  contacts,
  onForward,
  messagePreview
}: ForwardMessageDialogProps) {
  const [selectedContacts, setSelectedContacts] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');

  const filteredContacts = contacts.filter(contact =>
    contact.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const toggleContact = (contactId: string) => {
    const newSelected = new Set(selectedContacts);
    if (newSelected.has(contactId)) {
      newSelected.delete(contactId);
    } else {
      newSelected.add(contactId);
    }
    setSelectedContacts(newSelected);
  };

  const handleForward = () => {
    onForward(Array.from(selectedContacts));
    setSelectedContacts(new Set());
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Forward Message</DialogTitle>
        </DialogHeader>

        {messagePreview && (
          <div className="p-3 bg-muted rounded-lg text-sm line-clamp-2">
            {messagePreview}
          </div>
        )}

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search contacts..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        <ScrollArea className="h-[300px]">
          <div className="space-y-1">
            {filteredContacts.map((contact) => (
              <button
                key={contact.id}
                onClick={() => toggleContact(contact.id)}
                className={cn(
                  "w-full flex items-center gap-3 p-3 rounded-lg transition-colors",
                  "hover:bg-accent",
                  selectedContacts.has(contact.id) && "bg-accent"
                )}
              >
                <Avatar
                  name={contact.name}
                  status={contact.status}
                  size="sm"
                  showStatus={false}
                />
                <span className="flex-1 text-left text-sm">{contact.name}</span>
                {selectedContacts.has(contact.id) && (
                  <Check className="h-4 w-4 text-primary" />
                )}
              </button>
            ))}
          </div>
        </ScrollArea>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={handleForward}
            disabled={selectedContacts.size === 0}
          >
            Forward to {selectedContacts.size} {selectedContacts.size === 1 ? 'contact' : 'contacts'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
