-- Create table for relay message queue
CREATE TABLE public.relay_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  message_hash TEXT NOT NULL UNIQUE,
  sender_device_id TEXT NOT NULL,
  recipient_device_id TEXT NOT NULL,
  encrypted_content TEXT NOT NULL,
  content_type TEXT NOT NULL DEFAULT 'message',
  content_size BIGINT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  delivered_at TIMESTAMP WITH TIME ZONE,
  delivery_attempts INTEGER NOT NULL DEFAULT 0,
  max_delivery_attempts INTEGER NOT NULL DEFAULT 5,
  priority INTEGER NOT NULL DEFAULT 1,
  metadata JSONB DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'delivered', 'expired', 'failed'))
);

-- Create table for relay blob storage metadata
CREATE TABLE public.relay_blobs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  content_hash TEXT NOT NULL UNIQUE,
  storage_path TEXT NOT NULL,
  content_type TEXT NOT NULL,
  content_size BIGINT NOT NULL,
  encryption_key_hash TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  access_count INTEGER NOT NULL DEFAULT 0,
  last_accessed_at TIMESTAMP WITH TIME ZONE,
  metadata JSONB DEFAULT '{}'
);

-- Create table for delivery confirmations
CREATE TABLE public.delivery_confirmations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  message_id UUID NOT NULL REFERENCES public.relay_messages(id) ON DELETE CASCADE,
  recipient_device_id TEXT NOT NULL,
  confirmed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  delivery_metadata JSONB DEFAULT '{}'
);

-- Create table for relay statistics
CREATE TABLE public.relay_stats (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  device_id TEXT NOT NULL,
  messages_sent INTEGER NOT NULL DEFAULT 0,
  messages_received INTEGER NOT NULL DEFAULT 0,
  bytes_sent BIGINT NOT NULL DEFAULT 0,
  bytes_received BIGINT NOT NULL DEFAULT 0,
  last_activity TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(device_id)
);

-- Enable Row Level Security
ALTER TABLE public.relay_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relay_blobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relay_stats ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for relay_messages
CREATE POLICY "Users can view messages for their devices" 
ON public.relay_messages 
FOR SELECT 
USING (true); -- Open for relay service, secured at application level

CREATE POLICY "Users can create messages from their devices" 
ON public.relay_messages 
FOR INSERT 
WITH CHECK (true); -- Open for relay service

CREATE POLICY "Users can update messages for their devices" 
ON public.relay_messages 
FOR UPDATE 
USING (true); -- Open for relay service

-- Create RLS policies for relay_blobs
CREATE POLICY "Users can access blobs" 
ON public.relay_blobs 
FOR ALL 
USING (true); -- Open for relay service, secured at application level

-- Create RLS policies for delivery_confirmations
CREATE POLICY "Users can access delivery confirmations" 
ON public.delivery_confirmations 
FOR ALL 
USING (true);

-- Create RLS policies for relay_stats
CREATE POLICY "Users can access relay stats" 
ON public.relay_stats 
FOR ALL 
USING (true);

-- Create indexes for performance
CREATE INDEX idx_relay_messages_recipient ON public.relay_messages(recipient_device_id, status);
CREATE INDEX idx_relay_messages_sender ON public.relay_messages(sender_device_id);
CREATE INDEX idx_relay_messages_hash ON public.relay_messages(message_hash);
CREATE INDEX idx_relay_messages_expires ON public.relay_messages(expires_at);
CREATE INDEX idx_relay_messages_status ON public.relay_messages(status, created_at);

CREATE INDEX idx_relay_blobs_hash ON public.relay_blobs(content_hash);
CREATE INDEX idx_relay_blobs_expires ON public.relay_blobs(expires_at);
CREATE INDEX idx_relay_blobs_storage_path ON public.relay_blobs(storage_path);

CREATE INDEX idx_delivery_confirmations_message ON public.delivery_confirmations(message_id);
CREATE INDEX idx_delivery_confirmations_device ON public.delivery_confirmations(recipient_device_id);

