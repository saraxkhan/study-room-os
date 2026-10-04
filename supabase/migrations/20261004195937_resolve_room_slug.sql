-- Replace API route with a secure RPC
CREATE OR REPLACE FUNCTION public.resolve_room_slug(p_slug text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_room_id uuid;
BEGIN
  SELECT id INTO v_room_id FROM rooms WHERE slug = p_slug;
  RETURN v_room_id;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_room_slug(text) FROM public;
GRANT EXECUTE ON FUNCTION public.resolve_room_slug(text) TO anon, authenticated;
