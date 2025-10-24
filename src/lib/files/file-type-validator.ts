// Comprehensive file type definitions and utilities

export interface FileTypeInfo {
  extension: string;
  mimeType: string;
  category: 'image' | 'video' | 'audio' | 'document' | 'archive' | 'code' | 'other';
  maxSize: number; // in bytes
  canPreview: boolean;
  canEdit: boolean;
  canConvert: boolean;
  processingCapabilities: string[];
}

export const SUPPORTED_FILE_TYPES: Record<string, FileTypeInfo> = {
  // Images
  'image/jpeg': {
    extension: 'jpg',
    mimeType: 'image/jpeg',
    category: 'image',
    maxSize: 100 * 1024 * 1024, // 100MB
    canPreview: true,
    canEdit: true,
    canConvert: true,
    processingCapabilities: ['thumbnail', 'resize', 'compress', 'background-removal', 'filter']
  },
  'image/jpg': {
    extension: 'jpg',
    mimeType: 'image/jpeg',
    category: 'image',
    maxSize: 100 * 1024 * 1024,
    canPreview: true,
    canEdit: true,
    canConvert: true,
    processingCapabilities: ['thumbnail', 'resize', 'compress', 'background-removal', 'filter']
  },
  'image/png': {
    extension: 'png',
    mimeType: 'image/png',
    category: 'image',
    maxSize: 100 * 1024 * 1024,
    canPreview: true,
    canEdit: true,
    canConvert: true,
    processingCapabilities: ['thumbnail', 'resize', 'compress', 'background-removal', 'filter']
  },
  'image/webp': {
    extension: 'webp',
    mimeType: 'image/webp',
    category: 'image',
    maxSize: 100 * 1024 * 1024,
    canPreview: true,
    canEdit: true,
    canConvert: true,
    processingCapabilities: ['thumbnail', 'resize', 'compress', 'background-removal', 'filter']
  },
  'image/gif': {
    extension: 'gif',
    mimeType: 'image/gif',
    category: 'image',
    maxSize: 50 * 1024 * 1024, // 50MB for animated GIFs
    canPreview: true,
    canEdit: false,
    canConvert: true,
    processingCapabilities: ['thumbnail', 'resize']
  },
  'image/bmp': {
    extension: 'bmp',
    mimeType: 'image/bmp',
    category: 'image',
    maxSize: 50 * 1024 * 1024,
    canPreview: true,
    canEdit: true,
    canConvert: true,
    processingCapabilities: ['thumbnail', 'resize', 'compress']
  },
  'image/tiff': {
    extension: 'tiff',
    mimeType: 'image/tiff',
    category: 'image',
    maxSize: 200 * 1024 * 1024,
    canPreview: true,
    canEdit: true,
    canConvert: true,
    processingCapabilities: ['thumbnail', 'resize', 'compress']
  },
  'image/svg+xml': {
    extension: 'svg',
    mimeType: 'image/svg+xml',
    category: 'image',
    maxSize: 10 * 1024 * 1024,
    canPreview: true,
    canEdit: false,
    canConvert: true,
    processingCapabilities: ['thumbnail']
  },

  // Videos
  'video/mp4': {
    extension: 'mp4',
    mimeType: 'video/mp4',
    category: 'video',
    maxSize: 2 * 1024 * 1024 * 1024, // 2GB
    canPreview: true,
    canEdit: false,
    canConvert: true,
    processingCapabilities: ['thumbnail', 'compress', 'metadata-extraction']
  },
  'video/webm': {
    extension: 'webm',
    mimeType: 'video/webm',
    category: 'video',
    maxSize: 2 * 1024 * 1024 * 1024,
    canPreview: true,
    canEdit: false,
    canConvert: true,
    processingCapabilities: ['thumbnail', 'compress', 'metadata-extraction']
  },
  'video/quicktime': {
    extension: 'mov',
    mimeType: 'video/quicktime',
    category: 'video',
    maxSize: 2 * 1024 * 1024 * 1024,
    canPreview: true,
    canEdit: false,
    canConvert: true,
    processingCapabilities: ['thumbnail', 'compress', 'metadata-extraction']
  },
  'video/x-msvideo': {
    extension: 'avi',
    mimeType: 'video/x-msvideo',
    category: 'video',
    maxSize: 2 * 1024 * 1024 * 1024,
    canPreview: true,
    canEdit: false,
    canConvert: true,
    processingCapabilities: ['thumbnail', 'compress', 'metadata-extraction']
  },
  'video/x-ms-wmv': {
    extension: 'wmv',
    mimeType: 'video/x-ms-wmv',
    category: 'video',
    maxSize: 2 * 1024 * 1024 * 1024,
    canPreview: false,
    canEdit: false,
    canConvert: true,
    processingCapabilities: ['metadata-extraction']
  },

  // Audio
  'audio/mpeg': {
    extension: 'mp3',
    mimeType: 'audio/mpeg',
    category: 'audio',
    maxSize: 500 * 1024 * 1024, // 500MB
    canPreview: true,
    canEdit: false,
    canConvert: true,
    processingCapabilities: ['metadata-extraction', 'waveform', 'compress']
  },
  'audio/mp3': {
    extension: 'mp3',
    mimeType: 'audio/mpeg',
    category: 'audio',
    maxSize: 500 * 1024 * 1024,
    canPreview: true,
    canEdit: false,
    canConvert: true,
    processingCapabilities: ['metadata-extraction', 'waveform', 'compress']
  },
  'audio/mp4': {
    extension: 'm4a',
    mimeType: 'audio/mp4',
    category: 'audio',
    maxSize: 500 * 1024 * 1024,
    canPreview: true,
    canEdit: false,
    canConvert: true,
    processingCapabilities: ['metadata-extraction', 'waveform', 'compress']
  },
  'audio/aac': {
    extension: 'aac',
    mimeType: 'audio/aac',
    category: 'audio',
    maxSize: 500 * 1024 * 1024,
    canPreview: true,
    canEdit: false,
    canConvert: true,
    processingCapabilities: ['metadata-extraction', 'waveform', 'compress']
  },
  'audio/ogg': {
    extension: 'ogg',
    mimeType: 'audio/ogg',
    category: 'audio',
    maxSize: 500 * 1024 * 1024,
    canPreview: true,
    canEdit: false,
    canConvert: true,
    processingCapabilities: ['metadata-extraction', 'waveform', 'compress']
  },
  'audio/wav': {
    extension: 'wav',
    mimeType: 'audio/wav',
    category: 'audio',
    maxSize: 1024 * 1024 * 1024, // 1GB for uncompressed
    canPreview: true,
    canEdit: false,
    canConvert: true,
    processingCapabilities: ['metadata-extraction', 'waveform', 'compress']
  },
  'audio/webm': {
    extension: 'webm',
    mimeType: 'audio/webm',
    category: 'audio',
    maxSize: 500 * 1024 * 1024,
    canPreview: true,
    canEdit: false,
    canConvert: true,
    processingCapabilities: ['metadata-extraction', 'waveform', 'compress']
  },
  'audio/flac': {
    extension: 'flac',
    mimeType: 'audio/flac',
    category: 'audio',
    maxSize: 1024 * 1024 * 1024,
    canPreview: true,
    canEdit: false,
    canConvert: true,
    processingCapabilities: ['metadata-extraction', 'waveform', 'compress']
  },

  // Documents
  'application/pdf': {
    extension: 'pdf',
    mimeType: 'application/pdf',
    category: 'document',
    maxSize: 100 * 1024 * 1024,
    canPreview: true,
    canEdit: false,
    canConvert: false,
    processingCapabilities: ['thumbnail', 'text-extraction']
  },
  'text/plain': {
    extension: 'txt',
    mimeType: 'text/plain',
    category: 'document',
    maxSize: 10 * 1024 * 1024,
    canPreview: true,
    canEdit: true,
    canConvert: true,
    processingCapabilities: ['preview', 'search']
  },
  'text/markdown': {
    extension: 'md',
    mimeType: 'text/markdown',
    category: 'document',
    maxSize: 10 * 1024 * 1024,
    canPreview: true,
    canEdit: true,
    canConvert: true,
    processingCapabilities: ['preview', 'render', 'search']
  },
  'application/msword': {
    extension: 'doc',
    mimeType: 'application/msword',
    category: 'document',
    maxSize: 50 * 1024 * 1024,
    canPreview: false,
    canEdit: false,
    canConvert: false,
    processingCapabilities: ['metadata-extraction']
  },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    extension: 'docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    category: 'document',
    maxSize: 50 * 1024 * 1024,
    canPreview: false,
    canEdit: false,
    canConvert: false,
    processingCapabilities: ['metadata-extraction']
  },
  'application/vnd.ms-excel': {
    extension: 'xls',
    mimeType: 'application/vnd.ms-excel',
    category: 'document',
    maxSize: 50 * 1024 * 1024,
    canPreview: false,
    canEdit: false,
    canConvert: false,
    processingCapabilities: ['metadata-extraction']
  },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
    extension: 'xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    category: 'document',
    maxSize: 50 * 1024 * 1024,
    canPreview: false,
    canEdit: false,
    canConvert: false,
    processingCapabilities: ['metadata-extraction']
  },
  'application/rtf': {
    extension: 'rtf',
    mimeType: 'application/rtf',
    category: 'document',
    maxSize: 10 * 1024 * 1024,
    canPreview: true,
    canEdit: false,
    canConvert: true,
    processingCapabilities: ['preview', 'text-extraction']
  },

  // Archives
  'application/zip': {
    extension: 'zip',
    mimeType: 'application/zip',
    category: 'archive',
    maxSize: 1024 * 1024 * 1024, // 1GB
    canPreview: false,
    canEdit: false,
    canConvert: false,
    processingCapabilities: ['list-contents', 'metadata-extraction']
  },
  'application/x-rar-compressed': {
    extension: 'rar',
    mimeType: 'application/x-rar-compressed',
    category: 'archive',
    maxSize: 1024 * 1024 * 1024,
    canPreview: false,
    canEdit: false,
    canConvert: false,
    processingCapabilities: ['metadata-extraction']
  },
  'application/x-7z-compressed': {
    extension: '7z',
    mimeType: 'application/x-7z-compressed',
    category: 'archive',
    maxSize: 1024 * 1024 * 1024,
    canPreview: false,
    canEdit: false,
    canConvert: false,
    processingCapabilities: ['metadata-extraction']
  },
  'application/gzip': {
    extension: 'gz',
    mimeType: 'application/gzip',
    category: 'archive',
    maxSize: 1024 * 1024 * 1024,
    canPreview: false,
    canEdit: false,
    canConvert: false,
    processingCapabilities: ['metadata-extraction']
  },

  // Code
  'application/json': {
    extension: 'json',
    mimeType: 'application/json',
    category: 'code',
    maxSize: 10 * 1024 * 1024,
    canPreview: true,
    canEdit: true,
    canConvert: true,
    processingCapabilities: ['preview', 'syntax-highlight', 'validate']
  },
  'application/javascript': {
    extension: 'js',
    mimeType: 'application/javascript',
    category: 'code',
    maxSize: 10 * 1024 * 1024,
    canPreview: true,
    canEdit: true,
    canConvert: true,
    processingCapabilities: ['preview', 'syntax-highlight']
  },
  'text/javascript': {
    extension: 'js',
    mimeType: 'text/javascript',
    category: 'code',
    maxSize: 10 * 1024 * 1024,
    canPreview: true,
    canEdit: true,
    canConvert: true,
    processingCapabilities: ['preview', 'syntax-highlight']
  },
  'text/css': {
    extension: 'css',
    mimeType: 'text/css',
    category: 'code',
    maxSize: 10 * 1024 * 1024,
    canPreview: true,
    canEdit: true,
    canConvert: true,
    processingCapabilities: ['preview', 'syntax-highlight']
  },
  'text/html': {
    extension: 'html',
    mimeType: 'text/html',
    category: 'code',
    maxSize: 10 * 1024 * 1024,
    canPreview: true,
    canEdit: true,
    canConvert: true,
    processingCapabilities: ['preview', 'syntax-highlight', 'render']
  },
  'application/xml': {
    extension: 'xml',
    mimeType: 'application/xml',
    category: 'code',
    maxSize: 10 * 1024 * 1024,
    canPreview: true,
    canEdit: true,
    canConvert: true,
    processingCapabilities: ['preview', 'syntax-highlight', 'validate']
  },
  'text/xml': {
    extension: 'xml',
    mimeType: 'text/xml',
    category: 'code',
    maxSize: 10 * 1024 * 1024,
    canPreview: true,
    canEdit: true,
    canConvert: true,
    processingCapabilities: ['preview', 'syntax-highlight', 'validate']
  }
};

