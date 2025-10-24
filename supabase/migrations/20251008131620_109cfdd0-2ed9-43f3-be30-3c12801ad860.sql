-- Create blocked_contacts table
CREATE TABLE public.blocked_contacts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  blocker_device_id TEXT NOT NULL,
  blocked_device_id TEXT NOT NULL,
  blocked_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  reason TEXT,
  UNIQUE(blocker_device_id, blocked_device_id)
);

ALTER TABLE public.blocked_contacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their blocked contacts"
ON public.blocked_contacts
FOR ALL
USING (
  blocker_device_id IN (
    SELECT device_id FROM devices WHERE user_id = auth.uid()
  )
);

-- Create pinned_contacts table
CREATE TABLE public.pinned_contacts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  device_id TEXT NOT NULL,
  pinned_device_id TEXT NOT NULL,
  pinned_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  pin_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE(device_id, pinned_device_id)
);

ALTER TABLE public.pinned_contacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their pinned contacts"
ON public.pinned_contacts
FOR ALL
USING (
  device_id IN (
    SELECT device_id FROM devices WHERE user_id = auth.uid()
  )
);

-- Create user_status table
CREATE TABLE public.user_status (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  device_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'offline',
  status_message TEXT,
  last_seen TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CHECK (status IN ('online', 'away', 'offline'))
);

ALTER TABLE public.user_status ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view all statuses"
ON public.user_status
FOR SELECT
USING (auth.role() = 'authenticated');

CREATE POLICY "Users update own status"
ON public.user_status
FOR ALL
USING (
  device_id IN (
    SELECT device_id FROM devices WHERE user_id = auth.uid()
  )
);

-- Create message_deletions table (for tracking deleted messages)
CREATE TABLE public.message_deletions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  message_hash TEXT NOT NULL,
  deleted_by_device_id TEXT NOT NULL,
  deleted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  deletion_type TEXT NOT NULL DEFAULT 'local',
  CHECK (deletion_type IN ('local', 'remote'))
);

ALTER TABLE public.message_deletions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their message deletions"
ON public.message_deletions
FOR ALL
USING (
  deleted_by_device_id IN (
    SELECT device_id FROM devices WHERE user_id = auth.uid()
  )
);

-- Create indexes for performance
CREATE INDEX idx_blocked_contacts_blocker ON public.blocked_contacts(blocker_device_id);
CREATE INDEX idx_pinned_contacts_device ON public.pinned_contacts(device_id);
CREATE INDEX idx_user_status_device ON public.user_status(device_id);
CREATE INDEX idx_message_deletions_hash ON public.message_deletions(message_hash);

-- Function to update user status last_seen
CREATE OR REPLACE FUNCTION public.update_user_status_last_seen(device_id_param TEXT)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_status (device_id, status, last_seen)
  VALUES (device_id_param, 'online', now())
  ON CONFLICT (device_id)
  DO UPDATE SET
    last_seen = now(),
    status = 'online',
    updated_at = now();
END;
$$;