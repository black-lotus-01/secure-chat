import React, { useState, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/checkbox';
import { 
  Download, 
  Upload, 
  Shield, 
  AlertTriangle, 
  CheckCircle, 
  FileArchive,
  Clock,
  HardDrive
} from 'lucide-react';
import { BackupRestoreManager } from '@/lib/crypto/backup-restore';
import { SecureKeyStorage } from '@/lib/crypto/secure-key-storage';
import { useToast } from '@/hooks/use-toast';

interface BackupRestoreManagerProps {
  storage: SecureKeyStorage;
}

export function BackupRestoreManagerComponent({ storage }: BackupRestoreManagerProps) {
  const [backupManager] = useState(() => new BackupRestoreManager(storage));
  const [isCreatingBackup, setIsCreatingBackup] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [backupProgress, setBackupProgress] = useState(0);
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [restorePassphrase, setRestorePassphrase] = useState('');
  const [backupFile, setBackupFile] = useState<File | null>(null);
  const [backupData, setBackupData] = useState('');
  const [includeFeatures, setIncludeFeatures] = useState({
    keys: true,
    metadata: true,
    settings: true
  });
  const [restoreOptions, setRestoreOptions] = useState({
    validateIntegrity: true,
    preserveExistingKeys: false,
    mergeStrategy: 'replace' as 'replace' | 'skip' | 'rename'
  });
  const [estimatedSize, setEstimatedSize] = useState<any>(null);
  const { toast } = useToast();

  const estimateBackupSize = useCallback(async () => {
    try {
      const estimate = await backupManager.estimateBackupSize();
      setEstimatedSize(estimate);
    } catch (error) {
      toast({
        title: "Estimation Failed",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive",
      });
    }
  }, [backupManager, toast]);

  const createBackup = useCallback(async () => {
    if (!backupPassphrase) {
      toast({
        title: "Passphrase Required",
        description: "Please enter a strong backup passphrase",
        variant: "destructive",
      });
      return;
    }

    setIsCreatingBackup(true);
    setBackupProgress(0);

    try {
      // Simulate progress updates
      const progressInterval = setInterval(() => {
        setBackupProgress(prev => Math.min(prev + 10, 90));
      }, 200);

      const features = Object.entries(includeFeatures)
        .filter(([, included]) => included)
        .map(([feature]) => feature);

      const backup = await backupManager.createBackup(backupPassphrase, features);
      
      clearInterval(progressInterval);
      setBackupProgress(100);

      // Download backup file
      const filename = backupManager.generateBackupFilename();
      const blob = new Blob([backup], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);

      toast({
        title: "Backup Created",
        description: `Backup saved as ${filename}`,
      });
    } catch (error) {
      toast({
        title: "Backup Failed",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setIsCreatingBackup(false);
      setBackupProgress(0);
    }
  }, [backupManager, backupPassphrase, includeFeatures, toast]);

  const handleFileUpload = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setBackupFile(file);
      const reader = new FileReader();
      reader.onload = (e) => {
        setBackupData(e.target?.result as string);
      };
      reader.readAsText(file);
    }
  }, []);

  const validateBackup = useCallback(async () => {
    if (!backupData || !restorePassphrase) {
      toast({
        title: "Missing Information",
        description: "Please select a backup file and enter the passphrase",
        variant: "destructive",
      });
      return;
    }

    try {
      const validation = await backupManager.validateBackup(backupData, restorePassphrase);
      
      if (validation.valid) {
        toast({
          title: "Valid Backup",
          description: `Backup contains ${validation.manifest?.keyCount} keys`,
        });
      } else {
        toast({
          title: "Invalid Backup",
          description: validation.errors.join(', '),
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Validation Failed",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive",
      });
    }
  }, [backupManager, backupData, restorePassphrase, toast]);

  const restoreBackup = useCallback(async () => {
    if (!backupData || !restorePassphrase) {
      toast({
        title: "Missing Information",
        description: "Please select a backup file and enter the passphrase",
        variant: "destructive",
      });
      return;
    }

    setIsRestoring(true);

    try {
      const result = await backupManager.restoreFromBackup(
        backupData,
        restorePassphrase,
        restoreOptions
      );

      if (result.success) {
        toast({
          title: "Restore Successful",
          description: `Restored ${result.keysRestored} keys, skipped ${result.keysSkipped}`,
        });
      } else {
        toast({
          title: "Restore Failed",
          description: result.errors.join(', '),
          variant: "destructive",
        });
      }

      if (result.warnings.length > 0) {
        toast({
          title: "Restore Warnings",
          description: result.warnings.join(', '),
          variant: "default",
        });
      }
    } catch (error) {
      toast({
        title: "Restore Failed",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setIsRestoring(false);
    }
  }, [backupManager, backupData, restorePassphrase, restoreOptions, toast]);

  React.useEffect(() => {
    estimateBackupSize();
  }, [estimateBackupSize]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileArchive className="h-5 w-5" />
            Backup & Restore Manager
          </CardTitle>
          <CardDescription>
            Create encrypted backups of your keys and restore from previous backups
          </CardDescription>
        </CardHeader>
      </Card>

      <Tabs defaultValue="backup" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="backup">Create Backup</TabsTrigger>
          <TabsTrigger value="restore">Restore Backup</TabsTrigger>
        </TabsList>

        <TabsContent value="backup" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Download className="h-4 w-4" />
                Create Encrypted Backup
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {estimatedSize && (
                <Alert>
                  <HardDrive className="h-4 w-4" />
                  <AlertDescription>
                    Estimated backup size: {Math.round(estimatedSize.estimatedSize / 1024)} KB 
                    ({estimatedSize.totalKeys} keys)
                  </AlertDescription>
                </Alert>
              )}

              <div className="space-y-2">
                <Label htmlFor="backup-passphrase">Backup Passphrase</Label>
                <Input
                  id="backup-passphrase"
                  type="password"
                  placeholder="Enter a strong passphrase (min 12 chars)"
                  value={backupPassphrase}
                  onChange={(e) => setBackupPassphrase(e.target.value)}
                />
                <p className="text-sm text-muted-foreground">
                  Use a strong passphrase with uppercase, lowercase, numbers, and symbols
                </p>
              </div>

              <div className="space-y-3">
                <Label>Include in Backup</Label>
                <div className="space-y-2">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="include-keys"
                      checked={includeFeatures.keys}
                      onCheckedChange={(checked) => 
                        setIncludeFeatures(prev => ({ ...prev, keys: !!checked }))
                      }
                    />
                    <Label htmlFor="include-keys">Cryptographic Keys</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="include-metadata"
                      checked={includeFeatures.metadata}
                      onCheckedChange={(checked) => 
                        setIncludeFeatures(prev => ({ ...prev, metadata: !!checked }))
                      }
                    />
                    <Label htmlFor="include-metadata">Key Metadata</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="include-settings"
                      checked={includeFeatures.settings}
                      onCheckedChange={(checked) => 
                        setIncludeFeatures(prev => ({ ...prev, settings: !!checked }))
                      }
                    />
                    <Label htmlFor="include-settings">Application Settings</Label>
                  </div>
                </div>
              </div>

              {isCreatingBackup && (
                <div className="space-y-2">
                  <Label>Backup Progress</Label>
                  <Progress value={backupProgress} className="w-full" />
                  <p className="text-sm text-muted-foreground">
                    Creating encrypted backup... {backupProgress}%
                  </p>
                </div>
              )}

              <Button 
                onClick={createBackup} 
                disabled={isCreatingBackup || !backupPassphrase}
                className="w-full"
              >
                <Download className="h-4 w-4 mr-2" />
                {isCreatingBackup ? 'Creating Backup...' : 'Create Backup'}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="restore" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Upload className="h-4 w-4" />
                Restore from Backup
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="backup-file">Select Backup File</Label>
                <Input
                  id="backup-file"
                  type="file"
                  accept=".sbak,.txt"
                  onChange={handleFileUpload}
                />
                {backupFile && (
                  <Badge variant="outline">
                    <Clock className="h-3 w-3 mr-1" />
                    {backupFile.name}
                  </Badge>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="restore-passphrase">Backup Passphrase</Label>
                <Input
                  id="restore-passphrase"
                  type="password"
                  placeholder="Enter backup passphrase"
                  value={restorePassphrase}
                  onChange={(e) => setRestorePassphrase(e.target.value)}
                />
              </div>

              <div className="space-y-3">
                <Label>Restore Options</Label>
                <div className="space-y-2">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="validate-integrity"
                      checked={restoreOptions.validateIntegrity}
                      onCheckedChange={(checked) => 
                        setRestoreOptions(prev => ({ ...prev, validateIntegrity: !!checked }))
                      }
                    />
                    <Label htmlFor="validate-integrity">Validate backup integrity</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="preserve-existing"
                      checked={restoreOptions.preserveExistingKeys}
                      onCheckedChange={(checked) => 
                        setRestoreOptions(prev => ({ ...prev, preserveExistingKeys: !!checked }))
                      }
                    />
                    <Label htmlFor="preserve-existing">Preserve existing keys</Label>
                  </div>
                </div>
              </div>

              <Alert>
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>
                  Warning: Restoring will replace existing keys unless preservation is enabled
                </AlertDescription>
              </Alert>

              <div className="flex space-x-2">
                <Button 
                  onClick={validateBackup} 
                  variant="outline"
                  disabled={!backupData || !restorePassphrase}
                  className="flex-1"
                >
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Validate
                </Button>
                <Button 
                  onClick={restoreBackup} 
                  disabled={isRestoring || !backupData || !restorePassphrase}
                  className="flex-1"
                >
                  <Upload className="h-4 w-4 mr-2" />
                  {isRestoring ? 'Restoring...' : 'Restore'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}