export class FileTypeValidator {
  static isSupported(file: File): boolean {
    return file.type in SUPPORTED_FILE_TYPES;
  }

  static getFileInfo(file: File): FileTypeInfo | null {
    return SUPPORTED_FILE_TYPES[file.type] || null;
  }

  static validateFile(file: File): { valid: boolean; error?: string; warnings?: string[] } {
    const warnings: string[] = [];
    
    // Check if file type is supported
    if (!this.isSupported(file)) {
      return {
        valid: false,
        error: `File type '${file.type}' is not supported. Please choose a different file format.`
      };
    }

    const fileInfo = this.getFileInfo(file)!;

    // Check file size
    if (file.size > fileInfo.maxSize) {
      return {
        valid: false,
        error: `File size (${this.formatFileSize(file.size)}) exceeds maximum allowed size (${this.formatFileSize(fileInfo.maxSize)}) for ${fileInfo.category} files.`
      };
    }

    // Check for large files that might be slow to process
    if (file.size > 150 * 1024 * 1024) { // 150MB
      warnings.push('Large file detected. Upload and processing may take longer than usual.');
    }

    // Category-specific validations
    if (fileInfo.category === 'image' && file.size < 100) {
      warnings.push('Image file is very small and may not display properly.');
    }

    if (fileInfo.category === 'video' && file.size > 500 * 1024 * 1024) {
      warnings.push('Large video file. Consider compressing before sharing.');
    }

    return {
      valid: true,
      warnings: warnings.length > 0 ? warnings : undefined
    };
  }

