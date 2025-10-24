-- Create tables for P2P device discovery and connection management

-- Devices table for local network discovery
CREATE TABLE public.devices (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  device_name TEXT NOT NULL,
  device_id TEXT NOT NULL UNIQUE, -- Unique identifier for the device
  public_key TEXT NOT NULL, -- Ed25519 public key for identity
  local_ip TEXT,
  port INTEGER,
  last_seen TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'offline' CHECK (status IN ('online', 'offline', 'away')),
  user_id UUID, -- Optional: if we want to link to authenticated users later
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- P2P connections table to track active connections
CREATE TABLE public.p2p_connections (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  initiator_device_id TEXT NOT NULL,
  responder_device_id TEXT NOT NULL,
  connection_state TEXT NOT NULL DEFAULT 'pending' CHECK (connection_state IN ('pending', 'connecting', 'connected', 'disconnected', 'failed')),
  signaling_data JSONB, -- WebRTC signaling data (offers, answers, ICE candidates)
  connection_type TEXT NOT NULL DEFAULT 'direct' CHECK (connection_type IN ('direct', 'relay')),
  established_at TIMESTAMP WITH TIME ZONE,
  last_activity TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  
  CONSTRAINT unique_connection UNIQUE (initiator_device_id, responder_device_id)
);

-- Discovery sessions for mDNS-style discovery
CREATE TABLE public.discovery_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  device_id TEXT NOT NULL REFERENCES public.devices(device_id) ON DELETE CASCADE,
  session_token TEXT NOT NULL UNIQUE, -- Random token for this discovery session
  broadcast_data JSONB NOT NULL, -- Device info to broadcast
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.p2p_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discovery_sessions ENABLE ROW LEVEL SECURITY;

-- Policies for devices (allow all for now since this is P2P without auth)
CREATE POLICY "Allow all access to devices" 
ON public.devices 
FOR ALL 
USING (true);

CREATE POLICY "Allow all access to p2p_connections" 
ON public.p2p_connections 
FOR ALL 
USING (true);

CREATE POLICY "Allow all access to discovery_sessions" 
ON public.discovery_sessions 
FOR ALL 
USING (true);

-- Indexes for performance
CREATE INDEX idx_devices_device_id ON public.devices(device_id);
CREATE INDEX idx_devices_last_seen ON public.devices(last_seen);
CREATE INDEX idx_devices_status ON public.devices(status);
CREATE INDEX idx_p2p_connections_devices ON public.p2p_connections(initiator_device_id, responder_device_id);
CREATE INDEX idx_p2p_connections_state ON public.p2p_connections(connection_state);
CREATE INDEX idx_discovery_sessions_device_id ON public.discovery_sessions(device_id);
CREATE INDEX idx_discovery_sessions_expires ON public.discovery_sessions(expires_at);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for automatic timestamp updates
CREATE TRIGGER update_devices_updated_at
BEFORE UPDATE ON public.devices
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_p2p_connections_updated_at
BEFORE UPDATE ON public.p2p_connections
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Function to clean up expired discovery sessions
CREATE OR REPLACE FUNCTION public.cleanup_expired_discovery_sessions()
RETURNS void AS $$
BEGIN
  DELETE FROM public.discovery_sessions 
  WHERE expires_at < now();
END;
$$ LANGUAGE plpgsql;

-- Function to update device last_seen
CREATE OR REPLACE FUNCTION public.update_device_last_seen(device_id_param TEXT)
RETURNS void AS $$
BEGIN
  UPDATE public.devices 
  SET last_seen = now(), status = 'online'
  WHERE device_id = device_id_param;
END;
$$ LANGUAGE plpgsql;