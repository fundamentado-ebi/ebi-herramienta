# Despliegue en Contabo + Coolify (`ebi.fundamentados.org`)

Esta aplicación incluye un servidor ligero en Node.js puro (`server.js`, cero dependencias `npm`) y un `Dockerfile` listo para desplegar en Coolify manteniendo persistentes todos los estudios en `./estudios/`.

## Pasos en Coolify

1. **Crear recurso nuevo** en tu proyecto de Coolify:
   - Selecciona tu repositorio Git (o carpeta del proyecto).
   - En **Build Pack**, elige **`Dockerfile`** (detectará `./Dockerfile` automáticamente).
2. **Dominio y Puerto:**
   - **Domains:** `https://ebi.fundamentados.org`
   - **Ports Exposes:** `3000`
3. **Almacenamiento Persistente (MUY IMPORTANTE para no perder estudios al redesplegar):**
   - Ve a la pestaña **Storages** del recurso en Coolify.
   - Añade un **Volume Mount**:
     - **Name:** `ebi-estudios`
     - **Destination Path (en contenedor):** `/app/estudios`
4. **Contraseña de Acceso Privado (recomendado):**
   - En la pestaña **Environment Variables**, agrega:
     - `EBI_ACCESS_PASSWORD` = `tu-contraseña-inicial`
   - Con esto, desde el primer segundo que despliegues nadie podrá entrar a `https://ebi.fundamentados.org` ni ver tus estudios sin ingresar tu contraseña.
   - **Cambiar la contraseña desde la app:** una vez dentro, ve a **`⚙️ Configuración → 🔐 Acceso y Contraseña`**; el cambio se guarda cifrado (`scrypt`) en `/app/estudios/.auth.json` (persistente entre redespliegues) y expulsa automáticamente cualquier sesión abierta en otros dispositivos.
   - *(Opcional)* También puedes definir `EBI_STUDIES_PIN` si deseas un PIN adicional solo para guardar/borrar en `./estudios/`.
5. **Deploy:** pulsa **Deploy**. Al abrir `https://ebi.fundamentados.org`, la barra de la Mesa de Trabajo mostrará automáticamente **`☁️ Servidor (./estudios/)`** y cualquier estudio que guardes estará disponible desde cualquier PC o dispositivo.

## Uso en tu PC local

- **Con servidor local (igual que en el VPS):** abre una terminal en la carpeta del proyecto y ejecuta `node server.js`, luego abre `http://localhost:3000`. Todo se guarda directamente en `./estudios/`.
- **Sin servidor (doble clic en `index.html` o `unificado.html`):** funciona 100% offline usando `localStorage`, y en Chrome/Edge puedes pulsar **`📁 Vincular carpeta local ./estudios/`** dentro de **`📂 Mis Estudios`** para leer y escribir directo en tu carpeta `./estudios/` del disco.
