-- Create tables for file transfers and chunked upload system

-- File transfers table to track all file operations
CREATE TABLE public.file_transfers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  transfer_id TEXT NOT NULL UNIQUE, -- Unique identifier for the transfer
  sender_device_id TEXT NOT NULL,
  receiver_device_id TEXT NOT NULL,
  filename TEXT NOT NULL,
  file_size BIGINT NOT NULL,
  mime_type TEXT NOT NULL,
  total_chunks INTEGER NOT NULL,
  chunk_size INTEGER NOT NULL DEFAULT 65536, -- 64KB chunks by default
  checksum TEXT NOT NULL, -- SHA-256 hash of entire file
  encryption_key TEXT NOT NULL, -- AES-256 key for this file (encrypted with device keys)
  manifest_data JSONB NOT NULL, -- Encrypted manifest with metadata
  thumbnail_data TEXT, -- Base64 encoded thumbnail for images/videos
  transfer_status TEXT NOT NULL DEFAULT 'pending' CHECK (transfer_status IN ('pending', 'transferring', 'completed', 'failed', 'paused', 'cancelled')),
  progress_percentage DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  completed_at TIMESTAMP WITH TIME ZONE,
  error_message TEXT
);

-- File chunks table to track individual chunk status
CREATE TABLE public.file_chunks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  transfer_id TEXT NOT NULL REFERENCES public.file_transfers(transfer_id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  chunk_size INTEGER NOT NULL,
  chunk_checksum TEXT NOT NULL, -- SHA-256 hash of this chunk
  encrypted_data TEXT, -- Base64 encoded encrypted chunk data
  chunk_status TEXT NOT NULL DEFAULT 'pending' CHECK (chunk_status IN ('pending', 'transferring', 'completed', 'failed')),
  retry_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  
  CONSTRAINT unique_transfer_chunk UNIQUE (transfer_id, chunk_index)
);

-- File storage buckets for temporary chunk storage
INSERT INTO storage.buckets (id, name, public) VALUES 
  ('file-chunks', 'file-chunks', false),
  ('file-thumbnails', 'file-thumbnails', false),
  ('completed-files', 'completed-files', false);

-- Enable Row Level Security
ALTER TABLE public.file_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.file_chunks ENABLE ROW LEVEL SECURITY;

-- Policies for file transfers (allow all for P2P without auth for now)
CREATE POLICY "Allow all access to file_transfers" 
ON public.file_transfers 
FOR ALL 
USING (true);

CREATE POLICY "Allow all access to file_chunks" 
ON public.file_chunks 
FOR ALL 
USING (true);

-- Storage policies for file chunks
CREATE POLICY "Allow authenticated users to upload file chunks" 
ON storage.objects 
FOR INSERT 
WITH CHECK (bucket_id = 'file-chunks');

CREATE POLICY "Allow users to view file chunks" 
ON storage.objects 
FOR SELECT 
USING (bucket_id = 'file-chunks');

CREATE POLICY "Allow users to delete file chunks" 
ON storage.objects 
FOR DELETE 
USING (bucket_id = 'file-chunks');

-- Storage policies for thumbnails
CREATE POLICY "Allow authenticated users to upload thumbnails" 
ON storage.objects 
FOR INSERT 
WITH CHECK (bucket_id = 'file-thumbnails');

CREATE POLICY "Allow users to view thumbnails" 
ON storage.objects 
FOR SELECT 
USING (bucket_id = 'file-thumbnails');

-- Storage policies for completed files
CREATE POLICY "Allow authenticated users to upload completed files" 
ON storage.objects 
FOR INSERT 
WITH CHECK (bucket_id = 'completed-files');

CREATE POLICY "Allow users to view completed files" 
ON storage.objects 
FOR SELECT 
USING (bucket_id = 'completed-files');

-- Indexes for performance
CREATE INDEX idx_file_transfers_sender ON public.file_transfers(sender_device_id);
CREATE INDEX idx_file_transfers_receiver ON public.file_transfers(receiver_device_id);
CREATE INDEX idx_file_transfers_status ON public.file_transfers(transfer_status);
CREATE INDEX idx_file_transfers_created ON public.file_transfers(created_at);
CREATE INDEX idx_file_chunks_transfer ON public.file_chunks(transfer_id);
CREATE INDEX idx_file_chunks_status ON public.file_chunks(chunk_status);
CREATE INDEX idx_file_chunks_index ON public.file_chunks(chunk_index);

-- Triggers for automatic timestamp updates
CREATE TRIGGER update_file_transfers_updated_at
BEFORE UPDATE ON public.file_transfers
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_file_chunks_updated_at
BEFORE UPDATE ON public.file_chunks
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Function to calculate transfer progress
CREATE OR REPLACE FUNCTION public.calculate_transfer_progress(transfer_id_param TEXT)
RETURNS DECIMAL(5,2)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  total_chunks INTEGER;
  completed_chunks INTEGER;
  progress DECIMAL(5,2);
BEGIN
  -- Get total chunks for this transfer
  SELECT total_chunks INTO total_chunks
  FROM public.file_transfers 
  WHERE transfer_id = transfer_id_param;
  
  IF total_chunks IS NULL OR total_chunks = 0 THEN
    RETURN 0.00;
  END IF;
  
  -- Count completed chunks
  SELECT COUNT(*) INTO completed_chunks
  FROM public.file_chunks 
  WHERE transfer_id = transfer_id_param 
    AND chunk_status = 'completed';
  
  -- Calculate percentage
  progress := (completed_chunks::DECIMAL / total_chunks::DECIMAL) * 100.00;
  
  -- Update transfer progress
  UPDATE public.file_transfers 
  SET progress_percentage = progress,
      transfer_status = CASE 
        WHEN progress >= 100.00 THEN 'completed'
        WHEN progress > 0.00 THEN 'transferring'
        ELSE transfer_status
      END,
      completed_at = CASE 
        WHEN progress >= 100.00 THEN now()
        ELSE completed_at
      END
  WHERE transfer_id = transfer_id_param;
  
  RETURN progress;
END;
$$;

-- Function to get transfer statistics
CREATE OR REPLACE FUNCTION public.get_transfer_stats(device_id_param TEXT)
RETURNS TABLE (
  total_transfers BIGINT,
  active_transfers BIGINT,
  completed_transfers BIGINT,
  total_bytes_sent BIGINT,
  total_bytes_received BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*) as total_transfers,
    COUNT(*) FILTER (WHERE transfer_status IN ('pending', 'transferring', 'paused')) as active_transfers,
    COUNT(*) FILTER (WHERE transfer_status = 'completed') as completed_transfers,
    COALESCE(SUM(file_size) FILTER (WHERE sender_device_id = device_id_param), 0) as total_bytes_sent,
    COALESCE(SUM(file_size) FILTER (WHERE receiver_device_id = device_id_param), 0) as total_bytes_received
  FROM public.file_transfers
  WHERE sender_device_id = device_id_param OR receiver_device_id = device_id_param;
END;
$$;