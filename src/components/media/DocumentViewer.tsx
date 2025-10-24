import { useState, useRef } from "react";
import { FileText, Download, ExternalLink, Search, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface DocumentViewerProps {
  file: File;
  url: string;
  className?: string;
  onDownload?: () => void;
  onOpenExternal?: () => void;
}

export function DocumentViewer({
  file,
  url,
  className,
  onDownload,
  onOpenExternal
}: DocumentViewerProps) {
  const [content, setContent] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState<{ line: number; text: string }[]>([]);
  const contentRef = useRef<HTMLDivElement>(null);

  const isTextFile = file.type.startsWith('text/') || 
                    file.type === 'application/json' ||
                    file.type === 'application/xml';
  
  const isPDF = file.type === 'application/pdf';
  const isMarkdown = file.type === 'text/markdown' || file.name.endsWith('.md');

  const loadTextContent = async () => {
    if (!isTextFile) return;
    
    setIsLoading(true);
    setError(null);
    
    try {
      const response = await fetch(url);
      const text = await response.text();
      setContent(text);
    } catch (err) {
      setError('Failed to load document content');
      console.error('Error loading document:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const searchInContent = (term: string) => {
    if (!content || !term.trim()) {
      setSearchResults([]);
      return;
    }

    const lines = content.split('\n');
    const results: { line: number; text: string }[] = [];
    
    lines.forEach((line, index) => {
      if (line.toLowerCase().includes(term.toLowerCase())) {
        results.push({
          line: index + 1,
          text: line.trim()
        });
      }
    });
    
    setSearchResults(results);
  };

  const handleSearch = (term: string) => {
    setSearchTerm(term);
    searchInContent(term);
  };

  const scrollToLine = (lineNumber: number) => {
    const element = document.getElementById(`line-${lineNumber}`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const copyContent = async () => {
    try {
      await navigator.clipboard.writeText(content);
    } catch (err) {
      console.error('Failed to copy content:', err);
    }
  };

  const renderMarkdown = (text: string) => {
    // Basic markdown rendering for common elements
    return text
      .replace(/^# (.*$)/gim, '<h1 class="text-2xl font-bold mb-4">$1</h1>')
      .replace(/^## (.*$)/gim, '<h2 class="text-xl font-semibold mb-3">$1</h2>')
      .replace(/^### (.*$)/gim, '<h3 class="text-lg font-medium mb-2">$1</h3>')
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/`(.*?)`/g, '<code class="bg-muted px-1 rounded">$1</code>')
      .replace(/\n/g, '<br>');
  };

  const highlightSearchTerm = (text: string, term: string) => {
    if (!term) return text;
    
    const regex = new RegExp(`(${term})`, 'gi');
    return text.replace(regex, '<mark class="bg-yellow-200 dark:bg-yellow-800">$1</mark>');
  };

  const formatFileSize = (bytes: number) => {
    const sizes = ['B', 'KB', 'MB', 'GB'];
    if (bytes === 0) return '0 B';
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
  };

  return (
    <Card className={cn("h-full flex flex-col", className)}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FileText className="h-5 w-5 text-muted-foreground" />
            <div>
              <CardTitle className="text-lg">{file.name}</CardTitle>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span>{formatFileSize(file.size)}</span>
                <Badge variant="outline">{file.type || 'Unknown type'}</Badge>
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {isTextFile && !isLoading && content && (
              <Button size="sm" variant="ghost" onClick={copyContent}>
                <Copy className="h-4 w-4" />
              </Button>
            )}
            
            {onDownload && (
              <Button size="sm" variant="ghost" onClick={onDownload}>
                <Download className="h-4 w-4" />
              </Button>
            )}
            
            {onOpenExternal && (
              <Button size="sm" variant="ghost" onClick={onOpenExternal}>
                <ExternalLink className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        {/* Search Bar for text files */}
        {isTextFile && content && (
          <div className="flex items-center gap-2 mt-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search in document..."
                value={searchTerm}
                onChange={(e) => handleSearch(e.target.value)}
                className="pl-10"
              />
            </div>
            {searchResults.length > 0 && (
              <Badge variant="outline">
                {searchResults.length} result{searchResults.length !== 1 ? 's' : ''}
              </Badge>
            )}
          </div>
        )}
      </CardHeader>

      <CardContent className="flex-1 overflow-hidden">
        {/* PDF Viewer */}
        {isPDF && (
          <div className="h-full">
            <iframe
              src={url}
              className="w-full h-full border rounded"
              title={file.name}
            />
          </div>
        )}

        {/* Text Content */}
        {isTextFile && (
          <div className="h-full flex gap-4">
            {/* Search Results Sidebar */}
            {searchResults.length > 0 && (
              <div className="w-64 border-r pr-4">
                <h4 className="font-medium mb-2">Search Results</h4>
                <ScrollArea className="h-full">
                  <div className="space-y-2">
                    {searchResults.map((result, index) => (
                      <button
                        key={index}
                        onClick={() => scrollToLine(result.line)}
                        className="block w-full text-left p-2 text-sm hover:bg-muted rounded text-start"
                      >
                        <div className="font-medium">Line {result.line}</div>
                        <div 
                          className="text-muted-foreground truncate"
                          dangerouslySetInnerHTML={{
                            __html: highlightSearchTerm(result.text, searchTerm)
                          }}
                        />
                      </button>
                    ))}
                  </div>
                </ScrollArea>
              </div>
            )}

            {/* Content Area */}
            <div className="flex-1">
              {isLoading ? (
                <div className="flex items-center justify-center h-32">
                  <div className="animate-spin w-6 h-6 border-2 border-primary border-t-transparent rounded-full" />
                </div>
              ) : error ? (
                <div className="text-center p-8">
                  <p className="text-destructive mb-4">{error}</p>
                  <Button onClick={loadTextContent} variant="outline">
                    Retry
                  </Button>
                </div>
              ) : !content ? (
                <div className="text-center p-8">
                  <Button onClick={loadTextContent}>
                    Load Document Content
                  </Button>
                </div>
              ) : (
                <ScrollArea className="h-full">
                  <div 
                    ref={contentRef}
                    className="font-mono text-sm leading-relaxed whitespace-pre-wrap"
                  >
                    {isMarkdown ? (
                      <div 
                        dangerouslySetInnerHTML={{
                          __html: highlightSearchTerm(renderMarkdown(content), searchTerm)
                        }}
                      />
                    ) : (
                      content.split('\n').map((line, index) => (
                        <div
                          key={index}
                          id={`line-${index + 1}`}
                          className="hover:bg-muted/50 px-2 py-0.5"
                        >
                          <span className="text-muted-foreground mr-4 select-none">
                            {(index + 1).toString().padStart(3, ' ')}
                          </span>
                          <span
                            dangerouslySetInnerHTML={{
                              __html: highlightSearchTerm(line, searchTerm)
                            }}
                          />
                        </div>
                      ))
                    )}
                  </div>
                </ScrollArea>
              )}
            </div>
          </div>
        )}

        {/* Other File Types */}
        {!isTextFile && !isPDF && (
          <div className="h-full flex items-center justify-center">
            <div className="text-center">
              <FileText className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium mb-2">Preview not available</h3>
              <p className="text-muted-foreground mb-4">
                This file type cannot be previewed in the browser.
              </p>
              
              <div className="flex gap-2 justify-center">
                {onDownload && (
                  <Button onClick={onDownload}>
                    <Download className="h-4 w-4 mr-2" />
                    Download
                  </Button>
                )}
                
                {onOpenExternal && (
                  <Button variant="outline" onClick={onOpenExternal}>
                    <ExternalLink className="h-4 w-4 mr-2" />
                    Open Externally
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
