-- Increase room slug entropy to 16 chars
ALTER TABLE public.rooms
ALTER COLUMN slug SET DEFAULT substr(replace(gen_random_uuid()::text,'-',''), 1, 16);

-- Regenerate existing slugs
UPDATE public.rooms
SET slug = substr(replace(gen_random_uuid()::text,'-',''), 1, 16);
