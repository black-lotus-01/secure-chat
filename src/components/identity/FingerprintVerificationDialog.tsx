import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription as CardDesc } from '@/components/ui/card';

interface FingerprintVerificationDialogProps {
  /**
   * Whether the verification dialog is open
   */
  open: boolean;
  /**
   * Callback to change the open state
   */
  onOpenChange: (open: boolean) => void;
  /**
   * The contact to verify
   */
  contact: {
    id: string;
    displayName: string;
    fingerprint: string;
  };
  /**
   * The current device's fingerprint
   */
  myFingerprint: string;
  /**
   * Called when the user confirms that the fingerprints match
   */
  onVerified: () => void;
}

/**
 * FingerprintVerificationDialog presents two short authentication strings (SAS) to the user: one
 * representing their own device and another representing the contact. The user is instructed
 * to verbally or visually compare these strings with their contact. If they match exactly,
 * the user can confirm verification. This process mitigates man‑in‑the‑middle attacks by
 * ensuring both parties share the same cryptographic identity.
 */
export function FingerprintVerificationDialog({
  open,
  onOpenChange,
  contact,
  myFingerprint,
  onVerified
}: FingerprintVerificationDialogProps) {
  // If the current identity hasn't generated a fingerprint yet, we can't verify
  const hasMyFingerprint = Boolean(myFingerprint);

  const handleConfirm = () => {
    onVerified();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Verify Security Fingerprint</DialogTitle>
          <DialogDescription>
            Compare the fingerprints below with your contact. These short strings should be
            identical on both devices. Only confirm if they match exactly.
          </DialogDescription>
        </DialogHeader>
        <div className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Your Fingerprint</CardTitle>
              <CardDesc>This identifies your device</CardDesc>
            </CardHeader>
            <CardContent>
              {hasMyFingerprint ? (
                <code className="block text-sm bg-muted p-3 rounded-md font-mono break-all">
                  {myFingerprint}
                </code>
              ) : (
                <p className="text-sm text-destructive">Fingerprint not available. Please generate your identity first.</p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{contact.displayName}&apos;s Fingerprint</CardTitle>
              <CardDesc>This identifies your contact's device</CardDesc>
            </CardHeader>
            <CardContent>
              <code className="block text-sm bg-muted p-3 rounded-md font-mono break-all">
                {contact.fingerprint}
              </code>
            </CardContent>
          </Card>
          <p className="text-xs text-muted-foreground">
            Ensure you are communicating over a trusted channel (in person, voice call, etc.) when
            comparing these fingerprints. Never rely on unverified digital channels for this step.
          </p>
        </div>
        <DialogFooter className="mt-4 flex justify-end space-x-2">
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button
            onClick={handleConfirm}
            disabled={!hasMyFingerprint}
          >
            Confirm Match
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}