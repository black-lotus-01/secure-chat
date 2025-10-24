import { useState } from "react";
import { Wand2, Download, Loader2, Image as ImageIcon, Scissors } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { removeBackground, loadImage, processImage, convertImageFormat, resizeImage, compressImage } from "@/lib/files/image-processor";
import { cn } from "@/lib/utils";

interface ProcessedImage {
  blob: Blob;
  url: string;
  name: string;
  size: number;
  type: string;
}

interface ImageProcessorProps {
  file: File;
  onProcessed?: (processedImage: ProcessedImage) => void;
  className?: string;
}

export function ImageProcessor({
  file,
  onProcessed,
  className
}: ImageProcessorProps) {
  const [processedImage, setProcessedImage] = useState<ProcessedImage | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Processing options
  const [options, setOptions] = useState({
    resize: {
      enabled: false,
      width: 1920,
      height: 1080,
      maintainAspect: true
    },
    compress: {
      enabled: false,
      quality: 0.8,
      targetSizeKB: 500
    },
    convert: {
      enabled: false,
      format: 'jpeg' as 'jpeg' | 'png' | 'webp'
    },
    filters: {
      enabled: false,
      brightness: 100,
      contrast: 100,
      saturation: 100,
      blur: 0,
      sharpen: false
    },
    backgroundRemoval: false
  });

  const isImage = file.type.startsWith('image/');
  
  const formatFileSize = (bytes: number) => {
    const sizes = ['B', 'KB', 'MB', 'GB'];
    if (bytes === 0) return '0 B';
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
  };

  const generateFileName = (originalName: string, processing: string[]) => {
    const nameParts = originalName.split('.');
    const extension = nameParts.pop();
    const basename = nameParts.join('.');
    
    const suffix = processing.length > 0 ? `_${processing.join('_')}` : '_processed';
    const targetExtension = options.convert.enabled ? options.convert.format : extension;
    
    return `${basename}${suffix}.${targetExtension}`;
  };

  const processImageFile = async () => {
    if (!isImage) {
      setError('Only image files can be processed');
      return;
    }

    setIsProcessing(true);
    setError(null);

    try {
      const image = await loadImage(file);
      let resultBlob: Blob = file;
      const processingSteps: string[] = [];

      // Background removal (do this first as it's most destructive)
      if (options.backgroundRemoval) {
        resultBlob = await removeBackground(image, {
          maxDimension: Math.max(options.resize.width, options.resize.height),
          outputFormat: options.convert.enabled ? 
            (options.convert.format === 'jpeg' ? 'png' : options.convert.format) : 'png'
        });
        processingSteps.push('bg-removed');
      }

      // Resize
      if (options.resize.enabled) {
        const resizeFile = new File([resultBlob], file.name, { type: resultBlob.type });
        resultBlob = await resizeImage(
          resizeFile,
          options.resize.width,
          options.resize.height,
          options.compress.enabled ? options.compress.quality : 0.9
        );
        processingSteps.push('resized');
      }

      // Apply filters
      if (options.filters.enabled) {
        const tempImage = await loadImage(resultBlob);
        resultBlob = await processImage(tempImage, {
          filters: {
            brightness: options.filters.brightness,
            contrast: options.filters.contrast,
            saturation: options.filters.saturation,
            blur: options.filters.blur > 0 ? options.filters.blur : undefined,
            sharpen: options.filters.sharpen
          },
          quality: options.compress.enabled ? options.compress.quality : 0.9
        });
        processingSteps.push('filtered');
      }

      // Format conversion
      if (options.convert.enabled && !options.backgroundRemoval) {
        const convertFile = new File([resultBlob], file.name, { type: resultBlob.type });
        resultBlob = await convertImageFormat(
          convertFile,
          options.convert.format,
          options.compress.enabled ? options.compress.quality : 0.9
        );
        processingSteps.push('converted');
      }

      // Compression (do this last to get target file size)
      if (options.compress.enabled && options.compress.targetSizeKB > 0) {
        const compressFile = new File([resultBlob], file.name, { type: resultBlob.type });
        resultBlob = await compressImage(
          compressFile,
          options.compress.targetSizeKB
        );
        processingSteps.push('compressed');
      }

      const processedImageData: ProcessedImage = {
        blob: resultBlob,
        url: URL.createObjectURL(resultBlob),
        name: generateFileName(file.name, processingSteps),
        size: resultBlob.size,
        type: resultBlob.type
      };

      setProcessedImage(processedImageData);
      onProcessed?.(processedImageData);

    } catch (err) {
      console.error('Image processing failed:', err);
      setError(err instanceof Error ? err.message : 'Failed to process image');
    } finally {
      setIsProcessing(false);
    }
  };

  const downloadProcessedImage = () => {
    if (!processedImage) return;

    const link = document.createElement('a');
    link.href = processedImage.url;
    link.download = processedImage.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const resetOptions = () => {
    setOptions({
      resize: { enabled: false, width: 1920, height: 1080, maintainAspect: true },
      compress: { enabled: false, quality: 0.8, targetSizeKB: 500 },
      convert: { enabled: false, format: 'jpeg' },
      filters: { enabled: false, brightness: 100, contrast: 100, saturation: 100, blur: 0, sharpen: false },
      backgroundRemoval: false
    });
    setProcessedImage(null);
    setError(null);
  };

  if (!isImage) {
    return (
      <Card className={className}>
        <CardContent className="p-6 text-center">
          <ImageIcon className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground">Only image files can be processed</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={cn("", className)}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Wand2 className="h-5 w-5" />
          Image Processor
        </CardTitle>
        <div className="text-sm text-muted-foreground">
          Original: {file.name} ({formatFileSize(file.size)})
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Background Removal */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label htmlFor="bg-removal" className="flex items-center gap-2">
              <Scissors className="h-4 w-4" />
              Remove Background
            </Label>
            <Switch
              id="bg-removal"
              checked={options.backgroundRemoval}
              onCheckedChange={(checked) => 
                setOptions(prev => ({ ...prev, backgroundRemoval: checked }))
              }
            />
          </div>
          {options.backgroundRemoval && (
            <p className="text-xs text-muted-foreground">
              Uses AI to automatically remove the background from your image
            </p>
          )}
        </div>

        <Separator />

        {/* Resize Options */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label htmlFor="resize" className="font-medium">Resize Image</Label>
            <Switch
              id="resize"
              checked={options.resize.enabled}
              onCheckedChange={(checked) => 
                setOptions(prev => ({ ...prev, resize: { ...prev.resize, enabled: checked } }))
              }
            />
          </div>
          
          {options.resize.enabled && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-sm">Width (px)</Label>
                <input
                  type="number"
                  value={options.resize.width}
                  onChange={(e) => 
                    setOptions(prev => ({ 
                      ...prev, 
                      resize: { ...prev.resize, width: parseInt(e.target.value) || 1920 }
                    }))
                  }
                  className="w-full mt-1 px-3 py-1 border rounded text-sm"
                />
              </div>
              <div>
                <Label className="text-sm">Height (px)</Label>
                <input
                  type="number"
                  value={options.resize.height}
                  onChange={(e) => 
                    setOptions(prev => ({ 
                      ...prev, 
                      resize: { ...prev.resize, height: parseInt(e.target.value) || 1080 }
                    }))
                  }
                  className="w-full mt-1 px-3 py-1 border rounded text-sm"
                />
              </div>
            </div>
          )}
        </div>

        {/* Format Conversion */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label htmlFor="convert" className="font-medium">Convert Format</Label>
            <Switch
              id="convert"
              checked={options.convert.enabled}
              onCheckedChange={(checked) => 
                setOptions(prev => ({ ...prev, convert: { ...prev.convert, enabled: checked } }))
              }
            />
          </div>
          
          {options.convert.enabled && (
            <Select
              value={options.convert.format}
              onValueChange={(value: 'jpeg' | 'png' | 'webp') =>
                setOptions(prev => ({ ...prev, convert: { ...prev.convert, format: value } }))
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="jpeg">JPEG</SelectItem>
                <SelectItem value="png">PNG</SelectItem>
                <SelectItem value="webp">WebP</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>

        {/* Compression */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label htmlFor="compress" className="font-medium">Compress</Label>
            <Switch
              id="compress"
              checked={options.compress.enabled}
              onCheckedChange={(checked) => 
                setOptions(prev => ({ ...prev, compress: { ...prev.compress, enabled: checked } }))
              }
            />
          </div>
          
          {options.compress.enabled && (
            <div className="space-y-3">
              <div>
                <Label className="text-sm">Quality: {Math.round(options.compress.quality * 100)}%</Label>
                <Slider
                  value={[options.compress.quality]}
                  onValueChange={([value]) => 
                    setOptions(prev => ({ ...prev, compress: { ...prev.compress, quality: value } }))
                  }
                  min={0.1}
                  max={1}
                  step={0.1}
                  className="mt-2"
                />
              </div>
              <div>
                <Label className="text-sm">Target Size (KB)</Label>
                <input
                  type="number"
                  value={options.compress.targetSizeKB}
                  onChange={(e) => 
                    setOptions(prev => ({ 
                      ...prev, 
                      compress: { ...prev.compress, targetSizeKB: parseInt(e.target.value) || 500 }
                    }))
                  }
                  className="w-full mt-1 px-3 py-1 border rounded text-sm"
                />
              </div>
            </div>
          )}
        </div>

        {/* Filters */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label htmlFor="filters" className="font-medium">Filters</Label>
            <Switch
              id="filters"
              checked={options.filters.enabled}
              onCheckedChange={(checked) => 
                setOptions(prev => ({ ...prev, filters: { ...prev.filters, enabled: checked } }))
              }
            />
          </div>
          
          {options.filters.enabled && (
            <div className="space-y-3">
              <div>
                <Label className="text-sm">Brightness: {options.filters.brightness}%</Label>
                <Slider
                  value={[options.filters.brightness]}
                  onValueChange={([value]) => 
                    setOptions(prev => ({ ...prev, filters: { ...prev.filters, brightness: value } }))
                  }
                  min={0}
                  max={200}
                  className="mt-2"
                />
              </div>
              
              <div>
                <Label className="text-sm">Contrast: {options.filters.contrast}%</Label>
                <Slider
                  value={[options.filters.contrast]}
                  onValueChange={([value]) => 
                    setOptions(prev => ({ ...prev, filters: { ...prev.filters, contrast: value } }))
                  }
                  min={0}
                  max={200}
                  className="mt-2"
                />
              </div>
              
              <div>
                <Label className="text-sm">Saturation: {options.filters.saturation}%</Label>
                <Slider
                  value={[options.filters.saturation]}
                  onValueChange={([value]) => 
                    setOptions(prev => ({ ...prev, filters: { ...prev.filters, saturation: value } }))
                  }
                  min={0}
                  max={200}
                  className="mt-2"
                />
              </div>
              
              <div>
                <Label className="text-sm">Blur: {options.filters.blur}px</Label>
                <Slider
                  value={[options.filters.blur]}
                  onValueChange={([value]) => 
                    setOptions(prev => ({ ...prev, filters: { ...prev.filters, blur: value } }))
                  }
                  min={0}
                  max={20}
                  className="mt-2"
                />
              </div>
              
              <div className="flex items-center justify-between">
                <Label htmlFor="sharpen" className="text-sm">Sharpen</Label>
                <Switch
                  id="sharpen"
                  checked={options.filters.sharpen}
                  onCheckedChange={(checked) => 
                    setOptions(prev => ({ ...prev, filters: { ...prev.filters, sharpen: checked } }))
                  }
                />
              </div>
            </div>
          )}
        </div>

        {/* Error Display */}
        {error && (
          <div className="p-3 bg-destructive/10 border border-destructive/20 rounded text-destructive text-sm">
            {error}
          </div>
        )}

        {/* Results */}
        {processedImage && (
          <div className="space-y-3 p-3 bg-muted/30 rounded border">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium">Processed Image</p>
                <p className="text-sm text-muted-foreground">
                  {processedImage.name} ({formatFileSize(processedImage.size)})
                </p>
              </div>
              <Badge variant="outline">
                {((file.size - processedImage.size) / file.size * 100).toFixed(1)}% reduction
              </Badge>
            </div>
            
            <Button onClick={downloadProcessedImage} className="w-full">
              <Download className="h-4 w-4 mr-2" />
              Download Processed Image
            </Button>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex gap-2">
          <Button 
            onClick={processImageFile} 
            disabled={isProcessing}
            className="flex-1"
          >
            {isProcessing ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4 mr-2" />
                Process Image
              </>
            )}
          </Button>
          
          <Button variant="outline" onClick={resetOptions}>
            Reset
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}