  static isImage(file: File): boolean {
    const fileInfo = this.getFileInfo(file);
    return fileInfo?.category === 'image' || false;
  }

  static isVideo(file: File): boolean {
    const fileInfo = this.getFileInfo(file);
    return fileInfo?.category === 'video' || false;
  }

  static isAudio(file: File): boolean {
    const fileInfo = this.getFileInfo(file);
    return fileInfo?.category === 'audio' || false;
  }

  static isDocument(file: File): boolean {
    const fileInfo = this.getFileInfo(file);
    return fileInfo?.category === 'document' || false;
  }

  static canPreview(file: File): boolean {
    const fileInfo = this.getFileInfo(file);
    return fileInfo?.canPreview || false;
  }

  static canEdit(file: File): boolean {
    const fileInfo = this.getFileInfo(file);
    return fileInfo?.canEdit || false;
  }

  static canConvert(file: File): boolean {
    const fileInfo = this.getFileInfo(file);
    return fileInfo?.canConvert || false;
  }

  static hasProcessingCapability(file: File, capability: string): boolean {
    const fileInfo = this.getFileInfo(file);
    return fileInfo?.processingCapabilities.includes(capability) || false;
  }

  static formatFileSize(bytes: number): string {
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    if (bytes === 0) return '0 B';
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
  }

  static getFileExtension(filename: string): string {
    return filename.split('.').pop()?.toLowerCase() || '';
  }

  static getMimeTypeFromExtension(extension: string): string | null {
    const ext = extension.toLowerCase();
    for (const [mimeType, info] of Object.entries(SUPPORTED_FILE_TYPES)) {
      if (info.extension === ext) {
        return mimeType;
      }
    }
    return null;
  }

  static getSupportedExtensions(category?: string): string[] {
    return Object.values(SUPPORTED_FILE_TYPES)
      .filter(info => !category || info.category === category)
      .map(info => info.extension);
  }

  static getSupportedMimeTypes(category?: string): string[] {
    return Object.entries(SUPPORTED_FILE_TYPES)
      .filter(([, info]) => !category || info.category === category)
      .map(([mimeType]) => mimeType);
  }

  static getMaxFileSize(category?: string): number {
    const fileTypes = Object.values(SUPPORTED_FILE_TYPES)
      .filter(info => !category || info.category === category);
    
    return Math.max(...fileTypes.map(info => info.maxSize));
  }
}

export default FileTypeValidator;