CREATE OR REPLACE FUNCTION public.can_view_role_definitions()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE c.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.user_roles ur
      JOIN public.role_permissions rp ON rp.role_id = ur.role_id
      JOIN public.permissions p ON p.id = rp.permission_id
      WHERE ur.user_id = auth.uid()
        AND p.code IN ('settings.view', 'settings.create', 'settings.update', 'settings.delete')
    )
  );
$function$;

REVOKE EXECUTE ON FUNCTION public.can_view_role_definitions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_role_definitions() TO authenticated, service_role;

DROP POLICY IF EXISTS "roles_read_authenticated" ON public.roles;
CREATE POLICY "roles_read_authenticated"
ON public.roles
FOR SELECT
TO authenticated
USING (
  public.can_view_role_definitions()
  OR EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role_id = roles.id
  )
);

DROP POLICY IF EXISTS "permissions_read_authenticated" ON public.permissions;
CREATE POLICY "permissions_read_authenticated"
ON public.permissions
FOR SELECT
TO authenticated
USING (
  public.can_view_role_definitions()
  OR EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.role_permissions rp ON rp.role_id = ur.role_id
    WHERE ur.user_id = auth.uid()
      AND rp.permission_id = permissions.id
  )
);

DROP POLICY IF EXISTS "role_permissions_read_authenticated" ON public.role_permissions;
CREATE POLICY "role_permissions_read_authenticated"
ON public.role_permissions
FOR SELECT
TO authenticated
USING (
  public.can_view_role_definitions()
  OR EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role_id = role_permissions.role_id
  )
);

DROP POLICY IF EXISTS "Public Access for product-media" ON storage.objects;
CREATE POLICY "product_media_select_company"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'product-media'
  AND public.user_has_company_access(((storage.foldername(name))[1])::uuid)
);