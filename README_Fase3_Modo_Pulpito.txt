EBI v23.2 — FASE 3: MODO PÚLPITO (PODIUM MODE) Y ENTREGABLES LIMPIOS
====================================================================
Prerrequisito: tener instaladas Fase 1 (v23.0) y Fase 2 (v23.1).

INSTALACIÓN:
1. Descomprime este ZIP directamente en la raíz de Herramienta-Exegesis/.
2. Sube/redespliega en Coolify y recarga el navegador con Ctrl+F5.

CONTENIDO DEL PAQUETE (6 archivos):
1. js/ebi-podium-mode.js (window.EBIPodiumMode)
   - Modo Púlpito a pantalla completa en columna única de ancho completo.
   - Tipografía ajustable al vuelo (16px – 44px) y 3 temas de alto contraste (Día, Sepia, Nocturno).
   - Conmutador Continuo (scroll) vs Tarjetas (paso a paso ← / → sin scroll vertical, ideal móvil/tablet).
   - Cronómetro de predicación con alertas suaves (en ritmo, últimos 5 min en ámbar, exceso en rojo pulsante) + reloj actual.
   - Wake Lock API (🔒 evita que la pantalla de tablet/Android se apague mientras predicas).
   - Barra rápida de saltos a los puntos principales del sermón y control de visibilidad de Prompts/Colores.
   - Registro de predicación (deliveryLog): guarda fecha, lugar, duración real y notas post-sermón en GitHub/PC.
   - Generador de HTML autónomo de Púlpito offline (1 solo archivo portátil) + Bosquejo/Hoja Iglesia imprimibles
     y Diapositivas proyectables a pantalla completa.
   - 0 escrituras en localStorage.

2. podium-mode.css
   - Estilos encapsulados (.epm-*) optimizados para escritorio, tablet y Android.

3. js/sermon-studio.js (v23.2)
   - Añade botón verde «🎙️ Modo Púlpito» (atajo F9) en la barra superior.
   - Conecta «Imprimir / PDF», «📱 HTML Púlpito» y «🖥️ Proyectar Pantalla Completa» en las sub-vistas.
   - Muestra el Historial de Predicación (deliveryLog) en la ficha del sermón.

4. index.html
   - Vincula `./podium-mode.css` y `./js/ebi-podium-mode.js`.

5. auditoria_fase3_modo_pulpito.json
   - Reporte de verificación técnica (0 errores JS/CSS/HTML, 0 fugas).

6. README_Fase3_Modo_Pulpito.txt
   - Esta guía de instalación y uso.
