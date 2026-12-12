EBI v23.14 — OPCIÓN A: MODO INTERLINEAL 100 % MANUAL EXACTO (0 % FALSOS POSITIVOS)
===================================================================================
Paquete acumulativo sobre v23.8–v23.13 (descomprime este único ZIP).

INSTALACIÓN:
1. Descomprime este ZIP en la raíz de Herramienta-Exegesis/ sobrescribiendo los archivos.
2. Sube los cambios a GitHub, redespliega en Coolify y recarga el navegador con Ctrl+F5.

QUÉ CAMBIA EN v23.14 (EXACTITUD 100 % SIN ADIVINACIÓN):
1. Lector Bíblico y Popover Interlineal (js/ebi-side-rail-pro.js):
   - Al hacer clic en cualquier palabra o versículo de LBLA, RVR1960 u otra versión, se abre
     el Interlineal limpio con la palabra de referencia arriba y todas las tarjetas griegas o
     hebreas del versículo sin subrayar nada adivinado.
   - Al hacer clic directamente en la tarjeta griega o hebrea deseada, se carga su Strong exacto,
     Multiléxico (5 diccionarios + TBESG/TBESH) y Morfología.
   - En AT (TAHOT+), al hacer clic en una tarjeta con prefijos inseparables (H9001–H9009, H853),
     abre directamente el lema raíz principal.
   - Eliminado el respaldo inseguro includes() al enviar notas sin tarjeta seleccionada.

2. Motor de Concordancia y Glosas Hebreas (js/ebi-concordance.js):
   - Eliminadas las tablas heurísticas frágiles de adivinación sobre texto español plano.
   - Reparada buildHebrewVerseSpanishGlosses(): ya no descarta los códigos secundarios en
     tokens multi-Strong de RV1960_SM, mejorando las glosas en español debajo de cada palabra hebrea.
   - Panel 🔎 Léxico inline: muestra el interlineal del versículo limpio para que selecciones el
     Strong o código morfológico exacto con un clic.
   - Botón «🏛️ Strong del verso» en Concordancia completa: abre directamente el Interlineal
     exacto de ese versículo.

3. Talleres de Markup y Morfología (js/ebi-original-matcher.js, markup-studio.js, morphology-studio.js):
   - Operan fielmente sobre el texto marcado sin precarga en segundo plano ni insignias Strong
     inventadas.
   - En Markup, «⊕ Unir» unifica filas manualmente de forma directa (con «✂» para separar).
   - En Morfología, el Registro Vivo ofrece vista «🔤 Agrupado» y «📋 Orden».

CONSERVA 100 % INTACTO:
- Todas las Biblias planas, todos los interlineales (TAHOT+, TAGNT+, WLC+, BHS+, iNA27+, iBY+,
  TGNT+, RV1960+), Multiléxico, TBESH, TBESG, decodificador morfológico CAMR_AF, Notas por
  versículo, Bóveda, Sermones, Modo Púlpito, Permisos por rol y botones a LogosKlogos.
