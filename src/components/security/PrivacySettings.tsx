import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { 
  Shield, 
  Timer, 
  Package, 
  Eye, 
  Route,
  Info,
  RefreshCw,
  Activity
} from 'lucide-react';
import { privacyManager, PrivacySettings as IPrivacySettings } from '@/lib/messaging/privacy-manager';
import { useToast } from '@/hooks/use-toast';

interface PrivacySettingsProps {
  className?: string;
}

export function PrivacySettings({ className }: PrivacySettingsProps) {
  const [settings, setSettings] = useState<IPrivacySettings>(privacyManager.getSettings());
  const [statistics, setStatistics] = useState(privacyManager.getStatistics());
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    const updateStats = () => {
      setStatistics(privacyManager.getStatistics());
    };

    // Update statistics every 10 seconds
    const interval = setInterval(updateStats, 10000);
    return () => clearInterval(interval);
  }, []);

  const handleSettingsChange = (newSettings: Partial<IPrivacySettings>) => {
    const updatedSettings = { ...settings, ...newSettings };
    setSettings(updatedSettings);
    privacyManager.updateSettings(newSettings);
    
    toast({
      title: "Privacy Settings Updated",
      description: "Your privacy preferences have been saved.",
    });
  };

  const resetToDefaults = () => {
    setIsLoading(true);
    const defaultSettings: IPrivacySettings = {
      messagePadding: {
        enabled: true,
        targetSize: 1024,
        randomPadding: true
      },
      trafficAnalysisProtection: {
        enabled: true,
        dummyMessages: true,
        dummyMessageInterval: 300000,
        batchMessages: true,
        batchSize: 5,
        batchDelay: 10000
      },
      metadataMinimization: {
        enabled: true,
        stripTimingMetadata: true,
        stripSizeMetadata: true,
        obfuscatePatterns: true
      },
      routing: {
        useRandomDelays: true,
        minDelay: 100,
        maxDelay: 2000,
        multiHopRouting: false
      }
    };
    
    setTimeout(() => {
      handleSettingsChange(defaultSettings);
      setIsLoading(false);
      toast({
        title: "Settings Reset",
        description: "Privacy settings have been reset to defaults.",
      });
    }, 500);
  };

  return (
    <div className={className}>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5" />
                Privacy & Security Settings
              </CardTitle>
              <CardDescription>
                Configure advanced privacy protections for your messages
              </CardDescription>
            </div>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={resetToDefaults}
              disabled={isLoading}
            >
              {isLoading ? (
                <RefreshCw className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <RefreshCw className="h-4 w-4 mr-2" />
              )}
              Reset to Defaults
            </Button>
          </div>
        </CardHeader>
        
        <CardContent>
          <Tabs defaultValue="padding" className="w-full">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="padding">Padding</TabsTrigger>
              <TabsTrigger value="traffic">Traffic</TabsTrigger>
              <TabsTrigger value="metadata">Metadata</TabsTrigger>
              <TabsTrigger value="routing">Routing</TabsTrigger>
            </TabsList>

            <TabsContent value="padding" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Package className="h-4 w-4" />
                    Message Padding
                  </CardTitle>
                  <CardDescription>
                    Hide message lengths by padding them to a fixed size
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="padding-enabled">Enable Message Padding</Label>
                    <Switch
                      id="padding-enabled"
                      checked={settings.messagePadding.enabled}
                      onCheckedChange={(checked) =>
                        handleSettingsChange({
                          messagePadding: { ...settings.messagePadding, enabled: checked }
                        })
                      }
                    />
                  </div>

                  {settings.messagePadding.enabled && (
                    <>
                      <div className="space-y-2">
                        <Label>Target Size (bytes)</Label>
                        <div className="flex items-center gap-4">
                          <Slider
                            value={[settings.messagePadding.targetSize]}
                            onValueChange={([value]) =>
                              handleSettingsChange({
                                messagePadding: { ...settings.messagePadding, targetSize: value }
                              })
                            }
                            min={512}
                            max={4096}
                            step={256}
                            className="flex-1"
                          />
                          <Input
                            type="number"
                            value={settings.messagePadding.targetSize}
                            onChange={(e) =>
                              handleSettingsChange({
                                messagePadding: { ...settings.messagePadding, targetSize: parseInt(e.target.value) }
                              })
                            }
                            className="w-20"
                            min={512}
                            max={4096}
                          />
                        </div>
                        <p className="text-sm text-muted-foreground">
                          Messages will be padded to this size. Larger sizes provide better privacy but use more bandwidth.
                        </p>
                      </div>

                      <div className="flex items-center justify-between">
                        <div>
                          <Label htmlFor="random-padding">Random Padding</Label>
                          <p className="text-sm text-muted-foreground">
                            Use random characters instead of null bytes
                          </p>
                        </div>
                        <Switch
                          id="random-padding"
                          checked={settings.messagePadding.randomPadding}
                          onCheckedChange={(checked) =>
                            handleSettingsChange({
                              messagePadding: { ...settings.messagePadding, randomPadding: checked }
                            })
                          }
                        />
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="traffic" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Activity className="h-4 w-4" />
                    Traffic Analysis Protection
                  </CardTitle>
                  <CardDescription>
                    Prevent traffic pattern analysis by obscuring message timing and batching
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="traffic-enabled">Enable Traffic Protection</Label>
                    <Switch
                      id="traffic-enabled"
                      checked={settings.trafficAnalysisProtection.enabled}
                      onCheckedChange={(checked) =>
                        handleSettingsChange({
                          trafficAnalysisProtection: { ...settings.trafficAnalysisProtection, enabled: checked }
                        })
                      }
                    />
                  </div>

                  {settings.trafficAnalysisProtection.enabled && (
                    <>
                      <Separator />
                      
                      <div className="flex items-center justify-between">
                        <div>
                          <Label htmlFor="dummy-messages">Send Dummy Messages</Label>
                          <p className="text-sm text-muted-foreground">
                            Send fake messages to obscure real communication patterns
                          </p>
                        </div>
                        <Switch
                          id="dummy-messages"
                          checked={settings.trafficAnalysisProtection.dummyMessages}
                          onCheckedChange={(checked) =>
                            handleSettingsChange({
                              trafficAnalysisProtection: { 
                                ...settings.trafficAnalysisProtection, 
                                dummyMessages: checked 
                              }
                            })
                          }
                        />
                      </div>

                      {settings.trafficAnalysisProtection.dummyMessages && (
                        <div className="space-y-2">
                          <Label>Dummy Message Interval (minutes)</Label>
                          <div className="flex items-center gap-4">
                            <Slider
                              value={[settings.trafficAnalysisProtection.dummyMessageInterval / 60000]}
                              onValueChange={([value]) =>
                                handleSettingsChange({
                                  trafficAnalysisProtection: { 
                                    ...settings.trafficAnalysisProtection, 
                                    dummyMessageInterval: value * 60000 
                                  }
                                })
                              }
                              min={1}
                              max={60}
                              step={1}
                              className="flex-1"
                            />
                            <Badge variant="secondary">
                              {Math.round(settings.trafficAnalysisProtection.dummyMessageInterval / 60000)}m
                            </Badge>
                          </div>
                        </div>
                      )}

                      <Separator />

                      <div className="flex items-center justify-between">
                        <div>
                          <Label htmlFor="batch-messages">Batch Messages</Label>
                          <p className="text-sm text-muted-foreground">
                            Group multiple messages together to obscure individual message timing
                          </p>
                        </div>
                        <Switch
                          id="batch-messages"
                          checked={settings.trafficAnalysisProtection.batchMessages}
                          onCheckedChange={(checked) =>
                            handleSettingsChange({
                              trafficAnalysisProtection: { 
                                ...settings.trafficAnalysisProtection, 
                                batchMessages: checked 
                              }
                            })
                          }
                        />
                      </div>

                      {settings.trafficAnalysisProtection.batchMessages && (
                        <>
                          <div className="space-y-2">
                            <Label>Batch Size</Label>
                            <div className="flex items-center gap-4">
                              <Slider
                                value={[settings.trafficAnalysisProtection.batchSize]}
                                onValueChange={([value]) =>
                                  handleSettingsChange({
                                    trafficAnalysisProtection: { 
                                      ...settings.trafficAnalysisProtection, 
                                      batchSize: value 
                                    }
                                  })
                                }
                                min={2}
                                max={20}
                                step={1}
                                className="flex-1"
                              />
                              <Badge variant="secondary">
                                {settings.trafficAnalysisProtection.batchSize}
                              </Badge>
                            </div>
                          </div>

                          <div className="space-y-2">
                            <Label>Batch Delay (seconds)</Label>
                            <div className="flex items-center gap-4">
                              <Slider
                                value={[settings.trafficAnalysisProtection.batchDelay / 1000]}
                                onValueChange={([value]) =>
                                  handleSettingsChange({
                                    trafficAnalysisProtection: { 
                                      ...settings.trafficAnalysisProtection, 
                                      batchDelay: value * 1000 
                                    }
                                  })
                                }
                                min={1}
                                max={60}
                                step={1}
                                className="flex-1"
                              />
                              <Badge variant="secondary">
                                {settings.trafficAnalysisProtection.batchDelay / 1000}s
                              </Badge>
                            </div>
                          </div>
                        </>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="metadata" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Eye className="h-4 w-4" />
                    Metadata Minimization
                  </CardTitle>
                  <CardDescription>
                    Reduce metadata leakage that could reveal usage patterns
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="metadata-enabled">Enable Metadata Minimization</Label>
                    <Switch
                      id="metadata-enabled"
                      checked={settings.metadataMinimization.enabled}
                      onCheckedChange={(checked) =>
                        handleSettingsChange({
                          metadataMinimization: { ...settings.metadataMinimization, enabled: checked }
                        })
                      }
                    />
                  </div>

                  {settings.metadataMinimization.enabled && (
                    <>
                      <Separator />
                      
                      <div className="flex items-center justify-between">
                        <div>
                          <Label htmlFor="strip-timing">Strip Timing Metadata</Label>
                          <p className="text-sm text-muted-foreground">
                            Round timestamps to prevent timing analysis
                          </p>
                        </div>
                        <Switch
                          id="strip-timing"
                          checked={settings.metadataMinimization.stripTimingMetadata}
                          onCheckedChange={(checked) =>
                            handleSettingsChange({
                              metadataMinimization: { 
                                ...settings.metadataMinimization, 
                                stripTimingMetadata: checked 
                              }
                            })
                          }
                        />
                      </div>

                      <div className="flex items-center justify-between">
                        <div>
                          <Label htmlFor="strip-size">Strip Size Metadata</Label>
                          <p className="text-sm text-muted-foreground">
                            Hide original message sizes after padding
                          </p>
                        </div>
                        <Switch
                          id="strip-size"
                          checked={settings.metadataMinimization.stripSizeMetadata}
                          onCheckedChange={(checked) =>
                            handleSettingsChange({
                              metadataMinimization: { 
                                ...settings.metadataMinimization, 
                                stripSizeMetadata: checked 
                              }
                            })
                          }
                        />
                      </div>

                      <div className="flex items-center justify-between">
                        <div>
                          <Label htmlFor="obfuscate-patterns">Obfuscate Usage Patterns</Label>
                          <p className="text-sm text-muted-foreground">
                            Add noise to prevent pattern recognition
                          </p>
                        </div>
                        <Switch
                          id="obfuscate-patterns"
                          checked={settings.metadataMinimization.obfuscatePatterns}
                          onCheckedChange={(checked) =>
                            handleSettingsChange({
                              metadataMinimization: { 
                                ...settings.metadataMinimization, 
                                obfuscatePatterns: checked 
                              }
                            })
                          }
                        />
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="routing" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Route className="h-4 w-4" />
                    Privacy-Preserving Routing
                  </CardTitle>
                  <CardDescription>
                    Configure routing delays and multi-hop communication
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label htmlFor="random-delays">Use Random Delays</Label>
                      <p className="text-sm text-muted-foreground">
                        Add random delays to message transmission
                      </p>
                    </div>
                    <Switch
                      id="random-delays"
                      checked={settings.routing.useRandomDelays}
                      onCheckedChange={(checked) =>
                        handleSettingsChange({
                          routing: { ...settings.routing, useRandomDelays: checked }
                        })
                      }
                    />
                  </div>

                  {settings.routing.useRandomDelays && (
                    <>
                      <div className="space-y-2">
                        <Label>Minimum Delay (ms)</Label>
                        <Input
                          type="number"
                          value={settings.routing.minDelay}
                          onChange={(e) =>
                            handleSettingsChange({
                              routing: { ...settings.routing, minDelay: parseInt(e.target.value) || 0 }
                            })
                          }
                          min={0}
                          max={5000}
                        />
                      </div>

                      <div className="space-y-2">
                        <Label>Maximum Delay (ms)</Label>
                        <Input
                          type="number"
                          value={settings.routing.maxDelay}
                          onChange={(e) =>
                            handleSettingsChange({
                              routing: { ...settings.routing, maxDelay: parseInt(e.target.value) || 1000 }
                            })
                          }
                          min={settings.routing.minDelay}
                          max={10000}
                        />
                      </div>
                    </>
                  )}

                  <Separator />

                  <div className="flex items-center justify-between">
                    <div>
                      <Label htmlFor="multi-hop">Multi-Hop Routing</Label>
                      <p className="text-sm text-muted-foreground">
                        Route messages through multiple relays (experimental)
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" className="text-xs">
                        Coming Soon
                      </Badge>
                      <Switch
                        id="multi-hop"
                        checked={settings.routing.multiHopRouting}
                        disabled={true}
                        onCheckedChange={(checked) =>
                          handleSettingsChange({
                            routing: { ...settings.routing, multiHopRouting: checked }
                          })
                        }
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          {/* Privacy Statistics */}
          <Card className="mt-6">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Info className="h-4 w-4" />
                Privacy Statistics
              </CardTitle>
              <CardDescription>
                Current privacy protection metrics
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div className="text-center">
                  <div className="text-2xl font-bold text-primary">
                    {statistics.messagesPadded}
                  </div>
                  <p className="text-sm text-muted-foreground">Messages Padded</p>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-primary">
                    {statistics.batchesSent}
                  </div>
                  <p className="text-sm text-muted-foreground">Batches Sent</p>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-primary">
                    {statistics.dummyMessagesSent}
                  </div>
                  <p className="text-sm text-muted-foreground">Dummy Messages</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </CardContent>
      </Card>
    </div>
  );
}