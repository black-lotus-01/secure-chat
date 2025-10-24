import { MessageSquare, Shield, Wifi, Key } from "lucide-react";
import { Button } from "@/components/ui/button";
// Use the placeholder illustration from the public directory. We avoid bundling
// nonexistent hero images which caused build failures. The image is served
// from the `public` folder and referenced by its absolute path at runtime.


export function WelcomeScreen() {
  return (
    <div className="flex flex-col items-center justify-center h-full p-8 text-center">
      <div className="max-w-2xl mx-auto">
        {/* Hero Image */}
        <div className="mb-8">
          <img
            src="/placeholder.svg"
            alt="Secure messaging illustration"
            className="w-64 h-64 mx-auto object-cover rounded-2xl shadow-medium"
          />
        </div>

        {/* Welcome Text */}
        <h1 className="text-2xl font-bold text-foreground mb-2">
          Welcome to SecureChat
        </h1>
        <p className="text-muted-foreground mb-8">
          Decentralized, end-to-end encrypted messaging for your local network.
          Select a contact from the sidebar to start a conversation.
        </p>

        {/* Features */}
        <div className="grid grid-cols-2 gap-4 mb-8 text-sm">
          <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
            <Shield className="h-5 w-5 text-primary flex-shrink-0" />
            <span className="text-muted-foreground">End-to-End Encrypted</span>
          </div>
          
          <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
            <Wifi className="h-5 w-5 text-primary flex-shrink-0" />
            <span className="text-muted-foreground">LAN Only</span>
          </div>
          
          <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
            <Key className="h-5 w-5 text-primary flex-shrink-0" />
            <span className="text-muted-foreground">Key Verification</span>
          </div>
          
          <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
            <MessageSquare className="h-5 w-5 text-primary flex-shrink-0" />
            <span className="text-muted-foreground">Offline Delivery</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3 justify-center">
          <Button variant="default">
            Add New Contact
          </Button>
          <Button variant="outline">
            Import Backup
          </Button>
        </div>

        {/* Status */}
        <div className="mt-8 text-xs text-muted-foreground">
          🟢 Connected to local network • 3 contacts available
        </div>
      </div>
    </div>
  );
}