-- Restore the deployed binary storage format on installations that applied 003.
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM information_schema.columns
            WHERE table_schema=current_schema() AND table_name='attachment' AND column_name='base64') THEN
   ALTER TABLE attachment RENAME COLUMN base64 TO bytes;
   ALTER TABLE attachment ALTER COLUMN bytes TYPE bytea USING decode(bytes,'base64');
 END IF;
END $$;
