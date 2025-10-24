import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Shield, Copy, Check, AlertTriangle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface FingerprintDisplayProps {
  fingerprint: string;
  contactName: string;
  verified: boolean;
  onVerify?: () => void;
}

export function FingerprintDisplay({ fingerprint, contactName, verified, onVerify }: FingerprintDisplayProps) {
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const handleCopy = async () => {
    await navigator.clipboard.writeText(fingerprint);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast({
      title: "Copied!",
      description: "Fingerprint copied to clipboard"
    });
  };

  const formatFingerprint = (fp: string) => {
    // Split into groups of 4 for better readability
    return fp.split(' ').map((group, index) => (
      <span key={index} className="font-mono text-sm">
        {group}
        {index < 4 && <span className="mx-2 text-muted-foreground">•</span>}
      </span>
    ));
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <Shield className={`w-5 h-5 ${verified ? 'text-green-500' : 'text-yellow-500'}`} />
          <span>Security Fingerprint</span>
        </CardTitle>
        <CardDescription>
          Verify this fingerprint matches {contactName}'s displayed fingerprint to ensure secure communication
        </CardDescription>
      </CardHeader>
      
      <CardContent className="space-y-4">
        <div className="bg-muted/50 p-4 rounded-lg">
          <div className="text-center space-y-2">
            <div className="text-lg leading-relaxed">
              {formatFingerprint(fingerprint)}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            {verified ? (
              <Badge variant="default" className="bg-green-500/10 text-green-700 border-green-500/20">
                <Shield className="w-3 h-3 mr-1" />
                Verified
              </Badge>
            ) : (
              <Badge variant="secondary" className="bg-yellow-500/10 text-yellow-700 border-yellow-500/20">
                <AlertTriangle className="w-3 h-3 mr-1" />
                Unverified
              </Badge>
            )}
          </div>
          
          <Button 
            variant="outline" 
            size="sm" 
            onClick={handleCopy}
            className="flex items-center space-x-2"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied!' : 'Copy'}</span>
          </Button>
        </div>

        {!verified && onVerify && (
          <div className="pt-2 border-t">
            <p className="text-sm text-muted-foreground mb-3">
              Compare this fingerprint with {contactName} in person or through a trusted channel. If they match, mark as verified.
            </p>
            <Button onClick={onVerify} className="w-full">
              Mark as Verified
            </Button>
          </div>
        )}

        <div className="text-xs text-muted-foreground">
          <p>🔐 This fingerprint is derived from {contactName}'s public encryption keys</p>
        </div>
      </CardContent>
    </Card>
  );
}