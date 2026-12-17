DO $$
BEGIN
 IF EXISTS (
   SELECT 1
   FROM information_schema.columns
   WHERE table_schema=current_schema()
     AND table_name='attachment'
     AND column_name='bytes'
 ) THEN
   ALTER TABLE attachment RENAME COLUMN bytes TO base64;
   ALTER TABLE attachment
     ALTER COLUMN base64 TYPE text
     USING replace(replace(encode(base64, 'base64'), E'\n', ''), E'\r', '');
 END IF;
END $$;
