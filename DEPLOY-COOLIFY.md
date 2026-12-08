# Despliegue en Contabo + Coolify (`ebi.fundamentados.org`)

Esta aplicación incluye un servidor ligero en Node.js puro (`server.js`, cero dependencias `npm`) y un `Dockerfile` listo para desplegar en Coolify desde tu repositorio GitHub **`fundamentado-ebi/ebi-herramienta`**.

## Pasos en Coolify

1. **Crear recurso nuevo** en tu proyecto de Coolify conectado a `fundamentado-ebi/ebi-herramienta`:
   - **Build Pack:** `Dockerfile`
   - **Domains:** `https://ebi.fundamentados.org`
   - **Ports Exposes:** `3000`
2. **Almacenamiento Persistente (para recordar tu contraseña y config entre redespliegues):**
   - En la pestaña **Storages**, añade un **Volume Mount**:
     - **Name:** `ebi-estudios`
     - **Destination Path:** `/app/estudios`
3. **Variables de Entorno en Coolify (pestaña Environment Variables):**
   - **`EBI_ADMIN_PASSWORD`** = `tu-clave-admin-privada` *(**Recomendada para uso multiusuario:** protege en el servidor tu cuenta de GitHub, API Keys de IA, Colores Analíticos y Contraseñas; los demás usuarios solo guardan/cargan en su propia PC `.json` y ajustan su tema Claro/Oscuro)*
   - **`EBI_ACCESS_PASSWORD`** = `tu-contraseña-de-grupo` *(opcional: bloquea el ingreso general a la herramienta; solo el Administrador podrá cambiarla o quitarla desde `⚙️ Configuración → 🔐 Acceso y Contraseña`)*
   - **`GITHUB_TOKEN`** = `github_pat_...` *(Fine-grained token de GitHub con permiso `Contents: Read and write` sobre `fundamentado-ebi/ebi-herramienta` para guardar y borrar estudios directamente en `estudios/`)*
   - *(Opcionales — ya vienen configuradas por defecto y también se pueden cambiar en `⚙️ Configuración → 💾 Sesión y Data`):*
     - `GITHUB_REPO` = `fundamentado-ebi/ebi-herramienta`
     - `GITHUB_BRANCH` = `main`
     - `GITHUB_FOLDER` = `estudios`
4. **Deploy:** pulsa **Deploy**. Tus estudios se guardan directamente como commits `.json` en `fundamentado-ebi/ebi-herramienta/estudios/` (con `[skip ci]` en el mensaje) y podrás abrirlos desde cualquier PC o celular.

## Uso en tu PC local (`file://` o `node server.js`)

- Al abrir `index.html` directo en tu navegador, ve a **`⚙️ Configuración → 💾 Sesión y Data`**, pega tu `GitHub Token` (y deja el repo por defecto `fundamentado-ebi/ebi-herramienta` o cambia a otro) y tus estudios se guardarán y leerán directo en GitHub igual que en el VPS.
