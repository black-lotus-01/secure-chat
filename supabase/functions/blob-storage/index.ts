import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Dynamically determine allowed origin for CORS. This allows restricting
// cross-origin requests to a specific domain in production. Fallback to '*'
// during development.
const corsOrigin = Deno.env.get('CORS_ALLOW_ORIGIN') ?? '*';
const corsHeaders = {
  'Access-Control-Allow-Origin': corsOrigin,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  console.log(`Blob Storage: ${req.method} ${req.url}`);

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? ''
  );

  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method;

  try {
    // Upload blob data
    if (method === 'POST' && path === '/upload') {
      const { content_hash, blob_data, content_type, encryption_key_hash, expires_at, metadata = {} } = await req.json();

      if (!content_hash || !blob_data || !content_type || !encryption_key_hash) {
        return new Response(
          JSON.stringify({ error: 'Missing required fields' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      console.log(`Uploading blob: ${content_hash}`);

      // Convert base64 to Uint8Array
      const binaryData = Uint8Array.from(atob(blob_data), c => c.charCodeAt(0));
      const storagePath = `blobs/${content_hash}`;

      // Upload to Supabase Storage
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('relay-blobs')
        .upload(storagePath, binaryData, {
          contentType: content_type,
          cacheControl: '3600',
          upsert: true
        });

      if (uploadError) {
        console.error('Error uploading blob:', uploadError);
        return new Response(
          JSON.stringify({ error: 'Failed to upload blob', details: uploadError.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Store metadata in database
      const { data: metadataData, error: metadataError } = await supabase
        .from('relay_blobs')
        .upsert({
          content_hash,
          storage_path: storagePath,
          content_type,
          content_size: binaryData.length,
          encryption_key_hash,
          expires_at: expires_at || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 days default
          metadata,
          access_count: 0,
          last_accessed_at: new Date().toISOString()
        }, {
          onConflict: 'content_hash'
        })
        .select('id')
        .single();

      if (metadataError) {
        console.error('Error storing blob metadata:', metadataError);
        // Clean up uploaded file
        await supabase.storage.from('relay-blobs').remove([storagePath]);
        
        return new Response(
          JSON.stringify({ error: 'Failed to store blob metadata', details: metadataError.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      console.log(`Blob uploaded successfully: ${content_hash}`);

      return new Response(
        JSON.stringify({
          success: true,
          blob_id: metadataData.id,
          content_hash,
          storage_path: storagePath,
          size: binaryData.length,
          uploaded_at: new Date().toISOString()
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Download blob data
    if (method === 'GET' && path === '/download') {
      const contentHash = url.searchParams.get('content_hash');

      if (!contentHash) {
        return new Response(
          JSON.stringify({ error: 'Content hash required' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      console.log(`Downloading blob: ${contentHash}`);

      // Get blob metadata
      const { data: blobMeta, error: metaError } = await supabase
        .from('relay_blobs')
        .select('*')
        .eq('content_hash', contentHash)
        .single();

      if (metaError) {
        console.error('Error getting blob metadata:', metaError);
        return new Response(
          JSON.stringify({ error: 'Blob not found' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Check if blob has expired
      if (new Date(blobMeta.expires_at) < new Date()) {
        return new Response(
          JSON.stringify({ error: 'Blob has expired' }),
          { status: 410, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Download from storage
      const { data: blobData, error: downloadError } = await supabase.storage
        .from('relay-blobs')
        .download(blobMeta.storage_path);

      if (downloadError) {
        console.error('Error downloading blob:', downloadError);
        return new Response(
          JSON.stringify({ error: 'Failed to download blob', details: downloadError.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Update access count
      await supabase
        .from('relay_blobs')
        .update({
          access_count: supabase.sql`access_count + 1`,
          last_accessed_at: new Date().toISOString()
        })
        .eq('id', blobMeta.id);

      // Convert blob to base64
      const arrayBuffer = await blobData.arrayBuffer();
      const uint8Array = new Uint8Array(arrayBuffer);
      const base64Data = btoa(String.fromCharCode(...uint8Array));

      console.log(`Blob downloaded successfully: ${contentHash}`);

      return new Response(
        JSON.stringify({
          success: true,
          content_hash: contentHash,
          content_type: blobMeta.content_type,
          content_size: blobMeta.content_size,
          blob_data: base64Data,
          metadata: blobMeta.metadata,
          downloaded_at: new Date().toISOString()
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Delete blob data
    if (method === 'DELETE' && path === '/delete') {
      const contentHash = url.searchParams.get('content_hash');

      if (!contentHash) {
        return new Response(
          JSON.stringify({ error: 'Content hash required' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      console.log(`Deleting blob: ${contentHash}`);

      // Get blob metadata
      const { data: blobMeta, error: metaError } = await supabase
        .from('relay_blobs')
        .select('*')
        .eq('content_hash', contentHash)
        .single();

      if (metaError) {
        console.error('Error getting blob metadata:', metaError);
        return new Response(
          JSON.stringify({ error: 'Blob not found' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Delete from storage
      const { error: deleteStorageError } = await supabase.storage
        .from('relay-blobs')
        .remove([blobMeta.storage_path]);

      if (deleteStorageError) {
        console.error('Error deleting blob from storage:', deleteStorageError);
      }

      // Delete metadata from database
      const { error: deleteMetaError } = await supabase
        .from('relay_blobs')
        .delete()
        .eq('content_hash', contentHash);

      if (deleteMetaError) {
        console.error('Error deleting blob metadata:', deleteMetaError);
        return new Response(
          JSON.stringify({ error: 'Failed to delete blob metadata', details: deleteMetaError.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      console.log(`Blob deleted successfully: ${contentHash}`);

      return new Response(
        JSON.stringify({
          success: true,
          content_hash: contentHash,
          deleted_at: new Date().toISOString()
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Cleanup expired blobs
    if (method === 'POST' && path === '/cleanup') {
      console.log('Cleaning up expired blobs');

      // Get expired blobs
      const { data: expiredBlobs, error: queryError } = await supabase
        .from('relay_blobs')
        .select('content_hash, storage_path')
        .lt('expires_at', new Date().toISOString());

      if (queryError) {
        console.error('Error querying expired blobs:', queryError);
        return new Response(
          JSON.stringify({ error: 'Failed to query expired blobs', details: queryError.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      let deletedCount = 0;
      const errors: string[] = [];

      // Delete each expired blob
      for (const blob of expiredBlobs) {
        try {
          // Delete from storage
          const { error: storageError } = await supabase.storage
            .from('relay-blobs')
            .remove([blob.storage_path]);

          if (storageError) {
            console.error(`Error deleting ${blob.storage_path} from storage:`, storageError);
            errors.push(`Storage deletion failed for ${blob.content_hash}: ${storageError.message}`);
          }

          // Delete from database
          const { error: dbError } = await supabase
            .from('relay_blobs')
            .delete()
            .eq('content_hash', blob.content_hash);

          if (dbError) {
            console.error(`Error deleting ${blob.content_hash} from database:`, dbError);
            errors.push(`Database deletion failed for ${blob.content_hash}: ${dbError.message}`);
          } else {
            deletedCount++;
          }
        } catch (error) {
          console.error(`Error deleting blob ${blob.content_hash}:`, error);
          errors.push(`Deletion failed for ${blob.content_hash}: ${error.message}`);
        }
      }

      console.log(`Cleanup completed: ${deletedCount} blobs deleted`);

      return new Response(
        JSON.stringify({
          success: true,
          deleted_count: deletedCount,
          total_expired: expiredBlobs.length,
          errors: errors.length > 0 ? errors : undefined,
          cleaned_at: new Date().toISOString()
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // List blobs (for admin/debugging)
    if (method === 'GET' && path === '/list') {
      const limit = parseInt(url.searchParams.get('limit') || '100');
      const offset = parseInt(url.searchParams.get('offset') || '0');

      console.log(`Listing blobs (limit: ${limit}, offset: ${offset})`);

      const { data: blobs, error: listError } = await supabase
        .from('relay_blobs')
        .select('content_hash, content_type, content_size, created_at, expires_at, access_count')
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (listError) {
        console.error('Error listing blobs:', listError);
        return new Response(
          JSON.stringify({ error: 'Failed to list blobs', details: listError.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({
          blobs: blobs || [],
          count: blobs?.length || 0,
          limit,
          offset
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Health check
    if (method === 'GET' && path === '/health') {
      return new Response(
        JSON.stringify({
          status: 'healthy',
          timestamp: new Date().toISOString(),
          service: 'blob-storage'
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
    console.error('Blob storage error:', error);
    return new Response(
      JSON.stringify({
        error: 'Internal server error',
        details: error.message,
        timestamp: new Date().toISOString()
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});