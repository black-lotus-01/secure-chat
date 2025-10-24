import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Dynamically determine allowed origin for CORS. In production, set the
// CORS_ALLOW_ORIGIN environment variable to the domain hosting the UI. Fallback
// to '*' for development and testing.
const corsOrigin = Deno.env.get('CORS_ALLOW_ORIGIN') ?? '*';
const corsHeaders = {
  'Access-Control-Allow-Origin': corsOrigin,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Security constants
const RATE_LIMIT_WINDOW = 3600000; // 1 hour
const RATE_LIMIT_MAX_REQUESTS = 1000;
const MAX_MESSAGE_SIZE = 1048576; // 1MB
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface RelayMessage {
  message_hash: string;
  sender_device_id: string;
  recipient_device_id: string;
  encrypted_content: string;
  content_type: string;
  content_size: number;
  expires_at: string;
  priority?: number;
  metadata?: any;
}

interface RelayBlob {
  content_hash: string;
  content_type: string;
  content_size: number;
  encryption_key_hash: string;
  expires_at: string;
  metadata?: any;
}

// Utility functions
function validateDeviceId(deviceId: string): boolean {
  return typeof deviceId === 'string' && deviceId.length > 0 && deviceId.length <= 100;
}

async function verifyDeviceOwnership(supabase: any, deviceId: string, userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('devices')
    .select('user_id')
    .eq('device_id', deviceId)
    .maybeSingle();
  
  return !error && data && data.user_id === userId;
}

async function checkRateLimit(supabase: any, userId: string, endpoint: string): Promise<{ allowed: boolean; error?: string }> {
  const { data, error } = await supabase
    .from('rate_limits')
    .select('request_count, window_start')
    .eq('user_id', userId)
    .eq('endpoint', endpoint)
    .maybeSingle();

  const now = new Date();
  
  if (data) {
    const windowStart = new Date(data.window_start);
    const isWithinWindow = (now.getTime() - windowStart.getTime()) < RATE_LIMIT_WINDOW;

    if (isWithinWindow && data.request_count >= RATE_LIMIT_MAX_REQUESTS) {
      return { allowed: false, error: 'Rate limit exceeded. Try again later.' };
    }

    // Update rate limit
    if (isWithinWindow) {
      await supabase
        .from('rate_limits')
        .update({ request_count: data.request_count + 1 })
        .eq('user_id', userId)
        .eq('endpoint', endpoint);
    } else {
      await supabase
        .from('rate_limits')
        .update({ request_count: 1, window_start: now.toISOString() })
        .eq('user_id', userId)
        .eq('endpoint', endpoint);
    }
  } else {
    // Create new rate limit entry
    await supabase
      .from('rate_limits')
      .insert({
        user_id: userId,
        endpoint: endpoint,
        request_count: 1,
        window_start: now.toISOString()
      });
  }

  return { allowed: true };
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );

  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method;

  try {
    // Authenticate user
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Missing authorization header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Check rate limiting
    const rateLimitResult = await checkRateLimit(supabase, user.id, path);
    if (!rateLimitResult.allowed) {
      return new Response(
        JSON.stringify({ error: rateLimitResult.error }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Store message for offline delivery
    if (method === 'POST' && path === '/store-message') {
      const messageData: RelayMessage = await req.json();

      // Validate required fields
      if (!messageData.message_hash || !messageData.sender_device_id || 
          !messageData.recipient_device_id || !messageData.encrypted_content) {
        return new Response(
          JSON.stringify({ error: 'Missing required fields' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Validate device IDs
      if (!validateDeviceId(messageData.sender_device_id) || !validateDeviceId(messageData.recipient_device_id)) {
        return new Response(
          JSON.stringify({ error: 'Invalid device ID format' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Validate message size
      if (messageData.content_size > MAX_MESSAGE_SIZE) {
        return new Response(
          JSON.stringify({ error: `Message size exceeds ${MAX_MESSAGE_SIZE} bytes` }),
          { status: 413, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Verify device ownership
      const isOwner = await verifyDeviceOwnership(supabase, messageData.sender_device_id, user.id);
      if (!isOwner) {
        return new Response(
          JSON.stringify({ error: 'Forbidden: You do not own this device' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Check if message already exists
      const { data: existingMessage } = await supabase
        .from('relay_messages')
        .select('id')
        .eq('message_hash', messageData.message_hash)
        .maybeSingle();

      if (existingMessage) {
        return new Response(
          JSON.stringify({ 
            success: true, 
            message: 'Message already stored',
            message_id: existingMessage.id 
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Store the message
      const { data: storedMessage, error: storeError } = await supabase
        .from('relay_messages')
        .insert({
          message_hash: messageData.message_hash,
          sender_device_id: messageData.sender_device_id,
          recipient_device_id: messageData.recipient_device_id,
          encrypted_content: messageData.encrypted_content,
          content_type: messageData.content_type,
          content_size: messageData.content_size,
          expires_at: messageData.expires_at,
          priority: messageData.priority || 1,
          metadata: messageData.metadata || {}
        })
        .select('id')
        .single();

      if (storeError) {
        return new Response(
          JSON.stringify({ error: 'Failed to store message' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Update sender statistics
      await supabase.rpc('update_relay_stats', {
        device_id_param: messageData.sender_device_id,
        messages_sent_delta: 1,
        bytes_sent_delta: messageData.content_size
      });

      return new Response(
        JSON.stringify({ 
          success: true, 
          message_id: storedMessage.id,
          stored_at: new Date().toISOString()
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Retrieve pending messages for a device
    if (method === 'GET' && path === '/get-messages') {
      const deviceId = url.searchParams.get('device_id');
      const limit = parseInt(url.searchParams.get('limit') || '50');

      if (!deviceId || !validateDeviceId(deviceId)) {
        return new Response(
          JSON.stringify({ error: 'Invalid device ID' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Verify device ownership
      const isOwner = await verifyDeviceOwnership(supabase, deviceId, user.id);
      if (!isOwner) {
        return new Response(
          JSON.stringify({ error: 'Forbidden: You do not own this device' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Get pending messages using the database function
      const { data: messages, error: messagesError } = await supabase
        .rpc('get_pending_messages', { device_id_param: deviceId });

      if (messagesError) {
        return new Response(
          JSON.stringify({ error: 'Failed to retrieve messages' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Limit results
      const limitedMessages = messages.slice(0, limit);

      // Update recipient statistics if messages found
      if (limitedMessages.length > 0) {
        const totalBytes = limitedMessages.reduce((sum: number, msg: any) => sum + msg.content_size, 0);
        await supabase.rpc('update_relay_stats', {
          device_id_param: deviceId,
          messages_received_delta: limitedMessages.length,
          bytes_received_delta: totalBytes
        });
      }

      return new Response(
        JSON.stringify({ 
          messages: limitedMessages,
          count: limitedMessages.length,
          has_more: messages.length > limit
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Confirm message delivery
    if (method === 'POST' && path === '/confirm-delivery') {
      const { message_id, device_id, metadata = {} } = await req.json();

      if (!message_id || !device_id || !validateDeviceId(device_id)) {
        return new Response(
          JSON.stringify({ error: 'Invalid parameters' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Verify device ownership
      const isOwner = await verifyDeviceOwnership(supabase, device_id, user.id);
      if (!isOwner) {
        return new Response(
          JSON.stringify({ error: 'Forbidden: You do not own this device' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Mark message as delivered
      const { error: updateError } = await supabase
        .from('relay_messages')
        .update({ 
          status: 'delivered', 
          delivered_at: new Date().toISOString(),
          delivery_attempts: supabase.sql`delivery_attempts + 1`
        })
        .eq('id', message_id)
        .eq('recipient_device_id', device_id);

      if (updateError) {
        return new Response(
          JSON.stringify({ error: 'Failed to confirm delivery' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Record delivery confirmation
      await supabase
        .from('delivery_confirmations')
        .insert({
          message_id,
          recipient_device_id: device_id,
          delivery_metadata: metadata
        });

      return new Response(
        JSON.stringify({ 
          success: true,
          confirmed_at: new Date().toISOString()
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Store blob data
    if (method === 'POST' && path === '/store-blob') {
      const blobData: RelayBlob = await req.json();
      
      console.log('Storing blob:', blobData.content_hash);

      // Validate required fields
      if (!blobData.content_hash || !blobData.content_type || 
          !blobData.encryption_key_hash) {
        return new Response(
          JSON.stringify({ error: 'Missing required fields' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Check if blob already exists
      const { data: existingBlob } = await supabase
        .from('relay_blobs')
        .select('id, storage_path')
        .eq('content_hash', blobData.content_hash)
        .single();

      if (existingBlob) {
        // Update access count
        await supabase
          .from('relay_blobs')
          .update({ 
            access_count: supabase.sql`access_count + 1`,
            last_accessed_at: new Date().toISOString()
          })
          .eq('id', existingBlob.id);

        return new Response(
          JSON.stringify({ 
            success: true, 
            message: 'Blob already exists',
            blob_id: existingBlob.id,
            storage_path: existingBlob.storage_path
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Generate storage path
      const storagePath = `blobs/${blobData.content_hash}`;

      // Store blob metadata
      const { data: storedBlob, error: storeError } = await supabase
        .from('relay_blobs')
        .insert({
          content_hash: blobData.content_hash,
          storage_path: storagePath,
          content_type: blobData.content_type,
          content_size: blobData.content_size,
          encryption_key_hash: blobData.encryption_key_hash,
          expires_at: blobData.expires_at,
          metadata: blobData.metadata || {}
        })
        .select('id')
        .single();

      if (storeError) {
        console.error('Error storing blob metadata:', storeError);
        return new Response(
          JSON.stringify({ error: 'Failed to store blob metadata', details: storeError.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      console.log('Blob metadata stored successfully:', storedBlob.id);

      return new Response(
        JSON.stringify({ 
          success: true, 
          blob_id: storedBlob.id,
          storage_path: storagePath,
          stored_at: new Date().toISOString()
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get blob metadata
    if (method === 'GET' && path === '/get-blob') {
      const contentHash = url.searchParams.get('content_hash');

      if (!contentHash) {
        return new Response(
          JSON.stringify({ error: 'Content hash required' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      console.log(`Getting blob metadata for: ${contentHash}`);

      const { data: blob, error: blobError } = await supabase
        .from('relay_blobs')
        .select('*')
        .eq('content_hash', contentHash)
        .single();

      if (blobError) {
        console.error('Error getting blob:', blobError);
        return new Response(
          JSON.stringify({ error: 'Blob not found' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Update access count
      await supabase
        .from('relay_blobs')
        .update({ 
          access_count: supabase.sql`access_count + 1`,
          last_accessed_at: new Date().toISOString()
        })
        .eq('id', blob.id);

      console.log(`Retrieved blob metadata: ${blob.id}`);

      return new Response(
        JSON.stringify({ blob }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Clean up expired data
    if (method === 'POST' && path === '/cleanup') {
      console.log('Running cleanup of expired data');

      const { data: cleanupResult, error: cleanupError } = await supabase
        .rpc('cleanup_expired_relay_data');

      if (cleanupError) {
        console.error('Error during cleanup:', cleanupError);
        return new Response(
          JSON.stringify({ error: 'Cleanup failed', details: cleanupError.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      console.log(`Cleanup completed, removed ${cleanupResult} items`);

      return new Response(
        JSON.stringify({ 
          success: true,
          items_cleaned: cleanupResult,
          cleaned_at: new Date().toISOString()
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get relay statistics
    if (method === 'GET' && path === '/stats') {
      const deviceId = url.searchParams.get('device_id');

      if (!deviceId) {
        return new Response(
          JSON.stringify({ error: 'Device ID required' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      console.log(`Getting stats for device: ${deviceId}`);

      const { data: stats, error: statsError } = await supabase
        .from('relay_stats')
        .select('*')
        .eq('device_id', deviceId)
        .single();

      if (statsError && statsError.code !== 'PGRST116') {
        console.error('Error getting stats:', statsError);
        return new Response(
          JSON.stringify({ error: 'Failed to get stats', details: statsError.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const defaultStats = {
        device_id: deviceId,
        messages_sent: 0,
        messages_received: 0,
        bytes_sent: 0,
        bytes_received: 0,
        last_activity: new Date().toISOString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      return new Response(
        JSON.stringify({ stats: stats || defaultStats }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Health check
    if (method === 'GET' && path === '/health') {
      return new Response(
        JSON.stringify({ 
          status: 'healthy',
          timestamp: new Date().toISOString(),
          service: 'relay-api'
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Route not found
    return new Response(
      JSON.stringify({ error: 'Route not found' }),
      { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
