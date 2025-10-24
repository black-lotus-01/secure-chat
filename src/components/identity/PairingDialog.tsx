import React, { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { QrCode, Scan, Users, Copy, Check } from 'lucide-react';
import { QRCode } from './QRCode';
import { identityManager } from '@/lib/identity/identity-manager';
import { useToast } from '@/hooks/use-toast';

interface PairingDialogProps {
  children: React.ReactNode;
}

export function PairingDialog({ children }: PairingDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [scannedData, setScannedData] = useState('');
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const publicIdentity = identityManager.exportPublicIdentity();
  const qrData = publicIdentity ? JSON.stringify(publicIdentity) : '';

  const handleCopyQR = async () => {
    if (qrData) {
      await navigator.clipboard.writeText(qrData);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast({
        title: "Copied!",
        description: "QR code data copied to clipboard"
      });
    }
  };

  const handleAddContact = async () => {
    try {
      if (!scannedData.trim()) {
        toast({
          title: "No Data",
          description: "Please enter the pairing data",
          variant: "destructive"
        });
        return;
      }

      const contactData = JSON.parse(scannedData.trim());
      
      // Validate the data structure
      if (!contactData.displayName || !contactData.ed25519PublicKey || !contactData.x25519PublicKey || !contactData.fingerprint) {
        throw new Error('Invalid contact data format');
      }

      await identityManager.addContact(contactData);
      
      toast({
        title: "Contact Added",
        description: `${contactData.displayName} has been added to your contacts`
      });
      
      setScannedData('');
      setIsOpen(false);
    } catch (error) {
      console.error('Failed to add contact:', error);
      toast({
        title: "Error",
        description: "Invalid pairing data. Please check and try again.",
        variant: "destructive"
      });
    }
  };

  if (!publicIdentity) {
    return null;
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {children}
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2">
            <Users className="w-5 h-5" />
            <span>Add Contact</span>
          </DialogTitle>
          <DialogDescription>
            Share your QR code or scan a contact's code to start secure messaging
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="share" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="share" className="flex items-center space-x-2">
              <QrCode className="w-4 h-4" />
              <span>Share</span>
            </TabsTrigger>
            <TabsTrigger value="scan" className="flex items-center space-x-2">
              <Scan className="w-4 h-4" />
              <span>Add</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="share" className="space-y-4">
            <Card>
              <CardContent className="flex flex-col items-center space-y-4 p-6">
                <QRCode value={qrData} size={200} />
                <div className="text-center space-y-2">
                  <p className="font-medium">{publicIdentity.displayName}</p>
                  <p className="text-sm text-muted-foreground font-mono">
                    {publicIdentity.fingerprint}
                  </p>
                </div>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={handleCopyQR}
                  className="flex items-center space-x-2"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Copied!' : 'Copy Data'}</span>
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="scan" className="space-y-4">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="qr-data">Paste Contact's QR Data</Label>
                <Input
                  id="qr-data"
                  placeholder="Paste the copied QR code data here..."
                  value={scannedData}
                  onChange={(e) => setScannedData(e.target.value)}
                  className="min-h-[100px] font-mono text-sm"
                />
              </div>
              <Button 
                onClick={handleAddContact}
                disabled={!scannedData.trim()}
                className="w-full"
              >
                Add Contact
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}