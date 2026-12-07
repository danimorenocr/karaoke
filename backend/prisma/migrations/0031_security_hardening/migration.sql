-- Seguridad: version de sesion en el JWT (recuperar la contrasena cierra las sesiones abiertas)
ALTER TABLE "User" ADD COLUMN     "tokenVersion" INTEGER NOT NULL DEFAULT 0;

-- Seguridad: mesa desde la que se voto (tope de votos por mesa y actuacion)
ALTER TABLE "SongVote" ADD COLUMN     "tableId" TEXT;

CREATE INDEX "SongVote_requestId_tableId_idx" ON "SongVote"("requestId", "tableId");
