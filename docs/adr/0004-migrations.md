# ADR-004: Migrations

## Decision

Se eligio Flyway Community Edition como herramienta para migraciones de la base de datos PostgreSQL que utilizara el proyecto.

## Justificacion

Se decidio Flyway porque:

1. Es una de las herramientas de migraciones mas probadas y utilizadas en produccion, y gran parte del proposito de este proyecto de aprendizaje es aprender y habituarse lo mas posible a las practicas y herramientas utilizadas en produccion.
2. El proposito de este proyecto es construir una plataforma de transacciones financieras, no construir una herramienta de migraciones (el cual seria un proyecto entero completamente aparte) para luego entonces continuar con la construccion de este proyecto. Aqui no reinventaremos la rueda.
3. Ahorro de tiempo utilizando una herramienta ya madura y probada.

## Otras alternativas consideradas

### Ejecucion manual de los scripts guardados en la carpeta `db/migrations`

Mas simple y sin dependencias adicionales, pero no llevas un registro del estado de cuales scripts se ejecutaron y cuales no, aunque se organizaran y gestionaran bien los scripts, aun asi requeriria la ejecucion 1 a 1 de cada script y sobre todo, no es la practica habitual y ademas perderiamos la oportunidad de utilizar practicas y herramientas que se utilizarian en produccion.

### node-pg-migrate

Resolveria bien el caso de uso de las migraciones, pero una de las restricciones de este proyecto es que escribire puro SQL, precisamente para pulir tambien esa parte que muchas veces le hace falta a muchos ingenieros de software habituados a los ORM, quiero escribir SQL, no un script de Javascript que luego se traduce a SQL. Ademas, aunque esta herramienta cumple la necesidad, esta acoplada a la tecnologia de NodeJS, que no necesariamente sera lo que se utilizara en otros proyectos en los que participe.

En pocas palabras, es mas facil que si alla fuera me toca un entorno donde se utilizan migraciones, se utilice Flyway a que se utilice esta herramienta, ya que para utilizarla primero tienen que utilizar NodeJS.

### Construir mi propia herramienta de migraciones

Interesante como proyecto de aprendizaje futuro para aprender sobre migraciones, locks y concurrencia, pero no es el foco de este proyecto, pararme a construir algo asi tan solo para ejecutar un simple paso de este proyecto seria contraproducente y desplazaria la finalizacion de este proyecto.

## Politica de migracion elegida

El enfoque elegido para definir los cambios es version-based migrations (tambien conocido como migraciones imperativas) ya que es el enfoque que utiliza la herramienta Flyway, para gestionar los cambios utilizaremos forward-only, es decir, cada migracion sera inmutable, si se necesita cambiar o revertir algo se hace una nueva migracion correctiva con esos cambios luego de una cuidadosa evaluacion de las migraciones anteriores, las migraciones seran transaccionales para evitar cambios parciales seguido del enfoque Expand and Contract, en vez de hacer cambios destructivos inmediatamente (como renombrar columnas) agregamos cambios compatibles con el estado actual de la aplicacion (por ejemplo, una columna nueva) pasamos los datos a esos nuevos cambios (por ejemplo, los datos actuales a la columna nueva), cambiamos la aplicacion para que lea esos nuevos cambios (en este ejemplo, que lea la columna nueva en vez de la vieja) y solo entonces consideramos ejecutar los cambios destructivos (por ejemplo, eliminar la columna antigua). Como la logica relacionada a SQL vivira principalmente en funciones y vistas, tambien utilizaremos repeteable migrations.

## Enfoques descartados
- State-based migrations: Se descartan porque el proyecto necesita controlar explícitamente cada cambio del esquema y mantener un historial reproducible de su evolución. La generación automática de diferencias puede introducir cambios inesperados.

- Reversible migrations (up/down): Se descartan como política operativa en entornos compartidos porque no todos los cambios son reversibles, especialmente cuando implican transformaciones o eliminación de datos. 

- Blue-Green database deployment: Se descarta inicialmente por su complejidad operativa y los costos de mantener y sincronizar dos entornos de base de datos.
## Formato y orden

- SQL puro en `db/migrations/`, un archivo por cambio.
- Versionadas: `V<numero>__<descripcion>.sql` (por ejemplo `V1__create_payments.sql`). Se aplican en orden numerico (V2 antes que V10), una sola vez.
- Repetibles: `R__<descripcion>.sql` para funciones y vistas. Se reaplican cuando cambia su contenido, siempre despues de todas las versionadas.
- Una migracion ya aplicada en un entorno compartido no se edita: Flyway guarda su checksum y `migrate` se niega a continuar si cambia.

## Que pasa si una migracion falla a mitad

PostgreSQL permite DDL transaccional y Flyway ejecuta **cada migracion versionada en su propia transaccion** (`FLYWAY_GROUP=false`, no se agrupan todas en una).

