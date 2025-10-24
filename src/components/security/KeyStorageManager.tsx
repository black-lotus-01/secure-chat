import { useState } from "react";
import { Lock, Shield, Key, HardDrive, Smartphone, Download, Upload, Trash2, Settings, CheckCircle, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useKeyStorage, useKeyDerivation } from "@/hooks/use-key-storage";
import { cn } from "@/lib/utils";

interface KeyStorageManagerProps {
  className?: string;
}

export function KeyStorageManager({ className }: KeyStorageManagerProps) {
  // Manage whether to initialize with a hardware‑backed master key. This
  // state must be declared before invoking useKeyStorage so that the hook
  // receives the current value at initialization time.
  const [useHardware, setUseHardware] = useState(false);

  // Initialize the secure key storage. The returned object includes
  // statistics, initialization status, and various key management actions.
  const {
    isInitialized,
    isHardwareBacked,
    storageStats,
    error,
    isLoading,
    isHardwareAvailable,
    initialize,
    getStoredKeys,
    removeKey,
    changeMasterPassword,
    exportBackup,
    importBackup,
    clearAll,
    clearError,
    // Pre‑key management functions (not currently used in this UI)
    generatePreKey,
    getCurrentPreKey,
    rotatePreKey,
    schedulePreKeyRotation,
    removePreKey
  } = useKeyStorage({ useHardwareKey: useHardware });

  // Hooks for key derivation benchmarking and error handling
  const {
    isLoading: isDerivationLoading,
    error: derivationError,
    benchmark,
    clearError: clearDerivationError
  } = useKeyDerivation();

  const [masterPassword, setMasterPassword] = useState("");
  const [showPasswordChange, setShowPasswordChange] = useState(false);
  const [showBackupExport, setShowBackupExport] = useState(false);
  const [showBackupImport, setShowBackupImport] = useState(false);
  
  // Password change form
  const [passwordChangeForm, setPasswordChangeForm] = useState({
    oldPassword: "",
    newPassword: "",
    confirmPassword: ""
  });

  // Backup forms
  const [backupPassword, setBackupPassword] = useState("");
  const [importData, setImportData] = useState("");
  const [exportedBackup, setExportedBackup] = useState("");

  // Benchmark results
  const [benchmarkResults, setBenchmarkResults] = useState<any>(null);

  const handleInitialize = async () => {
    if (!masterPassword.trim()) return;
    
    try {
      await initialize(masterPassword);
      setMasterPassword("");
    } catch (err) {
      console.error('Initialization failed:', err);
    }
  };

  const handlePasswordChange = async () => {
    if (passwordChangeForm.newPassword !== passwordChangeForm.confirmPassword) {
      return;
    }

    const success = await changeMasterPassword(
      passwordChangeForm.oldPassword,
      passwordChangeForm.newPassword
    );

    if (success) {
      setShowPasswordChange(false);
      setPasswordChangeForm({
        oldPassword: "",
        newPassword: "",
        confirmPassword: ""
      });
    }
  };

  const handleExportBackup = async () => {
    if (!backupPassword.trim()) return;

    const backup = await exportBackup(backupPassword);
    if (backup) {
      setExportedBackup(backup);
    }
  };

  const handleImportBackup = async () => {
    if (!importData.trim() || !backupPassword.trim()) return;

    const success = await importBackup(importData, backupPassword);
    if (success) {
      setShowBackupImport(false);
      setImportData("");
      setBackupPassword("");
    }
  };

  const handleBenchmark = async () => {
    try {
      const results = await benchmark();
      setBenchmarkResults(results);
    } catch (err) {
      console.error('Benchmark failed:', err);
    }
  };

  const downloadBackup = () => {
    if (!exportedBackup) return;

    const blob = new Blob([exportedBackup], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `key-backup-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const formatBytes = (bytes: number) => {
    const sizes = ['B', 'KB', 'MB', 'GB'];
    if (bytes === 0) return '0 B';
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
  };

  const storedKeys = isInitialized ? getStoredKeys() : [];

  return (
    <div className={cn("space-y-6", className)}>
      {/* Header */}
      <div className="flex items-center gap-3">
        <Shield className="h-6 w-6 text-primary" />
        <h2 className="text-2xl font-bold">Key Storage Manager</h2>
        {isInitialized && (
          <Badge variant={isHardwareBacked ? "default" : "secondary"}>
            {isHardwareBacked ? "Hardware-Backed" : "Software-Based"}
          </Badge>
        )}
      </div>

      {/* Error Display */}
      {(error || derivationError) && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            {error || derivationError}
            <Button
              variant="link"
              size="sm"
              onClick={error ? clearError : clearDerivationError}
              className="ml-2 h-auto p-0"
            >
              Dismiss
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {!isInitialized ? (
        /* Initialization */
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-5 w-5" />
              Initialize Secure Key Storage
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="master-password">Master Password</Label>
              <Input
                id="master-password"
                type="password"
                value={masterPassword}
                onChange={(e) => setMasterPassword(e.target.value)}
                placeholder="Enter a strong master password"
                className="mt-1"
              />
              <p className="text-sm text-muted-foreground mt-1">
                This password will encrypt all your stored keys. Make it strong and memorable.
              </p>
            </div>

            {isHardwareAvailable && (
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <Label htmlFor="hardware-key">Use Hardware Security</Label>
                  <p className="text-sm text-muted-foreground">
                    Enable biometric authentication (Touch ID, Face ID, Windows Hello)
                  </p>
                </div>
                <Switch
                  id="hardware-key"
                  checked={useHardware}
                  onCheckedChange={setUseHardware}
                />
              </div>
            )}

            <Button
              onClick={handleInitialize}
              disabled={!masterPassword.trim() || isLoading}
              className="w-full"
            >
              {isLoading ? "Initializing..." : "Initialize Storage"}
            </Button>

            {/* Benchmark */}
            <div className="pt-4 border-t">
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-medium">Performance Benchmark</h4>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleBenchmark}
                  disabled={isDerivationLoading}
                >
                  {isDerivationLoading ? "Running..." : "Run Benchmark"}
                </Button>
              </div>

              {benchmarkResults && (
                <div className="text-sm space-y-2">
                  <p className="font-medium">Recommended Settings:</p>
                  <ul className="text-muted-foreground space-y-1">
                    <li>• Iterations: {benchmarkResults.recommended.iterations}</li>
                    <li>• Memory: {Math.round(benchmarkResults.recommended.memory / 1024)} KB</li>
                    <li>• Target Time: ~500ms</li>
                  </ul>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        /* Management Interface */
        <div className="space-y-6">
          {/* Statistics */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <HardDrive className="h-5 w-5" />
                Storage Statistics
              </CardTitle>
            </CardHeader>
            <CardContent>
              {storageStats ? (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-primary">{storageStats.totalKeys}</div>
                    <div className="text-sm text-muted-foreground">Total Keys</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-green-600">{storageStats.hardwareBackedKeys}</div>
                    <div className="text-sm text-muted-foreground">Hardware-Backed</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-blue-600">{formatBytes(storageStats.storageUsed)}</div>
                    <div className="text-sm text-muted-foreground">Storage Used</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-purple-600">
                      {storageStats.lastActivity ? 
                        storageStats.lastActivity.toLocaleDateString() : 'Never'}
                    </div>
                    <div className="text-sm text-muted-foreground">Last Activity</div>
                  </div>
                </div>
              ) : (
                <p className="text-muted-foreground">Loading statistics...</p>
              )}
            </CardContent>
          </Card>

          {/* Stored Keys */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Key className="h-5 w-5" />
                Stored Keys ({storedKeys.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {storedKeys.length > 0 ? (
                <ScrollArea className="h-64">
                  <div className="space-y-3">
                    {storedKeys.map((key) => (
                      <div
                        key={key.id}
                        className="flex items-center justify-between p-3 border rounded"
                      >
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <h4 className="font-medium">{key.name}</h4>
                            {key.hardwareBacked && (
                              <Badge variant="outline" className="text-xs">
                                <Smartphone className="h-3 w-3 mr-1" />
                                Hardware
                              </Badge>
                            )}
                          </div>
                          <div className="text-sm text-muted-foreground">
                            {key.algorithm} • Created {key.createdAt.toLocaleDateString()}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            Last used: {key.lastUsed.toLocaleString()}
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeKey(key.id)}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              ) : (
                <p className="text-muted-foreground text-center py-8">
                  No keys stored yet
                </p>
              )}
            </CardContent>
          </Card>

          {/* Management Actions */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Settings className="h-5 w-5" />
                Management
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Change Password */}
                {!isHardwareBacked && (
                  <Dialog open={showPasswordChange} onOpenChange={setShowPasswordChange}>
                    <DialogTrigger asChild>
                      <Button variant="outline" className="w-full">
                        <Lock className="h-4 w-4 mr-2" />
                        Change Master Password
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Change Master Password</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-4">
                        <div>
                          <Label>Current Password</Label>
                          <Input
                            type="password"
                            value={passwordChangeForm.oldPassword}
                            onChange={(e) => setPasswordChangeForm(prev => ({
                              ...prev,
                              oldPassword: e.target.value
                            }))}
                          />
                        </div>
                        <div>
                          <Label>New Password</Label>
                          <Input
                            type="password"
                            value={passwordChangeForm.newPassword}
                            onChange={(e) => setPasswordChangeForm(prev => ({
                              ...prev,
                              newPassword: e.target.value
                            }))}
                          />
                        </div>
                        <div>
                          <Label>Confirm New Password</Label>
                          <Input
                            type="password"
                            value={passwordChangeForm.confirmPassword}
                            onChange={(e) => setPasswordChangeForm(prev => ({
                              ...prev,
                              confirmPassword: e.target.value
                            }))}
                          />
                        </div>
                        <Button
                          onClick={handlePasswordChange}
                          disabled={
                            !passwordChangeForm.oldPassword ||
                            !passwordChangeForm.newPassword ||
                            passwordChangeForm.newPassword !== passwordChangeForm.confirmPassword
                          }
                          className="w-full"
                        >
                          Change Password
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                )}

                {/* Export Backup */}
                <Dialog open={showBackupExport} onOpenChange={setShowBackupExport}>
                  <DialogTrigger asChild>
                    <Button variant="outline" className="w-full">
                      <Download className="h-4 w-4 mr-2" />
                      Export Backup
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Export Key Backup</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                      <div>
                        <Label>Backup Password</Label>
                        <Input
                          type="password"
                          value={backupPassword}
                          onChange={(e) => setBackupPassword(e.target.value)}
                          placeholder="Password to encrypt the backup"
                        />
                      </div>
                      
                      {!exportedBackup ? (
                        <Button
                          onClick={handleExportBackup}
                          disabled={!backupPassword.trim()}
                          className="w-full"
                        >
                          Create Backup
                        </Button>
                      ) : (
                        <div className="space-y-3">
                          <Alert>
                            <CheckCircle className="h-4 w-4" />
                            <AlertDescription>
                              Backup created successfully! Click download to save it.
                            </AlertDescription>
                          </Alert>
                          <Button onClick={downloadBackup} className="w-full">
                            <Download className="h-4 w-4 mr-2" />
                            Download Backup File
                          </Button>
                        </div>
                      )}
                    </div>
                  </DialogContent>
                </Dialog>

                {/* Import Backup */}
                <Dialog open={showBackupImport} onOpenChange={setShowBackupImport}>
                  <DialogTrigger asChild>
                    <Button variant="outline" className="w-full">
                      <Upload className="h-4 w-4 mr-2" />
                      Import Backup
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Import Key Backup</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                      <div>
                        <Label>Backup Data</Label>
                        <textarea
                          className="w-full min-h-[100px] px-3 py-2 border rounded resize-none text-sm"
                          value={importData}
                          onChange={(e) => setImportData(e.target.value)}
                          placeholder="Paste backup data here..."
                        />
                      </div>
                      <div>
                        <Label>Backup Password</Label>
                        <Input
                          type="password"
                          value={backupPassword}
                          onChange={(e) => setBackupPassword(e.target.value)}
                          placeholder="Password used to encrypt the backup"
                        />
                      </div>
                      <Button
                        onClick={handleImportBackup}
                        disabled={!importData.trim() || !backupPassword.trim()}
                        className="w-full"
                      >
                        Import Backup
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>

                {/* Clear All */}
                <Button
                  variant="destructive"
                  onClick={clearAll}
                  className="w-full md:col-span-2"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Clear All Data
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}