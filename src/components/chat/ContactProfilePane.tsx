import { useState } from 'react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Avatar } from './Avatar';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Shield,
  Pin,
  PinOff,
  Ban,
  Download,
  CheckCircle2,
  Clock,
  MessageSquare
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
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

// New imports for fingerprint verification
import { FingerprintVerificationDialog } from '@/components/identity/FingerprintVerificationDialog';
import { identityManager } from '@/lib/identity/identity-manager';
import { useToast } from '@/hooks/use-toast';

export interface ContactProfilePaneProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contact: {
    id: string;
    name: string;
    deviceId: string;
    verified: boolean;
    status?: 'online' | 'away' | 'offline';
    statusMessage?: string;
    lastSeen?: Date;
    fingerprint?: string;
  };
  isPinned: boolean;
  isBlocked: boolean;
  onPin: () => void;
  onUnpin: () => void;
  onBlock: () => void;
  onUnblock: () => void;
  onExportChat: () => void;
}

export function ContactProfilePane({
  open,
  onOpenChange,
  contact,
  isPinned,
  isBlocked,
  onPin,
  onUnpin,
  onBlock,
  onUnblock,
  onExportChat
}: ContactProfilePaneProps) {
  const [showBlockDialog, setShowBlockDialog] = useState(false);

  // State for fingerprint verification dialog
  const [showVerifyDialog, setShowVerifyDialog] = useState(false);
  const { toast } = useToast();

  // Get current identity fingerprint for comparison
  const myIdentity = identityManager.getCurrentIdentity();
  const myFingerprint = myIdentity?.fingerprint || '';

  const handleBlockClick = () => {
    if (isBlocked) {
      onUnblock();
    } else {
      setShowBlockDialog(true);
    }
  };

  const handleVerifyContact = async () => {
    try {
      await identityManager.verifyContact(contact.id);
      toast({
        title: 'Contact Verified',
        description: `${contact.name} is now marked as verified.`
      });
      // Update contact state locally (if possible)
      contact.verified = true;
      setShowVerifyDialog(false);
      // Optionally close the profile pane
      // onOpenChange(false);
    } catch (error) {
      console.error('Failed to verify contact:', error);
      toast({
        title: 'Error',
        description: 'Failed to mark contact as verified. Please try again.',
        variant: 'destructive'
      });
    }
  };

  const handleConfirmBlock = () => {
    onBlock();
    setShowBlockDialog(false);
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Contact Info</SheetTitle>
          </SheetHeader>

          <div className="mt-6 space-y-6">
            {/* Avatar and Name */}
            <div className="flex flex-col items-center text-center space-y-2">
              <Avatar
                name={contact.name}
                status={contact.status}
                size="lg"
              />
              <div>
                <h3 className="text-lg font-semibold">{contact.name}</h3>
                {contact.statusMessage && (
                  <p className="text-sm text-muted-foreground mt-1">
                    {contact.statusMessage}
                  </p>
                )}
              </div>
              
              {/* Verification Badge */}
              {contact.verified && (
                <Badge variant="secondary" className="gap-1">
                  <CheckCircle2 className="h-3 w-3" />
                  Verified
                </Badge>
              )}
            </div>

            <Separator />

            {/* Status Information */}
            <div className="space-y-3">
              <h4 className="text-sm font-medium">Status</h4>
              <div className="flex items-center gap-2 text-sm">
                <div className={`h-2 w-2 rounded-full ${
                  contact.status === 'online' ? 'bg-online' :
                  contact.status === 'away' ? 'bg-away' : 'bg-offline'
                }`} />
                <span className="capitalize text-muted-foreground">
                  {contact.status || 'Offline'}
                </span>
              </div>
              
              {contact.lastSeen && contact.status !== 'online' && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Clock className="h-4 w-4" />
                  Last seen {formatDistanceToNow(contact.lastSeen, { addSuffix: true })}
                </div>
              )}
            </div>

            {/* Fingerprint */}
            {contact.fingerprint && (
              <>
                <Separator />
                <div className="space-y-3">
                  <h4 className="text-sm font-medium flex items-center gap-2">
                    <Shield className="h-4 w-4" />
                    Security Fingerprint
                  </h4>
                  <code className="block text-xs bg-muted p-3 rounded-md font-mono break-all">
                    {contact.fingerprint}
                  </code>
                  {/* Verification actions */}
                  {!contact.verified && (
                    <div className="pt-2">
                      <p className="text-xs text-muted-foreground mb-2">
                        Compare this fingerprint with {contact.name}&apos;s device. If it matches exactly, verify the contact.
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowVerifyDialog(true)}
                      >
                        Verify Identity
                      </Button>
                    </div>
                  )}
                 </div>
               </>
             )}

            <Separator />

            {/* Actions */}
            <div className="space-y-2">
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={isPinned ? onUnpin : onPin}
              >
                {isPinned ? (
                  <>
                    <PinOff className="mr-2 h-4 w-4" />
                    Unpin Contact
                  </>
                ) : (
                  <>
                    <Pin className="mr-2 h-4 w-4" />
                    Pin Contact
                  </>
                )}
              </Button>

              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={onExportChat}
              >
                <Download className="mr-2 h-4 w-4" />
                Export Chat
              </Button>

              <Button
                variant={isBlocked ? "outline" : "destructive"}
                className="w-full justify-start"
                onClick={handleBlockClick}
              >
                <Ban className="mr-2 h-4 w-4" />
                {isBlocked ? 'Unblock Contact' : 'Block Contact'}
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Fingerprint Verification Dialog */}
      {contact && (
        <FingerprintVerificationDialog
          open={showVerifyDialog}
          onOpenChange={setShowVerifyDialog}
          contact={{ id: contact.id, displayName: contact.name, fingerprint: contact.fingerprint || '' }}
          myFingerprint={myFingerprint}
          onVerified={handleVerifyContact}
        />
      )}

      {/* Block Confirmation Dialog */}
      <AlertDialog open={showBlockDialog} onOpenChange={setShowBlockDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Block Contact?</AlertDialogTitle>
            <AlertDialogDescription>
              You will no longer receive messages from {contact.name}. They will not be notified that you've blocked them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmBlock} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Block
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
