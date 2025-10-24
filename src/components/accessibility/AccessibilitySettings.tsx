import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAccessibility } from '@/hooks/use-accessibility';
import { Eye, Type, Zap, Volume2, Sun, Moon, Laptop } from 'lucide-react';
import { useTheme } from 'next-themes';

export function AccessibilitySettings() {
  const { settings, updateSettings } = useAccessibility();
  const { theme: currentTheme = 'system', setTheme } = useTheme();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Eye className="h-5 w-5" />
          Accessibility Settings
        </CardTitle>
        <CardDescription>
          Customize the interface for better accessibility
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Theme Toggle */}
        <div className="space-y-3">
          <Label className="flex items-center gap-2">
            {/* Icons representing System, Light, Dark themes */}
            <Laptop className="h-4 w-4" />
            Theme
          </Label>
          {/* We use a radio group here rather than a toggle so screen readers and
              keyboard users can clearly understand the available options. */}
          <RadioGroup
            value={currentTheme}
            onValueChange={(value: string) => {
              // Persist theme selection using next-themes. valid values are
              // 'light', 'dark' or 'system'. Invalid values fall back to 'system'.
              if (['light', 'dark', 'system'].includes(value)) {
                setTheme(value as any);
              }
            }}
            className="grid grid-cols-3 gap-2"
          >
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="system" id="theme-system" />
              <Label htmlFor="theme-system" className="font-normal cursor-pointer">
                <Laptop className="inline-block h-3.5 w-3.5 mr-1" /> System
              </Label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="light" id="theme-light" />
              <Label htmlFor="theme-light" className="font-normal cursor-pointer">
                <Sun className="inline-block h-3.5 w-3.5 mr-1" /> Light
              </Label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="dark" id="theme-dark" />
              <Label htmlFor="theme-dark" className="font-normal cursor-pointer">
                <Moon className="inline-block h-3.5 w-3.5 mr-1" /> Dark
              </Label>
            </div>
          </RadioGroup>
        </div>
        {/* High Contrast Mode */}
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label htmlFor="high-contrast" className="flex items-center gap-2">
              <Eye className="h-4 w-4" />
              High Contrast Mode
            </Label>
            <p className="text-sm text-muted-foreground">
              Increases contrast for better visibility
            </p>
          </div>
          <Switch
            id="high-contrast"
            checked={settings.highContrast}
            onCheckedChange={(checked) =>
              updateSettings({ highContrast: checked })
            }
            aria-label="Toggle high contrast mode"
          />
        </div>

        {/* Font Size */}
        <div className="space-y-3">
          <Label className="flex items-center gap-2">
            <Type className="h-4 w-4" />
            Font Size
          </Label>
          <RadioGroup
            value={settings.fontSize}
            onValueChange={(value) =>
              updateSettings({ fontSize: value as any })
            }
            className="grid grid-cols-2 gap-2"
          >
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="small" id="font-small" />
              <Label htmlFor="font-small" className="font-normal cursor-pointer">
                Small (14px)
              </Label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="medium" id="font-medium" />
              <Label htmlFor="font-medium" className="font-normal cursor-pointer">
                Medium (16px)
              </Label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="large" id="font-large" />
              <Label htmlFor="font-large" className="font-normal cursor-pointer">
                Large (18px)
              </Label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="x-large" id="font-xlarge" />
              <Label htmlFor="font-xlarge" className="font-normal cursor-pointer">
                X-Large (20px)
              </Label>
            </div>
          </RadioGroup>
        </div>

        {/* Reduced Motion */}
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label htmlFor="reduced-motion" className="flex items-center gap-2">
              <Zap className="h-4 w-4" />
              Reduce Motion
            </Label>
            <p className="text-sm text-muted-foreground">
              Minimizes animations and transitions
            </p>
          </div>
          <Switch
            id="reduced-motion"
            checked={settings.reducedMotion}
            onCheckedChange={(checked) =>
              updateSettings({ reducedMotion: checked })
            }
            aria-label="Toggle reduced motion"
          />
        </div>

        {/* Screen Reader Announcements */}
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label htmlFor="screen-reader" className="flex items-center gap-2">
              <Volume2 className="h-4 w-4" />
              Screen Reader Announcements
            </Label>
            <p className="text-sm text-muted-foreground">
              Enable announcements for screen readers
            </p>
          </div>
          <Switch
            id="screen-reader"
            checked={settings.screenReaderAnnouncements}
            onCheckedChange={(checked) =>
              updateSettings({ screenReaderAnnouncements: checked })
            }
            aria-label="Toggle screen reader announcements"
          />
        </div>
      </CardContent>
    </Card>
  );
}
