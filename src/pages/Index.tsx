import React, { useState, useEffect } from 'react';
import { Sidebar } from '@/components/chat/Sidebar';
import { ChatArea } from '@/components/chat/ChatArea';
import { WelcomeScreen } from '@/components/chat/WelcomeScreen';
import { IdentitySetup } from '@/components/identity/IdentitySetup';
import { identityManager, Identity, Contact } from '@/lib/identity/identity-manager';
import { NotificationCenter } from '@/components/notifications/NotificationCenter';
import { useNotifications } from '@/hooks/use-notifications';
import { useKeyboardNavigation } from '@/hooks/use-keyboard-navigation';
import { MessageSearchDialog } from '@/components/chat/MessageSearchDialog';
import { Button } from '@/components/ui/button';
import { Settings } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AccessibilitySettings } from '@/components/accessibility/AccessibilitySettings';

const Index = () => {
  const [selectedContact, setSelectedContact] = useState<string | null>(null);
  const [currentIdentity, setCurrentIdentity] = useState<Identity | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const { requestPermission } = useNotifications();

  // Request notification permission on mount
  useEffect(() => {
    requestPermission();
  }, [requestPermission]);

  // Global keyboard shortcuts
  useKeyboardNavigation({
    shortcuts: [
      {
        key: 'k',
        ctrl: true,
        meta: true,
        handler: () => setSearchOpen(true),
        description: 'Open search',
      },
    ],
  });

  const handleSearch = async (query: string) => {
    // Begin searching across all conversations for the provided query. This
    // function will query the encrypted storage for each known contact and
    // return any messages whose plaintext content contains the search term.
    setIsSearching(true);

    // Normalise the search term to lower case for case–insensitive matching
    const trimmed = query.trim();
    if (!trimmed || !currentIdentity) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    try {
      // Dynamically import encryptedStorage to avoid pulling it into the main bundle
      const { encryptedStorage } = await import('@/lib/storage/encrypted-storage');

      // Ensure the storage backend has been initialised. Repeated calls are safe.
      await encryptedStorage.initialize();

      const lowerQuery = trimmed.toLowerCase();
      const results: any[] = [];

      // Iterate over all known contacts and inspect their conversation histories. The
      // conversation ID is derived from the current device ID and the contact ID,
      // sorted lexicographically to mirror the offline message manager logic.
      for (const contact of contacts) {
        try {
          const convoId = [currentIdentity.id, contact.id].sort().join('-');
          const messages = await encryptedStorage.getMessages(convoId);
          messages.forEach((msg: any) => {
            // Extract searchable fields. encryptedContent holds the message text
            // (it may be encrypted in a real implementation) while metadata
            // contains auxiliary fields such as file names, reply content and
            // arbitrary key/value pairs. We search across all string fields in
            // metadata to catch file names and other info.
            const content: string = msg.encryptedContent || '';
            const searchable: string[] = [content];
            if (msg.metadata && typeof msg.metadata === 'object') {
              Object.values(msg.metadata).forEach((val) => {
                if (typeof val === 'string') {
                  searchable.push(val);
                }
              });
            }
            // Match if any field contains the search term
            if (searchable.some(field => field.toLowerCase().includes(lowerQuery))) {
              results.push({
                id: msg.id,
                content,
                timestamp: new Date(msg.timestamp),
                senderId: msg.sender
              });
            }
          });
        } catch (err) {
          // Skip conversations that fail to load; they may not exist yet.
          console.warn('Failed to search messages for contact', contact.id, err);
        }
      }

      setSearchResults(results);
    } catch (error) {
      console.error('Error searching messages:', error);
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    const initializeApp = async () => {
      try {
        // Initialize encrypted storage
        const { encryptedStorage } = await import('@/lib/storage/encrypted-storage');
        await encryptedStorage.initialize();
        
        // Load identity
        const identity = await identityManager.loadIdentity();
        setCurrentIdentity(identity);
        
        if (identity) {
          // Initialize offline message manager
          const { offlineMessageManager } = await import('@/lib/messaging/offline-message-manager');
          await offlineMessageManager.initialize();
          
          // Load contacts
          const loadedContacts = await identityManager.getContacts();
          setContacts(loadedContacts);
        }
      } catch (error) {
        console.error('Failed to initialize app:', error);
      } finally {
        setIsLoading(false);
      }
    };

    initializeApp();
  }, []);

  const handleIdentityCreated = (identity: Identity) => {
    setCurrentIdentity(identity);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background to-muted">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading SecureChat...</p>
        </div>
      </div>
    );
  }

  if (!currentIdentity) {
    return <IdentitySetup onIdentityCreated={handleIdentityCreated} />;
  }

  const selectedContactData = contacts.find(c => c.id === selectedContact);

  return (
    <div className="min-h-screen w-full bg-background">
      <div className="flex h-screen">
        {/* Sidebar */}
        <div className="w-80 bg-sidebar-background border-r border-border flex-shrink-0">
          <Sidebar 
            contacts={contacts.map(contact => ({
              id: contact.id,
              name: contact.displayName,
              status: 'offline' as const,
              lastMessage: undefined,
              lastMessageTime: undefined,
              unreadCount: 0,
              verified: contact.verified
            }))}
            selectedContact={selectedContact}
            onSelectContact={setSelectedContact}
            currentIdentity={currentIdentity}
            onContactsUpdate={setContacts}
          />
        </div>

        {/* Main Chat Area */}
        <div className="flex-1 flex flex-col bg-chat-background">
          {/* Header with notifications and settings */}
          <header className="h-14 border-b flex items-center justify-end px-4 gap-2 bg-background">
            <NotificationCenter />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSettingsOpen(true)}
              aria-label="Settings"
            >
              <Settings className="h-5 w-5" />
            </Button>
          </header>

          {/* Chat content */}
          <div className="flex-1 overflow-hidden">
            {selectedContactData ? (
              <ChatArea contact={{
                id: selectedContactData.id,
                name: selectedContactData.displayName,
                status: 'offline' as const,
                verified: selectedContactData.verified
              }} />
            ) : (
              <WelcomeScreen />
            )}
          </div>
        </div>
      </div>

      {/* Search Dialog */}
      <MessageSearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onSearch={handleSearch}
        searchResults={searchResults}
        isSearching={isSearching}
      />

      {/* Settings Dialog */}
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Settings & Accessibility</DialogTitle>
          </DialogHeader>
          <AccessibilitySettings />
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Index;