- **Falla una sentencia:** se hace `ROLLBACK` de esa migracion completa. No queda ningun cambio parcial y no se escribe fila en `flyway_schema_history`. Las migraciones anteriores siguen aplicadas y las posteriores no se ejecutan.
- **Como se corrige:** como la migracion fallida nunca llego a aplicarse, se edita ese mismo archivo y se vuelve a ejecutar `npm run db:migrate`. La regla de inmutabilidad solo aplica a lo que ya se aplico en algun entorno compartido.
- **Se cae el proceso o se corta la conexion (Ctrl-C, crash del contenedor):** Postgres hace rollback de la transaccion abierta al perder la conexion. Mismo resultado que arriba.
- **Dos ejecuciones a la vez** (por ejemplo dos instancias desplegandose): Flyway toma un lock sobre la base antes de migrar, asi que la segunda espera a que la primera termine.
- **Se cambio un archivo ya aplicado:** `validate` y `migrate` fallan por el checksum. La solucion es una migracion nueva que corrija. `flyway repair` solo realinea checksums y no se usa en entornos compartidos.

### Excepciones: sentencias que no admiten transaccion

`CREATE INDEX CONCURRENTLY`, `VACUUM` y similares no pueden ir dentro de una transaccion. Se aislan en su propia migracion con una sola sentencia y se desactiva la transaccion solo para ese archivo (`executeInTransaction=false`, en un `V<n>__<descripcion>.sql.conf` junto al script). Esa migracion **ya no es atomica**: si falla puede dejar un indice invalido (`indisvalid = false`). Por eso se escribe con `IF NOT EXISTS`, y ante un fallo se elimina el objeto a medias y se reintenta.

## Como se ejecutan

Flyway Community corre en Docker (servicio `flyway` de `docker-compose.yml`, perfil `tools`), asi que no hay que instalar nada y mantiene el costo en US$0. `FLYWAY_CLEAN_DISABLED=true` impide `flyway clean`.

### En local

```bash
npm run db:up         # levanta Postgres sano (ver docker-compose.yml)
npm run db:migrate    # aplica las migraciones pendientes
npm run db:info       # que esta aplicado, pendiente o fallido
npm run db:validate   # comprueba checksums sin cambiar nada
```

Para empezar de cero en local (borra los datos del volumen): `docker compose down -v`, luego `npm run db:up` y `npm run db:migrate`.

### En los tests

Los tests de integracion y e2e usan un Postgres desechable de Testcontainers (ver `test/e2e/global-setup.ts` y `test/integration/`), que nace vacio. Cuando exista la primera migracion, el setup debe aplicarla antes de los tests, con la misma imagen de Flyway sobre una red compartida con el contenedor de Postgres:

1. Crear una `Network` de Testcontainers y arrancar Postgres en ella con un alias (`postgres`).
2. Arrancar `flyway/flyway:11` en esa red con `-url=jdbc:postgresql://postgres:5432/<db>`, el usuario y la clave del contenedor, montando `db/migrations` en `/flyway/sql`, comando `migrate`, y esperar a que termine con codigo 0.
3. Si Flyway falla, el setup falla: ningun test corre contra un esquema a medias.

Asi los tests ejercitan exactamente los mismos scripts que produccion, nunca un esquema reconstruido a mano. Los tests unitarios no usan base de datos.

### En CI

El job ya tiene un servicio Postgres (`localhost:5432`). Para migrar se usa la action oficial `red-gate/setup-flyway`, que solo instala el CLI de Flyway en el runner; la migracion la lanza un paso normal con `run:`. Se prefiere al contenedor en CI porque evita descargar la imagen de Flyway en cada ejecucion y el comando va directo al Postgres del servicio, sin red ni volumenes de Docker. En local sigue siendo mas comodo el contenedor (ver arriba).

```yaml
- name: Setup Flyway
  uses: red-gate/setup-flyway@9a1ebc94354865192ff1b9eae201bb933d9ea313 # v3.3.5
  with:
    edition: community
    i-agree-to-the-eula: true
    version: <misma version mayor que flyway/flyway:11 de docker-compose.yml>

- name: Run database migrations
  run: flyway -url=jdbc:postgresql://localhost:5432/ftp -user=ftp -password=ftp_dev_password -locations=filesystem:db/migrations -cleanDisabled=true validate migrate
```

Decisiones y cuidados:

- **Fijada por SHA**, igual que el resto de actions de terceros (Dependabot la mantiene al ser `github-actions`). El comentario `# v3.3.5` dice a que version corresponde.
- **EULA:** la action obliga a aceptar el EULA de Redgate de forma explicita (`i-agree-to-the-eula`). La imagen de Docker tiene la misma licencia, solo que sin pedirlo. Se usa la edicion `community`, sin token ni correo.
- **Misma version que en local:** la `version` de la action y el tag `flyway/flyway:11` del compose deben ir alineados. Si se sube uno, se sube el otro en el mismo cambio.
- Las credenciales son las de desarrollo del servicio Postgres del job (las mismas de `.env.example`), no secretos reales.

> Estado: el servicio de compose y los scripts `db:*` estan listos y probados. Los pasos de Testcontainers y de CI se anaden junto con la primera migracion, que es cuando hay algo que aplicar; el formato exacto de `version` de la action y el paso de CI se confirman en esa primera ejecucion real.
