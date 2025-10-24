import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Search, Plus, Settings, Shield, Pin } from 'lucide-react';
import { Avatar } from './Avatar';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { PairingDialog } from '@/components/identity/PairingDialog';
import { StatusSelector } from './StatusSelector';
import { Identity, Contact as IdentityContact } from '@/lib/identity/identity-manager';
import { useUserStatus } from '@/hooks/use-user-status';
import { useContactManagement } from '@/hooks/use-contact-management';

interface Contact {
  id: string;
  name: string;
  status: 'online' | 'away' | 'offline';
  lastMessage?: string;
  lastMessageTime?: string;
  unreadCount?: number;
  avatar?: string;
  verified?: boolean;
}

interface SidebarProps {
  contacts: Contact[];
  selectedContact: string | null;
  onSelectContact: (contactId: string) => void;
  currentIdentity: Identity;
  onContactsUpdate: (contacts: IdentityContact[]) => void;
}

export function Sidebar({ contacts, selectedContact, onSelectContact, currentIdentity, onContactsUpdate }: SidebarProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const { status, statusMessage, updateStatus } = useUserStatus(currentIdentity.id);
  const { pinnedContacts } = useContactManagement(currentIdentity.id);

  const pinnedContactIds = new Set(pinnedContacts.map(pc => pc.pinned_device_id));
  
  const filteredContacts = contacts.filter(contact =>
    contact.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const pinned = filteredContacts.filter(c => pinnedContactIds.has(c.id));
  const unpinned = filteredContacts.filter(c => !pinnedContactIds.has(c.id));

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-border">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-3">
            <Avatar name={currentIdentity.displayName} size="sm" status={status} />
            <div>
              <h2 className="font-semibold text-sidebar-foreground">{currentIdentity.displayName}</h2>
              <StatusSelector
                currentStatus={status}
                currentMessage={statusMessage}
                onStatusChange={updateStatus}
              />
            </div>
          </div>
          <div className="flex items-center space-x-1">
            <PairingDialog>
              <Button 
                variant="ghost" 
                size="icon"
                className="w-8 h-8 text-sidebar-muted-foreground hover:text-sidebar-foreground"
              >
                <Plus className="h-4 w-4" />
              </Button>
            </PairingDialog>
          <Button 
            variant="ghost" 
            size="icon"
            className="w-8 h-8 text-sidebar-muted-foreground hover:text-sidebar-foreground"
          >
            <Settings className="h-4 w-4" />
          </Button>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search contacts..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 bg-input border-border"
          />
        </div>
      </div>

      {/* Contact List */}
      <div className="flex-1 overflow-y-auto chat-scrollbar">
        {filteredContacts.length === 0 ? (
          <div className="p-4 text-center text-muted-foreground">
            No contacts found
          </div>
        ) : (
          <div className="p-2 space-y-4">
            {/* Pinned Contacts */}
            {pinned.length > 0 && (
              <div>
                <div className="px-3 py-1 text-xs font-medium text-muted-foreground flex items-center gap-2">
                  <Pin className="h-3 w-3" />
                  Pinned
                </div>
                {pinned.map(contact => (
                  <button
                    key={contact.id}
                    onClick={() => onSelectContact(contact.id)}
                    className={cn(
                      "w-full p-3 rounded-lg text-left hover:bg-sidebar-hover transition-colors",
                      "flex items-center gap-3 group",
                      selectedContact === contact.id && "bg-sidebar-active text-sidebar-active-foreground"
                    )}
                  >
                    <Avatar
                      name={contact.name}
                      status={contact.status}
                      src={contact.avatar}
                      size="md"
                    />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium text-sm truncate">
                          {contact.name}
                        </span>
                        {contact.verified && (
                          <Badge variant="default" className="bg-green-500/10 text-green-700 border-green-500/20 text-xs px-1.5 py-0.5 h-4">
                            <Shield className="h-2.5 w-2.5 mr-1" />
                            Verified
                          </Badge>
                        )}
                      </div>
                      
                      {contact.lastMessage && (
                        <p className="text-xs text-muted-foreground truncate">
                          {contact.lastMessage}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-1 flex-shrink-0">
                      {contact.lastMessageTime && (
                        <span className="text-xs text-muted-foreground">
                          {contact.lastMessageTime}
                        </span>
                      )}
                      {contact.unreadCount && contact.unreadCount > 0 && (
                        <Badge variant="default" className="h-5 min-w-5 text-xs px-1.5">
                          {contact.unreadCount > 99 ? '99+' : contact.unreadCount}
                        </Badge>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* All Contacts */}
            {unpinned.length > 0 && (
              <div>
                {pinned.length > 0 && (
                  <div className="px-3 py-1 text-xs font-medium text-muted-foreground">
                    All Contacts
                  </div>
                )}
                {unpinned.map(contact => (
                  <button
                    key={contact.id}
                    onClick={() => onSelectContact(contact.id)}
                    className={cn(
                      "w-full p-3 rounded-lg text-left hover:bg-sidebar-hover transition-colors",
                      "flex items-center gap-3 group",
                      selectedContact === contact.id && "bg-sidebar-active text-sidebar-active-foreground"
                    )}
                  >
                    <Avatar
                      name={contact.name}
                      status={contact.status}
                      src={contact.avatar}
                      size="md"
                    />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium text-sm truncate">
                          {contact.name}
                        </span>
                        {contact.verified && (
                          <Badge variant="default" className="bg-green-500/10 text-green-700 border-green-500/20 text-xs px-1.5 py-0.5 h-4">
                            <Shield className="h-2.5 w-2.5 mr-1" />
                            Verified
                          </Badge>
                        )}
                      </div>
                      
                      {contact.lastMessage && (
                        <p className="text-xs text-muted-foreground truncate">
                          {contact.lastMessage}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-1 flex-shrink-0">
                      {contact.lastMessageTime && (
                        <span className="text-xs text-muted-foreground">
                          {contact.lastMessageTime}
                        </span>
                      )}
                      {contact.unreadCount && contact.unreadCount > 0 && (
                        <Badge variant="default" className="h-5 min-w-5 text-xs px-1.5">
                          {contact.unreadCount > 99 ? '99+' : contact.unreadCount}
                        </Badge>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-border">
        <div className="text-xs text-muted-foreground text-center">
          🔐 End-to-end encrypted
        </div>
      </div>
    </div>
  );
}