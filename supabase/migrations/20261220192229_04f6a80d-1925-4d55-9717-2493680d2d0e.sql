CREATE OR REPLACE FUNCTION public.can_view_role_definitions()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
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
      WHERE ur.user_id = auth.uid()
        AND (
          public.has_permission(auth.uid(), ur.company_id, 'settings.view')
          OR public.has_permission(auth.uid(), ur.company_id, 'settings.create')
          OR public.has_permission(auth.uid(), ur.company_id, 'settings.update')
          OR public.has_permission(auth.uid(), ur.company_id, 'settings.delete')
        )
    )
  );
$function$;