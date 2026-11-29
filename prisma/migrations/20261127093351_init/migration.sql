-- CreateTable
CREATE TABLE "items" (
    "id" SERIAL NOT NULL,
    "judul" TEXT NOT NULL,
    "kategori" TEXT NOT NULL,
    "deskripsi" TEXT NOT NULL,
    "tersedia" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "robots" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'IDLE',
    "battery" INTEGER NOT NULL DEFAULT 100,
    "zone" TEXT NOT NULL,
    "speed" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "lastPing" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "hmacKey" TEXT NOT NULL,
    "currentTask" TEXT NOT NULL DEFAULT 'Menunggu Penugasan',
    "payloadWeight" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "checkpointHead" TEXT,
    "totalLogsCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "robots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "black_box_logs" (
    "id" SERIAL NOT NULL,
    "robot_id" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "ts" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "prev_mac" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "mac" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "black_box_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incident_records" (
    "id" TEXT NOT NULL,
    "robot_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "anomalyType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "investigatorName" TEXT NOT NULL DEFAULT 'Sistem Otomatis',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "incident_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "user" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SUCCESS',
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "items_judul_key" ON "items"("judul");

-- CreateIndex
CREATE UNIQUE INDEX "robots_hmacKey_key" ON "robots"("hmacKey");

-- CreateIndex
CREATE UNIQUE INDEX "black_box_logs_mac_key" ON "black_box_logs"("mac");

-- CreateIndex
CREATE UNIQUE INDEX "black_box_logs_robot_id_seq_key" ON "black_box_logs"("robot_id", "seq");

-- AddForeignKey
ALTER TABLE "black_box_logs" ADD CONSTRAINT "black_box_logs_robot_id_fkey" FOREIGN KEY ("robot_id") REFERENCES "robots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
