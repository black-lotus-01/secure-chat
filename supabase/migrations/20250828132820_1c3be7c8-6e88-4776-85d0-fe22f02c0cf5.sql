-- Fix security warnings by setting search_path on functions

-- Update the update_updated_at_column function with proper search_path
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER 
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Update the cleanup_expired_discovery_sessions function with proper search_path
CREATE OR REPLACE FUNCTION public.cleanup_expired_discovery_sessions()
RETURNS void 
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.discovery_sessions 
  WHERE expires_at < now();
END;
$$;

-- Update the update_device_last_seen function with proper search_path
CREATE OR REPLACE FUNCTION public.update_device_last_seen(device_id_param TEXT)
RETURNS void 
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.devices 
  SET last_seen = now(), status = 'online'
  WHERE device_id = device_id_param;
END;
$$;