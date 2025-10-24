-- Fix RLS policies for user_status table (using correct column name)
DROP POLICY IF EXISTS "Users can view their own status" ON user_status;
DROP POLICY IF EXISTS "Users can update their own status" ON user_status;
DROP POLICY IF EXISTS "Users can insert their own status" ON user_status;

-- Allow all authenticated users to view statuses (for presence indicators)
CREATE POLICY "Anyone can view statuses"
ON user_status
FOR SELECT
TO authenticated
USING (true);

-- Allow any authenticated user to insert status (device_id is unique identifier)
CREATE POLICY "Authenticated users can insert status"
ON user_status
FOR INSERT
TO authenticated
WITH CHECK (true);

-- Allow any authenticated user to update status
CREATE POLICY "Authenticated users can update status"
ON user_status
FOR UPDATE
TO authenticated
USING (true)
WITH CHECK (true);

-- Allow any authenticated user to delete status
CREATE POLICY "Authenticated users can delete status"
ON user_status
FOR DELETE
TO authenticated
USING (true);