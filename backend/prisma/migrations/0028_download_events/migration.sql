-- Estadisticas del super admin: canciones bloqueadas y resultado de su descarga (nube o agente local)
ALTER TYPE "EventType" ADD VALUE IF NOT EXISTS 'SONG_BLOCKED';
ALTER TYPE "EventType" ADD VALUE IF NOT EXISTS 'DOWNLOAD_COMPLETED';
ALTER TYPE "EventType" ADD VALUE IF NOT EXISTS 'DOWNLOAD_FAILED';
