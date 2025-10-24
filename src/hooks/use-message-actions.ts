import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { messageManager } from '@/lib/messaging/message-manager';
import { encryptedStorage } from '@/lib/storage/encrypted-storage';

export interface Message {
  id: string;
  messageHash: string;
  senderId: string;
  content: string;
  timestamp: Date;
  type: 'text' | 'file';
  fileName?: string;
  fileSize?: number;
}

export function useMessageActions(deviceId: string) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Message[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const deleteMessageLocally = async (messageHash: string) => {
    try {
      const { error } = await supabase
        .from('message_deletions')
        .insert({
          message_hash: messageHash,
          deleted_by_device_id: deviceId,
          deletion_type: 'local'
        });

      if (error) throw error;

      toast.success('Message deleted locally');
      return true;
    } catch (error) {
      console.error('Error deleting message:', error);
      toast.error('Failed to delete message');
      return false;
    }
  };

  const deleteMessageForEveryone = async (messageHash: string, conversationId: string) => {
    try {
      // Send deletion request to other party as a special message
      await messageManager.sendMessage(
        conversationId,
        JSON.stringify({ type: 'deletion', messageHash, deletionType: 'remote' }),
        'text'
      );

      // Mark as deleted locally
      const { error } = await supabase
        .from('message_deletions')
        .insert({
          message_hash: messageHash,
          deleted_by_device_id: deviceId,
          deletion_type: 'remote'
        });

      if (error) throw error;

      toast.success('Message deleted for everyone');
      return true;
    } catch (error) {
      console.error('Error deleting message for everyone:', error);
      toast.error('Failed to delete message');
      return false;
    }
  };

  const forwardMessage = async (message: Message, targetConversationId: string) => {
    try {
      await messageManager.sendMessage(
        targetConversationId,
        `[Forwarded] ${message.content}`,
        'text'
      );

      toast.success('Message forwarded');
      return true;
    } catch (error) {
      console.error('Error forwarding message:', error);
      toast.error('Failed to forward message');
      return false;
    }
  };

  const copyMessage = (message: Message) => {
    try {
      navigator.clipboard.writeText(message.content);
      toast.success('Message copied to clipboard');
      return true;
    } catch (error) {
      console.error('Error copying message:', error);
      toast.error('Failed to copy message');
      return false;
    }
  };

  const searchMessages = async (query: string) => {
    setIsSearching(true);
    setSearchQuery(query);

    try {
      // For now, we'll search through all contacts
      // In a real implementation, we'd want to optimize this
      const contacts = await encryptedStorage.getContacts();
      const results: Message[] = [];

      for (const contact of contacts) {
        try {
          const messages = await encryptedStorage.getMessages(contact.id);
          messages.forEach((msg: any) => {
            if (msg.content?.toLowerCase().includes(query.toLowerCase())) {
              results.push({
                id: msg.id,
                messageHash: msg.id,
                senderId: msg.sender,
                content: msg.content,
                timestamp: new Date(msg.timestamp),
                type: msg.type
              });
            }
          });
        } catch (err) {
          // Skip if conversation doesn't exist
          console.warn(`Could not search messages for contact ${contact.id}`, err);
        }
      }

      setSearchResults(results);
    } catch (error) {
      console.error('Error searching messages:', error);
      toast.error('Failed to search messages');
    } finally {
      setIsSearching(false);
    }
  };

  const exportChat = async (conversationId: string, contactName: string) => {
    try {
      const messages = await encryptedStorage.getMessages(conversationId);

      const exportData = messages.map((msg: any) => ({
        timestamp: new Date(msg.timestamp).toLocaleString(),
        sender: msg.sender === deviceId ? 'You' : contactName,
        message: msg.content,
        type: msg.type
      }));

      const blob = new Blob([JSON.stringify(exportData, null, 2)], { 
        type: 'application/json' 
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `chat-${contactName}-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);

      toast.success('Chat exported successfully');
      return true;
    } catch (error) {
      console.error('Error exporting chat:', error);
      toast.error('Failed to export chat');
      return false;
    }
  };

  return {
    deleteMessageLocally,
    deleteMessageForEveryone,
    forwardMessage,
    copyMessage,
    searchMessages,
    searchQuery,
    searchResults,
    isSearching,
    exportChat
  };
}
