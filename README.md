# Cinegold

Sistema académico de cartelera, reservas y administración de cine. El proyecto separa la interfaz web y la API, y usa SQL Server como almacenamiento.

## Componentes

- `frontend/`: aplicación React con Vite.
- `backend/`: API REST en Node.js y Express, control de acceso y conexión a SQL Server.
- `backend/migrations/`: cambios incrementales de esquema requeridos por la aplicación.

## Requisitos

- Node.js y pnpm.
- SQL Server con la base `CinegoldDB` restaurada o creada.
- Microsoft ODBC Driver 17 for SQL Server.
- En Windows, la cuenta que ejecute la API debe tener permisos en la base cuando se use autenticación integrada.

## Configuración local

1. Copia `backend/.env.example` como `backend/.env` y ajusta `DB_SERVER`, `DB_INSTANCE_NAME` y los parámetros de SQL Server de tu equipo.
2. Genera un valor aleatorio propio para `JWT_SECRET`. No uses ni publiques secretos reales.
3. Copia `frontend/.env.example` como `frontend/.env`; ajusta `VITE_API_ORIGIN` solo si la API no corre en `http://localhost:5000`.
4. En terminales separadas, instala dependencias dentro de `backend` y `frontend` con `pnpm install`.
5. Inicia la API desde `backend` con `pnpm dev` y el frontend desde `frontend` con `pnpm dev`.
6. Abre `http://localhost:3000`.

El repositorio no incluye archivos `.env`, respaldos de la base de datos ni datos de acceso. Para preparar la base, restaura el respaldo entregado por separado o aplica las migraciones que correspondan a tu instancia.

## Configuración de base de datos

La plantilla usa autenticación integrada de Windows por defecto (`DB_AUTH=windows`). Cambia el nombre de servidor/instancia para cada computadora y confirma que la cuenta de Windows del proceso Node tenga permisos en `CinegoldDB`. Si se configura otro método de autenticación, guarda las credenciales únicamente en el `.env` local.
