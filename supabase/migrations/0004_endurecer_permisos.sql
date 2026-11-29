-- ============================================================================
-- 0004_endurecer_permisos.sql
-- Correcciones de seguridad posteriores a la auditoría.
-- La migración 0001 otorgó UPDATE de tabla completa a `authenticated`, lo que
-- permitía cambiar cliente_id/rol en perfiles y escalar de tenant. Aquí se
-- sustituye por GRANTs de columna mínimos. service_role conserva TODO.
-- ============================================================================

-- Perfiles: el usuario solo puede cambiar su nombre visible. Nunca rol ni
-- cliente_id (la policy WITH CHECK de cliente no bastaba por sí sola).
revoke update on public.perfiles from authenticated;
grant update (nombre_visible) on public.perfiles to authenticated;

-- Solicitudes: un analista debe poder decidir, pero no reasignar la solicitud
-- a otro cliente ni alterar el score calculado por el servidor.
revoke update on public.solicitudes from authenticated;
grant update (estado, analista_user_id, motivo, fecha_decision)
  on public.solicitudes to authenticated;

-- Recordatorios: el cliente solo marca leído; el analista además puede crear.
revoke update on public.recordatorios from authenticated;
grant update (leido, updated_at) on public.recordatorios to authenticated;
grant insert (cuota_id, cliente_id, analista_user_id, fecha, canal, mensaje)
  on public.recordatorios to authenticated;

-- Notificaciones: el usuario solo marca leído.
revoke update on public.notificaciones from authenticated;
grant update (leido, updated_at) on public.notificaciones to authenticated;

-- Nota: las policies RLS se mantienen; estos GRANTs son una segunda barrera.
-- ============================================================================
-- Fin de 0004_endurecer_permisos.sql
-- ============================================================================
