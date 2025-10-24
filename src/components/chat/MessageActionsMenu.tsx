import { useState } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { 
  MoreVertical, 
  Reply, 
  Forward, 
  Copy, 
  Trash2,
  MessageSquare
} from 'lucide-react';

interface MessageActionsMenuProps {
  messageId: string;
  messageHash: string;
  content: string;
  isSentByMe: boolean;
  onReply: () => void;
  onForward: () => void;
  onCopy: () => void;
  onDeleteLocally: () => void;
  onDeleteForEveryone?: () => void;
}

export function MessageActionsMenu({
  messageId,
  messageHash,
  content,
  isSentByMe,
  onReply,
  onForward,
  onCopy,
  onDeleteLocally,
  onDeleteForEveryone
}: MessageActionsMenuProps) {
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [deletionType, setDeletionType] = useState<'local' | 'everyone'>('local');

  const handleDeleteClick = (type: 'local' | 'everyone') => {
    setDeletionType(type);
    setShowDeleteDialog(true);
  };

  const handleConfirmDelete = () => {
    if (deletionType === 'local') {
      onDeleteLocally();
    } else {
      onDeleteForEveryone?.();
    }
    setShowDeleteDialog(false);
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <MoreVertical className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48 bg-background border-border">
          <DropdownMenuItem onClick={onReply} className="cursor-pointer">
            <Reply className="mr-2 h-4 w-4" />
            Reply
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onForward} className="cursor-pointer">
            <Forward className="mr-2 h-4 w-4" />
            Forward
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onCopy} className="cursor-pointer">
            <Copy className="mr-2 h-4 w-4" />
            Copy Text
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem 
            onClick={() => handleDeleteClick('local')} 
            className="cursor-pointer text-destructive focus:text-destructive"
          >
            <Trash2 className="mr-2 h-4 w-4" />
            Delete for Me
          </DropdownMenuItem>
          {isSentByMe && (
            <DropdownMenuItem 
              onClick={() => handleDeleteClick('everyone')} 
              className="cursor-pointer text-destructive focus:text-destructive"
            >
              <MessageSquare className="mr-2 h-4 w-4" />
              Delete for Everyone
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Message?</AlertDialogTitle>
            <AlertDialogDescription>
              {deletionType === 'local' 
                ? 'This message will be deleted from your device only.'
                : 'This message will be deleted for everyone in this conversation.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
