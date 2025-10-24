-- ============================================================================
-- CRITICAL SECURITY FIX: Implement Proper RLS Policies and Remove Encryption Keys
-- ============================================================================

-- Step 1: Remove encryption key storage from database (CRITICAL)
ALTER TABLE public.file_transfers DROP COLUMN IF EXISTS encryption_key;

-- Step 2: Create user roles system for proper access control
CREATE TYPE public.app_role AS ENUM ('admin', 'moderator', 'user');

CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Security definer function to check roles (prevents RLS recursion)
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- Step 3: DROP ALL insecure "Allow all access" policies
DROP POLICY IF EXISTS "Allow all access to devices" ON public.devices;
DROP POLICY IF EXISTS "Allow all access to discovery_sessions" ON public.discovery_sessions;
DROP POLICY IF EXISTS "Allow all access to p2p_connections" ON public.p2p_connections;
DROP POLICY IF EXISTS "Allow all access to file_transfers" ON public.file_transfers;
DROP POLICY IF EXISTS "Allow all access to file_chunks" ON public.file_chunks;
DROP POLICY IF EXISTS "Users can access relay stats" ON public.relay_stats;
DROP POLICY IF EXISTS "Users can access blobs" ON public.relay_blobs;
DROP POLICY IF EXISTS "Users can access delivery confirmations" ON public.delivery_confirmations;
DROP POLICY IF EXISTS "Users can view messages for their devices" ON public.relay_messages;
DROP POLICY IF EXISTS "Users can create messages from their devices" ON public.relay_messages;
DROP POLICY IF EXISTS "Users can update messages for their devices" ON public.relay_messages;

-- Step 4: Create secure RLS policies for devices table
CREATE POLICY "Users manage own devices"
ON public.devices
FOR ALL
USING (auth.uid() = user_id);

-- Step 5: Create secure RLS policies for relay_messages table
CREATE POLICY "Users read messages to their devices"
ON public.relay_messages
FOR SELECT
USING (
  recipient_device_id IN (
    SELECT device_id FROM public.devices WHERE user_id = auth.uid()
  )
);

CREATE POLICY "Users send messages from their devices"
ON public.relay_messages
FOR INSERT
WITH CHECK (
  sender_device_id IN (
    SELECT device_id FROM public.devices WHERE user_id = auth.uid()
  )
);

CREATE POLICY "Users update their device messages"
ON public.relay_messages
FOR UPDATE
USING (
  recipient_device_id IN (
    SELECT device_id FROM public.devices WHERE user_id = auth.uid()
  )
  OR sender_device_id IN (
    SELECT device_id FROM public.devices WHERE user_id = auth.uid()
  )
);

-- Step 6: Secure discovery_sessions table
CREATE POLICY "Devices manage own discovery sessions"
ON public.discovery_sessions
FOR ALL
USING (
  device_id IN (
    SELECT device_id FROM public.devices WHERE user_id = auth.uid()
  )
);

-- Step 7: Secure p2p_connections table
CREATE POLICY "Devices access own connections"
ON public.p2p_connections
FOR ALL
USING (
  initiator_device_id IN (
    SELECT device_id FROM public.devices WHERE user_id = auth.uid()
  )
  OR responder_device_id IN (
    SELECT device_id FROM public.devices WHERE user_id = auth.uid()
  )
);

-- Step 8: Secure file_transfers table
CREATE POLICY "Users access own file transfers"
ON public.file_transfers
FOR ALL
USING (
  sender_device_id IN (
    SELECT device_id FROM public.devices WHERE user_id = auth.uid()
  )
  OR receiver_device_id IN (
    SELECT device_id FROM public.devices WHERE user_id = auth.uid()
  )
);

-- Step 9: Secure file_chunks table
CREATE POLICY "Users access chunks for their transfers"
ON public.file_chunks
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.file_transfers ft
    WHERE ft.transfer_id = file_chunks.transfer_id
    AND (
      ft.sender_device_id IN (SELECT device_id FROM public.devices WHERE user_id = auth.uid())
      OR ft.receiver_device_id IN (SELECT device_id FROM public.devices WHERE user_id = auth.uid())
    )
  )
);

-- Step 10: Secure relay_stats table
CREATE POLICY "Users access own device stats"
ON public.relay_stats
FOR ALL
USING (
  device_id IN (
    SELECT device_id FROM public.devices WHERE user_id = auth.uid()
  )
);

-- Step 11: Secure relay_blobs table
CREATE POLICY "Users access their blobs"
ON public.relay_blobs
FOR ALL
USING (
  -- Blobs are accessible to authenticated users who have the content_hash
  -- Additional access control should be implemented at application level
  auth.role() = 'authenticated'
);

-- Step 12: Secure delivery_confirmations table
CREATE POLICY "Users access own delivery confirmations"
ON public.delivery_confirmations
FOR ALL
USING (
  recipient_device_id IN (
    SELECT device_id FROM public.devices WHERE user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.relay_messages rm
    WHERE rm.id = delivery_confirmations.message_id
    AND rm.sender_device_id IN (
      SELECT device_id FROM public.devices WHERE user_id = auth.uid()
    )
  )
);

-- Step 13: Create rate limiting table for edge functions
CREATE TABLE IF NOT EXISTS public.rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  endpoint TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 1,
  window_start TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, endpoint)
);

ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own rate limits"
ON public.rate_limits
FOR ALL
USING (auth.uid() = user_id);

-- Step 14: Add index for performance
CREATE INDEX IF NOT EXISTS idx_devices_user_id ON public.devices(user_id);
CREATE INDEX IF NOT EXISTS idx_relay_messages_recipient ON public.relay_messages(recipient_device_id);
CREATE INDEX IF NOT EXISTS idx_relay_messages_sender ON public.relay_messages(sender_device_id);
CREATE INDEX IF NOT EXISTS idx_file_transfers_sender ON public.file_transfers(sender_device_id);
CREATE INDEX IF NOT EXISTS idx_file_transfers_receiver ON public.file_transfers(receiver_device_id);