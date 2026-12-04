# Servicio de descargas (Cloudflare)

Worker + Container (yt-dlp, ffmpeg, deno) + R2. Reemplaza al agente local para las canciones que YouTube no deja incrustar.

```
Backend (Railway) --POST /jobs {videoId}--> Worker --> Container (yt-dlp) 
        ^  GET /jobs/:id (cada 2 s: avance)            |
        |                                              v  el Worker pasa el mp4 a R2
TV  <-------- GET /v/<videoId>.mp4 (Range) <-------- R2 (se borra a las 24 h)
```

## Desplegar

Requisitos: cuenta de Cloudflare con plan **Workers Paid** (Containers lo exige), Docker Desktop abierto, `npm i` en esta carpeta.

```bash
cd downloader
npx wrangler login
npx wrangler r2 bucket create karaoke-videos
npx wrangler r2 bucket lifecycle add karaoke-videos expire-24h videos/ --expire-days 1
npx wrangler secret put API_KEY        # inventa una clave larga; la misma va al backend como DOWNLOADER_KEY
npx wrangler deploy                    # construye la imagen con Docker y la sube
```

`wrangler deploy` imprime la URL (`https://karaoke-downloader.<tu-subdominio>.workers.dev`).

En el backend (Railway) agrega:

```
DOWNLOADER_URL=https://karaoke-downloader.<tu-subdominio>.workers.dev
DOWNLOADER_KEY=<la misma API_KEY>
```

y aplica la migración `0027_cloud_download` (el `railway.json` ya corre las migraciones al desplegar, o `npx prisma migrate deploy`).

## Borrado a las 24 h

Doble seguro: la regla de ciclo de vida del bucket (granularidad de días) y un cron horario del Worker que borra lo subido hace más de `TTL_HOURS` (24).

## Si YouTube bloquea la descarga

Las IP de datacenter a veces reciben "Sign in to confirm you're not a bot". Opciones (secretos opcionales):

```bash
npx wrangler secret put YT_COOKIES     # contenido de un cookies.txt (formato Netscape) de una cuenta de YouTube secundaria
npx wrangler secret put YTDLP_PROXY    # p. ej. http://usuario:clave@proxy:puerto (proxy residencial)
npx wrangler deploy
```

## Probar

```bash
curl https://<worker>/health
curl -XPOST https://<worker>/jobs -H "Authorization: Bearer $API_KEY" -H "content-type: application/json" -d '{"videoId":"dQw4w9WgXcQ"}'
curl https://<worker>/jobs/dQw4w9WgXcQ -H "Authorization: Bearer $API_KEY"     # repetir hasta "ready"
curl -I https://<worker>/v/dQw4w9WgXcQ.mp4                                       # 200 + content-length
curl -r 0-99 -o /dev/null -w "%{http_code}\n" https://<worker>/v/dQw4w9WgXcQ.mp4  # 206
npx wrangler tail                                                                # logs en vivo
```