CREATE INDEX idx_relay_stats_device ON public.relay_stats(device_id);
CREATE INDEX idx_relay_stats_activity ON public.relay_stats(last_activity);

-- Create function to cleanup expired messages and blobs
CREATE OR REPLACE FUNCTION public.cleanup_expired_relay_data()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  expired_messages INTEGER;
  expired_blobs INTEGER;
BEGIN
  -- Mark expired messages
  UPDATE public.relay_messages 
  SET status = 'expired' 
  WHERE expires_at < now() AND status = 'pending';
  
  GET DIAGNOSTICS expired_messages = ROW_COUNT;
  
  -- Delete expired blobs (this would need to be coordinated with storage cleanup)
  DELETE FROM public.relay_blobs 
  WHERE expires_at < now();
  
  GET DIAGNOSTICS expired_blobs = ROW_COUNT;
  
  RETURN expired_messages + expired_blobs;
END;
$$;

-- Create function to update relay statistics
CREATE OR REPLACE FUNCTION public.update_relay_stats(
  device_id_param TEXT,
  messages_sent_delta INTEGER DEFAULT 0,
  messages_received_delta INTEGER DEFAULT 0,
  bytes_sent_delta BIGINT DEFAULT 0,
  bytes_received_delta BIGINT DEFAULT 0
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  INSERT INTO public.relay_stats (
    device_id, 
    messages_sent, 
    messages_received, 
    bytes_sent, 
    bytes_received,
    last_activity
  )
  VALUES (
    device_id_param,
    messages_sent_delta,
    messages_received_delta,
    bytes_sent_delta,
    bytes_received_delta,
    now()
  )
  ON CONFLICT (device_id) 
  DO UPDATE SET
    messages_sent = relay_stats.messages_sent + messages_sent_delta,
    messages_received = relay_stats.messages_received + messages_received_delta,
    bytes_sent = relay_stats.bytes_sent + bytes_sent_delta,
    bytes_received = relay_stats.bytes_received + bytes_received_delta,
    last_activity = now(),
    updated_at = now();
END;
$$;

-- Create function to get pending messages for a device
CREATE OR REPLACE FUNCTION public.get_pending_messages(device_id_param TEXT)
RETURNS TABLE(
  id UUID,
  message_hash TEXT,
  sender_device_id TEXT,
  encrypted_content TEXT,
  content_type TEXT,
  content_size BIGINT,
  created_at TIMESTAMP WITH TIME ZONE,
  expires_at TIMESTAMP WITH TIME ZONE,
  priority INTEGER,
  metadata JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    rm.id,
    rm.message_hash,
    rm.sender_device_id,
    rm.encrypted_content,
    rm.content_type,
    rm.content_size,
    rm.created_at,
    rm.expires_at,
    rm.priority,
    rm.metadata
  FROM public.relay_messages rm
  WHERE rm.recipient_device_id = device_id_param 
    AND rm.status = 'pending'
    AND rm.expires_at > now()
  ORDER BY rm.priority DESC, rm.created_at ASC;
END;
$$;

-- Create trigger to auto-update updated_at timestamps
CREATE TRIGGER update_relay_stats_updated_at
  BEFORE UPDATE ON public.relay_stats
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Insert storage buckets for relay infrastructure
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES 
  ('relay-messages', 'relay-messages', false, 104857600, ARRAY['application/octet-stream', 'text/plain', 'application/json']),
  ('relay-blobs', 'relay-blobs', false, 1073741824, NULL); -- 1GB limit

-- Create storage policies for relay buckets
CREATE POLICY "Relay service can manage message storage"
ON storage.objects FOR ALL 
USING (bucket_id = 'relay-messages')
WITH CHECK (bucket_id = 'relay-messages');

CREATE POLICY "Relay service can manage blob storage"
ON storage.objects FOR ALL 
USING (bucket_id = 'relay-blobs')
WITH CHECK (bucket_id = 'relay-blobs');