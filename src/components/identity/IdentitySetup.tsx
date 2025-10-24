import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { User, KeyRound, Shield } from 'lucide-react';
import { identityManager, Identity } from '@/lib/identity/identity-manager';
import { useToast } from '@/hooks/use-toast';

interface IdentitySetupProps {
  onIdentityCreated: (identity: Identity) => void;
}

export function IdentitySetup({ onIdentityCreated }: IdentitySetupProps) {
  const [displayName, setDisplayName] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const { toast } = useToast();

  const handleCreateIdentity = async () => {
    if (!displayName.trim()) {
      toast({
        title: "Name Required",
        description: "Please enter a display name for your identity.",
        variant: "destructive"
      });
      return;
    }

    setIsGenerating(true);
    
    try {
      const identity = await identityManager.generateIdentity(displayName.trim());
      
      toast({
        title: "Identity Created",
        description: "Your secure identity has been generated successfully.",
      });
      
      onIdentityCreated(identity);
    } catch (error) {
      console.error('Failed to create identity:', error);
      toast({
        title: "Error",
        description: "Failed to create identity. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-background to-muted">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mb-4">
            <Shield className="w-6 h-6 text-primary" />
          </div>
          <CardTitle className="text-2xl">Create Your Identity</CardTitle>
          <CardDescription>
            Generate a secure, encrypted identity for private messaging
          </CardDescription>
        </CardHeader>
        
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="displayName">Display Name</Label>
            <Input
              id="displayName"
              placeholder="Enter your name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreateIdentity()}
              disabled={isGenerating}
            />
          </div>

          <div className="bg-muted/50 p-4 rounded-lg space-y-3">
            <div className="flex items-center space-x-3 text-sm">
              <KeyRound className="w-4 h-4 text-primary" />
              <span>Ed25519/X25519 key pairs will be generated</span>
            </div>
            <div className="flex items-center space-x-3 text-sm">
              <User className="w-4 h-4 text-primary" />
              <span>Keys are stored encrypted on your device</span>
            </div>
            <div className="flex items-center space-x-3 text-sm">
              <Shield className="w-4 h-4 text-primary" />
              <span>Your fingerprint enables verification</span>
            </div>
          </div>

          <Button 
            onClick={handleCreateIdentity}
            disabled={isGenerating}
            className="w-full"
          >
            {isGenerating ? 'Generating Keys...' : 'Create Identity'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}