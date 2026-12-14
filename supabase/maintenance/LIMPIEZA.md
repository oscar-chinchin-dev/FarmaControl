# Limpieza controlada — no autorizada para ejecución

El SQL `cleanup-test-data.sql` está preparado para revisión, no aplicado. Se bloquea con la bandera `NO` y termina en `ROLLBACK`. No contiene `TRUNCATE`, `CASCADE`, eliminación de cuentas ni desactivación de RLS.

1. Detener nuevas escrituras y envíos; conciliar cualquier notificación `enviando` o incierta. Obtener respaldo completo consistente y ensayar su restauración, además de la exportación de aplicación ya realizada. Ver `ADMINISTRACION.md`.
2. Revisar el inventario exacto de UUID, códigos y auditorías; no seleccionar datos solo por mes, fecha o usuario. Regenerar el inventario si hubo nuevas pruebas. Revisar cuentas Auth sin perfil con `inventory-admin.sql` antes de decidir si alguna cuenta adicional es ficticia.
3. Obtener autorización explícita que mencione el inventario definitivo. La autorización de pruebas de escritura no autoriza borrar esos datos.
4. Ensayar el SQL en una copia aislada. La prueba `supabase/tests/cleanup.test.mjs` verifica el bloqueo, el rollback y el orden de relaciones en PostgreSQL local. No ejecuta eliminaciones remotas.
5. Solo después de aprobación, cambiar la bandera a `HANDOFF10_APPROVED`, volver a comprobar las filas y ejecutar primero con `ROLLBACK`. Revisar los conteos restantes. Luego ejecutar la misma versión aprobada sustituyendo el último rollback por commit.
6. Orden de eliminación: notificaciones → reportes → auditorías asociadas → registros → folios → códigos ficticios de catálogo sin referencias externas. Conservar configuración y los dos perfiles/UUID que se reutilizarán. No eliminar cuentas Auth por SQL; cualquier cuenta sobrante requiere revisión separada y respaldo específico.
7. Verificar que no queda ningún folio editable o publicación ficticia, y que ambos perfiles pueden iniciar sesión y empezar la primera revisión real. Mantener correo en modo prueba hasta otra autorización.

El inventario preparado incluye **5 folios, 15 registros, 9 códigos de catálogo, 5 reportes, 9 notificaciones y 53 auditorías**. El folio de marzo y el registro manual `4444` fueron confirmados ficticios por el responsable; no se seleccionan por su descripción de medicamento. Se incluyen por UUID siete auditorías de configuración: tres guardados sin cambios de H08 y cuatro cambios/restauraciones del ensayo H10. No se usa una eliminación global de auditoría.

Las cuentas existentes se reutilizarán como usuarios definitivos; cambiar nombres y contraseñas tras aprobación, conservando UUID y roles. No se propone eliminarlas. Las cuentas Auth sin perfil todavía requieren inventario administrativo. El SQL deja configuración y ambos perfiles intactos. Sin nuevas escrituras, el resultado esperado es cero filas en las seis tablas de negocio/pruebas (`folios`, `medication_records`, `medications`, `published_reports`, `notifications`, `audit_events`), 2 perfiles y 1 configuración. Un dato ajeno al inventario debe conservarse.
