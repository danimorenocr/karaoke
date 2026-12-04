# Servicio de descargas (Railway + R2)

Reemplaza al agente local para las canciones que YouTube no deja incrustar.

```
Backend --POST /jobs, GET /jobs/:id--> este servicio (yt-dlp + ffmpeg) --sube--> R2 (se borra a los 7 dias)
TV      --GET /v/<id>.mp4--> 302 a una URL firmada de R2 --> el video se reproduce directo desde R2
```

## 1. Cloudflare R2 (plan gratis de Workers; R2 tiene capa gratuita)

1. R2 -> crear el bucket `karaoke-videos` (si ya existe, usarlo).
2. R2 -> **Manage API Tokens** -> Create: permiso **Object Read & Write**, limitado a ese bucket. Copiar *Access Key ID* y *Secret Access Key* (se muestran una sola vez) y el *Account ID*.
3. Opcional (respaldo del borrado): en el bucket, regla de ciclo de vida con prefijo `videos/`, borrar tras 7 dias.

## 2. Railway

1. En el proyecto: **New -> GitHub Repo** -> este repo.
2. Settings -> **Root Directory** = `downloader` (Railway detecta el `Dockerfile`).
3. Variables: las de `.env.example`.
4. Settings -> Networking -> **Generate Domain**. Healthcheck path (opcional): `/health`.
5. Opcional: Watch Paths = `downloader/**`.

En el servicio del **backend** agregar:

```
DOWNLOADER_URL=https://<dominio-del-downloader>.up.railway.app
DOWNLOADER_KEY=<la misma API_KEY>
```

## 3. Probar

```bash
curl https://<dominio>/health
curl -XPOST https://<dominio>/jobs -H "Authorization: Bearer $API_KEY" -H "content-type: application/json" -d '{"videoId":"dQw4w9WgXcQ"}'
curl https://<dominio>/jobs/dQw4w9WgXcQ -H "Authorization: Bearer $API_KEY"     # repetir hasta "ready"
curl -L -r 0-99 -o /dev/null -w "%{http_code}\n" https://<dominio>/v/dQw4w9WgXcQ.mp4   # 206
```

## Si YouTube bloquea la descarga

Las IP de datacenter a veces reciben "Sign in to confirm you're not a bot". Variables opcionales:
`YT_COOKIES_B64` (un cookies.txt formato Netscape de una cuenta secundaria, en base64) o `YTDLP_PROXY` (`http://usuario:clave@host:puerto`, proxy residencial).
