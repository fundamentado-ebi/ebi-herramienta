FROM node:20-alpine

WORKDIR /app

COPY . .

RUN mkdir -p /app/estudios/packs /app/estudios/morphology /app/estudios/markup /app/estudios/phrasing /app/estudios/arcing /app/estudios/diagramming /app/estudios/compendium /app/estudios/pizarra

ENV PORT=3000
ENV HOST=0.0.0.0
ENV EBI_STUDIES_DIR=/app/estudios

EXPOSE 3000

VOLUME ["/app/estudios"]

CMD ["node", "server.js"]
