-- CreateEnum
CREATE TYPE "ParticipantRole" AS ENUM ('owner', 'guest');

-- CreateTable
CREATE TABLE "rooms" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMPTZ(6),
    "runtime" JSONB NOT NULL DEFAULT '{}',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "usage_enabled" BOOLEAN NOT NULL DEFAULT true,
    "usage_sharing_started_at" TIMESTAMPTZ(6),
    "usage_sharing_until" TIMESTAMPTZ(6),
    "usage_sharing_pid" UUID,

    CONSTRAINT "rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invites" (
    "token_hash" TEXT NOT NULL,
    "room_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "invites_pkey" PRIMARY KEY ("token_hash")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(6),

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "participations" (
    "id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "role" "ParticipantRole" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "removed_at" TIMESTAMPTZ(6),
    "socket_id" TEXT,
    "connected_until" TIMESTAMPTZ(6),
    "mic" BOOLEAN NOT NULL DEFAULT false,
    "speaking" BOOLEAN NOT NULL DEFAULT false,
    "usage_counted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "participations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "participant_id" UUID NOT NULL,
    "client_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_limits" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rate_limits_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "socket_io_attachments" (
    "id" BIGSERIAL NOT NULL,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "payload" BYTEA,

    CONSTRAINT "socket_io_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usage_daily" (
    "day" DATE NOT NULL,
    "rooms_created" BIGINT NOT NULL DEFAULT 0,
    "rooms_closed" BIGINT NOT NULL DEFAULT 0,
    "closed_room_duration_ms" BIGINT NOT NULL DEFAULT 0,
    "participants_joined" BIGINT NOT NULL DEFAULT 0,
    "peak_room_participants" INTEGER NOT NULL DEFAULT 0,
    "messages_sent" BIGINT NOT NULL DEFAULT 0,
    "screen_share_ms" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "usage_daily_pkey" PRIMARY KEY ("day")
);

-- CreateIndex
CREATE INDEX "invites_room" ON "invites"("room_id");

-- CreateIndex
CREATE UNIQUE INDEX "participations_token_hash_key" ON "participations"("token_hash");

-- CreateIndex
CREATE INDEX "participations_room" ON "participations"("room_id");

-- CreateIndex
CREATE INDEX "participations_socket" ON "participations"("socket_id");

-- CreateIndex
CREATE INDEX "messages_room_time" ON "messages"("room_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "messages_participant_id_client_id_key" ON "messages"("participant_id", "client_id");

-- CreateIndex
CREATE INDEX "rate_limits_expiry" ON "rate_limits"("expires_at");

-- CreateIndex
CREATE INDEX "socket_io_attachments_time" ON "socket_io_attachments"("created_at");

-- AddForeignKey
ALTER TABLE "invites" ADD CONSTRAINT "invites_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "participations" ADD CONSTRAINT "participations_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "participations" ADD CONSTRAINT "participations_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "participations"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- PostgreSQL-specific analytics functions, triggers and read-only report view.
ALTER TABLE usage_daily ADD CONSTRAINT usage_daily_rooms_created_nonnegative CHECK (rooms_created >= 0);
ALTER TABLE usage_daily ADD CONSTRAINT usage_daily_rooms_closed_nonnegative CHECK (rooms_closed >= 0);
ALTER TABLE usage_daily ADD CONSTRAINT usage_daily_closed_room_duration_ms_nonnegative CHECK (closed_room_duration_ms >= 0);
ALTER TABLE usage_daily ADD CONSTRAINT usage_daily_participants_joined_nonnegative CHECK (participants_joined >= 0);
ALTER TABLE usage_daily ADD CONSTRAINT usage_daily_peak_room_participants_nonnegative CHECK (peak_room_participants >= 0);
ALTER TABLE usage_daily ADD CONSTRAINT usage_daily_messages_sent_nonnegative CHECK (messages_sent >= 0);
ALTER TABLE usage_daily ADD CONSTRAINT usage_daily_screen_share_ms_nonnegative CHECK (screen_share_ms >= 0);

CREATE FUNCTION usage_add_sharing(started timestamptz, ended timestamptz)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF started IS NULL OR ended IS NULL OR ended<=started THEN RETURN; END IF;
 INSERT INTO usage_daily(day,screen_share_ms)
 SELECT bucket::date,
  floor(extract(epoch FROM (
   least(ended,(bucket+interval '1 day') AT TIME ZONE 'UTC')-
   greatest(started,bucket AT TIME ZONE 'UTC')
  ))*1000)::bigint
 FROM generate_series(
  date_trunc('day',started AT TIME ZONE 'UTC'),
  date_trunc('day',(ended-interval '1 microsecond') AT TIME ZONE 'UTC'),
  interval '1 day'
 ) AS bucket
 ON CONFLICT(day) DO UPDATE SET screen_share_ms=usage_daily.screen_share_ms+EXCLUDED.screen_share_ms;
END;
$$;

CREATE FUNCTION usage_set_sharing(target_room uuid, participant uuid, active boolean)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE r rooms%ROWTYPE; stamp timestamptz:=clock_timestamp();
BEGIN
 SELECT * INTO r FROM rooms WHERE id=target_room FOR UPDATE;
 IF NOT FOUND OR NOT r.usage_enabled THEN RETURN; END IF;
 IF active THEN
  IF (r.runtime->>'presenterId') IS DISTINCT FROM participant::text OR
   NOT EXISTS(SELECT 1 FROM participations WHERE id=participant AND room_id=target_room
    AND removed_at IS NULL AND socket_id IS NOT NULL AND connected_until>stamp AND expires_at>stamp)
   THEN RETURN; END IF;
 ELSIF r.usage_sharing_pid IS DISTINCT FROM participant THEN RETURN;
 END IF;
 IF r.usage_sharing_started_at IS NOT NULL AND
  (NOT active OR r.usage_sharing_pid IS DISTINCT FROM participant OR r.usage_sharing_until<=stamp) THEN
  PERFORM usage_add_sharing(r.usage_sharing_started_at,least(stamp,r.usage_sharing_until));
  r.usage_sharing_started_at:=NULL;
 END IF;
 UPDATE rooms SET
  usage_sharing_started_at=CASE WHEN active THEN coalesce(r.usage_sharing_started_at,stamp) END,
  usage_sharing_until=CASE WHEN active THEN stamp+interval '45 seconds' END,
  usage_sharing_pid=CASE WHEN active THEN participant END
 WHERE id=target_room;
END;
$$;

CREATE FUNCTION usage_room_created() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.usage_enabled THEN
  INSERT INTO usage_daily(day,rooms_created) VALUES((NEW.created_at AT TIME ZONE 'UTC')::date,1)
  ON CONFLICT(day) DO UPDATE SET rooms_created=usage_daily.rooms_created+1;
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER usage_room_created AFTER INSERT ON rooms FOR EACH ROW EXECUTE FUNCTION usage_room_created();

CREATE FUNCTION usage_presenter_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.usage_enabled AND OLD.usage_sharing_started_at IS NOT NULL AND
  (NOT NEW.usage_enabled OR (NEW.runtime->>'presenterId') IS DISTINCT FROM OLD.usage_sharing_pid::text) THEN
  PERFORM usage_add_sharing(OLD.usage_sharing_started_at,least(clock_timestamp(),OLD.usage_sharing_until));
  NEW.usage_sharing_started_at:=NULL;NEW.usage_sharing_until:=NULL;NEW.usage_sharing_pid:=NULL;
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER usage_presenter_changed BEFORE UPDATE ON rooms FOR EACH ROW EXECUTE FUNCTION usage_presenter_changed();

CREATE FUNCTION usage_room_closed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ended timestamptz; owner_expiry timestamptz;
BEGIN
 IF NOT OLD.usage_enabled THEN RETURN OLD; END IF;
 SELECT max(expires_at) INTO owner_expiry FROM participations WHERE room_id=OLD.id AND role='owner' AND removed_at IS NULL;
 ended:=greatest(OLD.created_at,least(clock_timestamp(),OLD.created_at+interval '24 hours',coalesce(owner_expiry,clock_timestamp())));
 PERFORM usage_add_sharing(OLD.usage_sharing_started_at,least(ended,OLD.usage_sharing_until));
 INSERT INTO usage_daily(day,rooms_closed,closed_room_duration_ms)
 VALUES((ended AT TIME ZONE 'UTC')::date,1,floor(extract(epoch FROM ended-OLD.created_at)*1000)::bigint)
 ON CONFLICT(day) DO UPDATE SET rooms_closed=usage_daily.rooms_closed+1,
  closed_room_duration_ms=usage_daily.closed_room_duration_ms+EXCLUDED.closed_room_duration_ms;
 RETURN OLD;
END;
$$;
CREATE TRIGGER usage_room_closed BEFORE DELETE ON rooms FOR EACH ROW EXECUTE FUNCTION usage_room_closed();

CREATE FUNCTION usage_message_sent() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM rooms WHERE id=NEW.room_id AND usage_enabled) THEN
  INSERT INTO usage_daily(day,messages_sent) VALUES((NEW.created_at AT TIME ZONE 'UTC')::date,1)
  ON CONFLICT(day) DO UPDATE SET messages_sent=usage_daily.messages_sent+1;
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER usage_message_sent AFTER INSERT ON messages FOR EACH ROW EXECUTE FUNCTION usage_message_sent();

CREATE VIEW usage_daily_report AS
 SELECT day,rooms_created,rooms_closed,participants_joined,peak_room_participants,messages_sent,
  round(closed_room_duration_ms/1000.0,3) AS total_room_duration_seconds,
  round(closed_room_duration_ms/1000.0/nullif(rooms_closed,0),3) AS average_room_duration_seconds,
  round(screen_share_ms/1000.0,3) AS screen_share_seconds
 FROM usage_daily;
