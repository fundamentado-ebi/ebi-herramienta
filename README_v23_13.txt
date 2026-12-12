EBI v23.13 — CORRECCIÓN RAÍZ DE EXACTITUD INTERLINEAL Y PRIORIDAD ORIGINALES
============================================================================
Paquete acumulativo sobre v23.8–v23.12 (descomprime este único ZIP).

INSTALACIÓN:
1. Descomprime este ZIP en la raíz de Herramienta-Exegesis/ sobrescribiendo los archivos.
2. Sube los cambios a GitHub, redespliega en Coolify y recarga con Ctrl+F5.

PROBLEMA RAÍZ CORREGIDO Y ERRORES SIMILARES ELIMINADOS:
1. CERO respaldo posicional ciego (js/ebi-concordance.js + js/ebi-original-matcher.js + js/ebi-side-rail-pro.js):
   - Antes: cuando una palabra española no coincidía literalmente con la glosa de TAGNT+/TAHOT+,
     el motor elegía el token griego/hebreo más cercano por porcentaje del versículo y lo devolvía
     como acierto real (causando «todo» -> G846 αὐτός, «es» -> G846/G3739, «medio» -> G3588 ὁ).
   - Ahora: la posición relativa (relPos) SOLO desempata entre coincidencias léxicas genuinas.
     Si una palabra añadida por la traducción española no existe en el original (ej. «repito» en Col 1:20),
     NO inventa un Strong falso: el Registro Vivo queda limpio y el Interlineal muestra un aviso honesto
     para que elijas manualmente la tarjeta original si lo deseas.
2. Flexión española completa + glosas literales de TAGNT+/TAHOT+ (js/ebi-concordance.js):
   - Reconoce género y número (todo/toda/todos/todas -> G3956 πᾶς; santo/santas -> G40; creados/creadas).
   - Reconoce la cópula verbal (es, son, era, fue, ser, sea -> G1510 εἰμί / H1961) aunque TAGNT+ use
     glosas perifrásticas como «está siendo».
   - Distingue glosa principal frente a texto implícito entre paréntesis como «todas (cosas)».
3. Desambiguación diacrítica estricta (error hermano detectado en toda la Biblia):
   - Antes: al quitar tildes, «Él» (pronombre G846) competía con «el» (artículo G3588); igual «sí»/«si»,
     «más»/«mas», «sé»/«se», «dé»/«de».
   - Ahora: se separan de forma estricta antes de normalizar.
4. Contexto de locuciones multi-palabra (pasado desde Biblia, Morfología y Markup):
   - «por medio de» -> G1223 διά (nunca G3588 ni G3319), «en medio de» -> G3319 μέσος,
     «a fin de que» -> G2443 ἵνα, «de entre» -> G1537 ἐκ, «ya sean» -> G1535 εἴτε,
     «sin embargo», «para siempre», «por tanto», «delante de», «he aquí».
5. Respaldo semántico sobre Strong/Multiléxico habilitado para NT Griego y AT Hebreo:
   - Antes solo funcionaba en Hebreo (AT). Ahora también resuelve diferencias léxicas entre LBLA/NVI/NTV
     y glosas literales griegas (ej. «primacía» -> G4409 πρωτεύω, «libró» -> G4506, «trasladó» -> G3179),
     con filtro contra palabras funcionales y meta-palabras de diccionario.
6. Corrección en panel Léxico y popover Interlineal:
   - Ya no precarga el Strong o Morfología de la primera palabra del versículo cuando hiciste clic en
     una palabra específica sin equivalencia 1:1.
