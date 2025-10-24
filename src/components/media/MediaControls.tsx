import { Download, Share2, Trash2, Eye, Edit, Copy, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

interface MediaFile {
  id: string;
  name: string;
  type: string;
  size: number;
  url: string;
}

interface MediaControlsProps {
  file: MediaFile;
  onDownload?: () => void;
  onView?: () => void;
  onShare?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onCopyLink?: () => void;
  onOpenExternal?: () => void;
  className?: string;
  variant?: 'button' | 'dropdown';
  showLabels?: boolean;
}

export function MediaControls({
  file,
  onDownload,
  onView,
  onShare,
  onEdit,
  onDelete,
  onCopyLink,
  onOpenExternal,
  className,
  variant = 'dropdown',
  showLabels = false
}: MediaControlsProps) {
  const formatFileSize = (bytes: number) => {
    const sizes = ['B', 'KB', 'MB', 'GB'];
    if (bytes === 0) return '0 B';
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
  };

  const canEdit = file.type.startsWith('image/') || file.type.startsWith('text/');

  if (variant === 'button') {
    return (
      <div className={cn("flex items-center gap-1", className)}>
        {onView && (
          <Button
            size="sm"
            variant="ghost"
            onClick={onView}
            className="h-8 px-2"
          >
            <Eye className="h-4 w-4" />
            {showLabels && <span className="ml-1">View</span>}
          </Button>
        )}

        {onDownload && (
          <Button
            size="sm"
            variant="ghost"
            onClick={onDownload}
            className="h-8 px-2"
          >
            <Download className="h-4 w-4" />
            {showLabels && <span className="ml-1">Download</span>}
          </Button>
        )}

        {onShare && (
          <Button
            size="sm"
            variant="ghost"
            onClick={onShare}
            className="h-8 px-2"
          >
            <Share2 className="h-4 w-4" />
            {showLabels && <span className="ml-1">Share</span>}
          </Button>
        )}

        {onEdit && canEdit && (
          <Button
            size="sm"
            variant="ghost"
            onClick={onEdit}
            className="h-8 px-2"
          >
            <Edit className="h-4 w-4" />
            {showLabels && <span className="ml-1">Edit</span>}
          </Button>
        )}

        {onDelete && (
          <Button
            size="sm"
            variant="ghost"
            onClick={onDelete}
            className="h-8 px-2 text-destructive hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" />
            {showLabels && <span className="ml-1">Delete</span>}
          </Button>
        )}
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild className={className}>
        <Button size="sm" variant="ghost" className="h-8 w-8 p-0">
          <span className="sr-only">Open menu</span>
          <div className="h-4 w-4 flex flex-col justify-center gap-0.5">
            <div className="w-1 h-1 bg-current rounded-full" />
            <div className="w-1 h-1 bg-current rounded-full" />
            <div className="w-1 h-1 bg-current rounded-full" />
          </div>
        </Button>
      </DropdownMenuTrigger>
      
      <DropdownMenuContent align="end" className="w-48">
        {/* File Info */}
        <div className="px-2 py-1.5 text-sm">
          <div className="font-medium truncate">{file.name}</div>
          <div className="text-muted-foreground text-xs">
            {formatFileSize(file.size)} • {file.type}
          </div>
        </div>
        
        <DropdownMenuSeparator />

        {/* Primary Actions */}
        {onView && (
          <DropdownMenuItem onClick={onView}>
            <Eye className="mr-2 h-4 w-4" />
            View
          </DropdownMenuItem>
        )}

        {onDownload && (
          <DropdownMenuItem onClick={onDownload}>
            <Download className="mr-2 h-4 w-4" />
            Download
          </DropdownMenuItem>
        )}

        {onOpenExternal && (
          <DropdownMenuItem onClick={onOpenExternal}>
            <ExternalLink className="mr-2 h-4 w-4" />
            Open in new tab
          </DropdownMenuItem>
        )}

        {/* Secondary Actions */}
        {(onShare || onCopyLink) && <DropdownMenuSeparator />}

        {onShare && (
          <DropdownMenuItem onClick={onShare}>
            <Share2 className="mr-2 h-4 w-4" />
            Share
          </DropdownMenuItem>
        )}

        {onCopyLink && (
          <DropdownMenuItem onClick={onCopyLink}>
            <Copy className="mr-2 h-4 w-4" />
            Copy link
          </DropdownMenuItem>
        )}

        {/* Edit Actions */}
        {(onEdit && canEdit) && <DropdownMenuSeparator />}

        {onEdit && canEdit && (
          <DropdownMenuItem onClick={onEdit}>
            <Edit className="mr-2 h-4 w-4" />
            Edit
          </DropdownMenuItem>
        )}

        {/* Destructive Actions */}
        {onDelete && <DropdownMenuSeparator />}

        {onDelete && (
          <DropdownMenuItem onClick={onDelete} className="text-destructive focus:text-destructive">
            <Trash2 className="mr-2 h-4 w-4" />
            Delete
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}