CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE TYPE "public"."conversation_mode" AS ENUM('bot', 'human');--> statement-breakpoint
CREATE TYPE "public"."copy_condition" AS ENUM('good', 'fair', 'damaged');--> statement-breakpoint
CREATE TYPE "public"."copy_status" AS ENUM('available', 'on_loan', 'on_hold', 'maintenance', 'lost', 'withdrawn');--> statement-breakpoint
CREATE TYPE "public"."fine_reason" AS ENUM('late', 'damaged', 'lost');--> statement-breakpoint
CREATE TYPE "public"."fine_status" AS ENUM('unpaid', 'paid', 'waived');--> statement-breakpoint
CREATE TYPE "public"."loan_status" AS ENUM('active', 'returned', 'lost');--> statement-breakpoint
CREATE TYPE "public"."member_status" AS ENUM('active', 'suspended', 'inactive');--> statement-breakpoint
CREATE TYPE "public"."message_direction" AS ENUM('in', 'out');--> statement-breakpoint
CREATE TYPE "public"."message_source" AS ENUM('member', 'staff', 'bot', 'system');--> statement-breakpoint
CREATE TYPE "public"."message_status" AS ENUM('received', 'queued', 'sending', 'sent', 'delivered', 'read', 'failed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."opname_status" AS ENUM('open', 'closed');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('cash', 'transfer', 'qris');--> statement-breakpoint
CREATE TYPE "public"."reservation_status" AS ENUM('waiting', 'ready', 'fulfilled', 'expired', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('admin', 'librarian', 'viewer');--> statement-breakpoint
CREATE TYPE "public"."wa_state" AS ENUM('disconnected', 'pairing', 'connected', 'logged_out');--> statement-breakpoint
CREATE SEQUENCE "public"."copy_barcode_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."member_code_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "account_provider_id_account_id_key" UNIQUE("provider_id","account_id")
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"user_id" text,
	"action" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text NOT NULL,
	"data" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "author" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "author_name_key" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "book" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"isbn13" text,
	"title" text NOT NULL,
	"subtitle" text,
	"category_id" uuid,
	"publisher_id" uuid,
	"publish_year" smallint,
	"edition" text,
	"language" text DEFAULT 'id' NOT NULL,
	"page_count" integer,
	"call_number" text,
	"synopsis" text,
	"cover_path" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "book_isbn13_key" UNIQUE("isbn13"),
	CONSTRAINT "book_isbn13_check" CHECK (isbn13 ~ '^97[89][0-9]{10}$'::text),
	CONSTRAINT "book_publish_year_check" CHECK ((publish_year >= 1000) AND (publish_year <= 2100)),
	CONSTRAINT "book_page_count_check" CHECK (page_count > 0)
);
--> statement-breakpoint
CREATE TABLE "book_author" (
	"book_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"position" smallint DEFAULT 1 NOT NULL,
	CONSTRAINT "book_author_pkey" PRIMARY KEY("book_id","author_id")
);
--> statement-breakpoint
CREATE TABLE "book_copy" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"book_id" uuid NOT NULL,
	"barcode" text DEFAULT ('BK'::text || lpad((nextval('copy_barcode_seq'::regclass))::text, 6, '0'::text)) NOT NULL,
	"shelf_id" uuid,
	"status" "copy_status" DEFAULT 'available' NOT NULL,
	"condition" "copy_condition" DEFAULT 'good' NOT NULL,
	"price" integer,
	"acquired_on" date,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "book_copy_id_book_id_key" UNIQUE("id","book_id"),
	CONSTRAINT "book_copy_barcode_key" UNIQUE("barcode"),
	CONSTRAINT "book_copy_price_check" CHECK (price >= 0)
);
--> statement-breakpoint
CREATE TABLE "category" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"ddc_code" text,
	CONSTRAINT "category_name_key" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "conversation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"jid" text NOT NULL,
	"phone" text,
	"member_id" uuid,
	"display_name" text,
	"mode" "conversation_mode" DEFAULT 'bot' NOT NULL,
	"assigned_to" text,
	"unread_count" integer DEFAULT 0 NOT NULL,
	"last_message_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conversation_jid_key" UNIQUE("jid"),
	CONSTRAINT "conversation_unread_count_check" CHECK (unread_count >= 0)
);
--> statement-breakpoint
CREATE TABLE "fine" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loan_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"reason" "fine_reason" NOT NULL,
	"amount" integer NOT NULL,
	"late_days" smallint,
	"status" "fine_status" DEFAULT 'unpaid' NOT NULL,
	"waived_by" text,
	"waived_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fine_loan_id_reason_key" UNIQUE("loan_id","reason"),
	CONSTRAINT "fine_amount_check" CHECK (amount > 0),
	CONSTRAINT "fine_late_days_check" CHECK (late_days > 0),
	CONSTRAINT "fine_check" CHECK ((status <> 'waived'::fine_status) OR ((waived_by IS NOT NULL) AND (waived_reason IS NOT NULL)))
);
--> statement-breakpoint
CREATE TABLE "fine_payment" (
	"id" uuid PRIMARY KEY NOT NULL,
	"fine_id" uuid NOT NULL,
	"amount" integer NOT NULL,
	"method" "payment_method" NOT NULL,
	"note" text,
	"received_by" text NOT NULL,
	"paid_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fine_payment_amount_check" CHECK (amount <> 0),
	CONSTRAINT "fine_payment_check" CHECK ((amount > 0) OR (note IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "holiday" (
	"date" date PRIMARY KEY NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "library_settings" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"name" text NOT NULL,
	"address" text,
	"phone" text,
	"closed_weekdays" smallint[] DEFAULT '{0}' NOT NULL,
	"max_unpaid_fine" integer DEFAULT 20000 NOT NULL,
	"hold_days" smallint DEFAULT 2 NOT NULL,
	"reminder_days_before" smallint DEFAULT 1 NOT NULL,
	"wa_send_start" time DEFAULT '08:00:00' NOT NULL,
	"wa_send_end" time DEFAULT '17:00:00' NOT NULL,
	"wa_daily_limit" smallint DEFAULT 100 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "library_settings_id_check" CHECK (id = 1),
	CONSTRAINT "library_settings_max_unpaid_fine_check" CHECK (max_unpaid_fine >= 0),
	CONSTRAINT "library_settings_hold_days_check" CHECK (hold_days > 0),
	CONSTRAINT "library_settings_reminder_days_before_check" CHECK (reminder_days_before >= 0),
	CONSTRAINT "library_settings_wa_daily_limit_check" CHECK (wa_daily_limit >= 0),
	CONSTRAINT "library_settings_check" CHECK (wa_send_start < wa_send_end)
);
--> statement-breakpoint
CREATE TABLE "loan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"checkout_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"copy_id" uuid NOT NULL,
	"status" "loan_status" DEFAULT 'active' NOT NULL,
	"loaned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"due_on" date NOT NULL,
	"returned_at" timestamp with time zone,
	"renewal_count" smallint DEFAULT 0 NOT NULL,
	"daily_fine" integer NOT NULL,
	"max_fine" integer,
	"loaned_by" text NOT NULL,
	"returned_by" text,
	CONSTRAINT "loan_checkout_id_copy_id_key" UNIQUE("checkout_id","copy_id"),
	CONSTRAINT "loan_renewal_count_check" CHECK (renewal_count >= 0),
	CONSTRAINT "loan_daily_fine_check" CHECK (daily_fine >= 0),
	CONSTRAINT "loan_max_fine_check" CHECK (max_fine >= 0),
	CONSTRAINT "loan_check" CHECK ((status = 'returned'::loan_status) = (returned_at IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "member" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text DEFAULT ('AG'::text || lpad((nextval('member_code_seq'::regclass))::text, 6, '0'::text)) NOT NULL,
	"member_type_id" uuid NOT NULL,
	"name" text NOT NULL,
	"identity_number" text,
	"class_or_unit" text,
	"email" text,
	"phone" text,
	"address" text,
	"photo_path" text,
	"status" "member_status" DEFAULT 'active' NOT NULL,
	"expires_on" date,
	"wa_opt_in_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_code_key" UNIQUE("code"),
	CONSTRAINT "member_identity_number_key" UNIQUE("identity_number"),
	CONSTRAINT "member_phone_key" UNIQUE("phone"),
	CONSTRAINT "member_phone_check" CHECK (phone ~ '^62[0-9]{8,13}$'::text)
);
--> statement-breakpoint
CREATE TABLE "member_type" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"loan_limit" smallint NOT NULL,
	"loan_days" smallint NOT NULL,
	"max_renewals" smallint DEFAULT 1 NOT NULL,
	"daily_fine" integer DEFAULT 0 NOT NULL,
	"max_fine" integer,
	CONSTRAINT "member_type_name_key" UNIQUE("name"),
	CONSTRAINT "member_type_loan_limit_check" CHECK (loan_limit > 0),
	CONSTRAINT "member_type_loan_days_check" CHECK (loan_days > 0),
	CONSTRAINT "member_type_max_renewals_check" CHECK (max_renewals >= 0),
	CONSTRAINT "member_type_daily_fine_check" CHECK (daily_fine >= 0),
	CONSTRAINT "member_type_max_fine_check" CHECK (max_fine >= 0)
);
--> statement-breakpoint
CREATE TABLE "message" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"direction" "message_direction" NOT NULL,
	"source" "message_source" NOT NULL,
	"sent_by" text,
	"body" text NOT NULL,
	"status" "message_status" NOT NULL,
	"wa_message_id" text,
	"dedupe_key" text,
	"send_after" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	"attempts" smallint DEFAULT 0 NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	CONSTRAINT "message_conversation_id_wa_message_id_key" UNIQUE("conversation_id","wa_message_id"),
	CONSTRAINT "message_dedupe_key_key" UNIQUE("dedupe_key"),
	CONSTRAINT "message_check" CHECK ((direction = 'in'::message_direction) = (source = 'member'::message_source)),
	CONSTRAINT "message_check1" CHECK ((direction = 'in'::message_direction) = (status = 'received'::message_status))
);
--> statement-breakpoint
CREATE TABLE "message_template" (
	"key" text PRIMARY KEY NOT NULL,
	"body" text NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"body" text,
	"href" text,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "publisher" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "publisher_name_key" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "reservation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"book_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"copy_id" uuid,
	"status" "reservation_status" DEFAULT 'waiting' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_on" date,
	"closed_at" timestamp with time zone,
	CONSTRAINT "reservation_check" CHECK ((status <> 'ready'::reservation_status) OR ((copy_id IS NOT NULL) AND (expires_on IS NOT NULL)))
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_token_key" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "shelf" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"location" text,
	CONSTRAINT "shelf_code_key" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "stock_opname" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"shelf_id" uuid,
	"status" "opname_status" DEFAULT 'open' NOT NULL,
	"started_by" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "stock_opname_scan" (
	"opname_id" uuid NOT NULL,
	"copy_id" uuid NOT NULL,
	"scanned_by" text NOT NULL,
	"scanned_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_opname_scan_pkey" PRIMARY KEY("opname_id","copy_id")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"role" "user_role" DEFAULT 'viewer' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_sign_in_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_key" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "visit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid,
	"guest_name" text,
	"purpose" text,
	"visited_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "visit_check" CHECK ((member_id IS NOT NULL) OR (guest_name IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "wa_status" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"state" "wa_state" DEFAULT 'disconnected' NOT NULL,
	"should_connect" boolean DEFAULT false NOT NULL,
	"sending_paused" boolean DEFAULT false NOT NULL,
	"phone" text,
	"qr" text,
	"qr_expires_at" timestamp with time zone,
	"heartbeat_at" timestamp with time zone,
	"last_error" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wa_status_id_check" CHECK (id = 1)
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "book" ADD CONSTRAINT "book_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."category"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "book" ADD CONSTRAINT "book_publisher_id_fkey" FOREIGN KEY ("publisher_id") REFERENCES "public"."publisher"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "book_author" ADD CONSTRAINT "book_author_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "public"."book"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "book_author" ADD CONSTRAINT "book_author_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "public"."author"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "book_copy" ADD CONSTRAINT "book_copy_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "public"."book"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "book_copy" ADD CONSTRAINT "book_copy_shelf_id_fkey" FOREIGN KEY ("shelf_id") REFERENCES "public"."shelf"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fine" ADD CONSTRAINT "fine_loan_id_fkey" FOREIGN KEY ("loan_id") REFERENCES "public"."loan"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fine" ADD CONSTRAINT "fine_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fine" ADD CONSTRAINT "fine_waived_by_fkey" FOREIGN KEY ("waived_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fine_payment" ADD CONSTRAINT "fine_payment_fine_id_fkey" FOREIGN KEY ("fine_id") REFERENCES "public"."fine"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fine_payment" ADD CONSTRAINT "fine_payment_received_by_fkey" FOREIGN KEY ("received_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan" ADD CONSTRAINT "loan_copy_id_fkey" FOREIGN KEY ("copy_id") REFERENCES "public"."book_copy"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan" ADD CONSTRAINT "loan_loaned_by_fkey" FOREIGN KEY ("loaned_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan" ADD CONSTRAINT "loan_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan" ADD CONSTRAINT "loan_returned_by_fkey" FOREIGN KEY ("returned_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_member_type_id_fkey" FOREIGN KEY ("member_type_id") REFERENCES "public"."member_type"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_sent_by_fkey" FOREIGN KEY ("sent_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "public"."book"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_copy_id_book_id_fkey" FOREIGN KEY ("copy_id","book_id") REFERENCES "public"."book_copy"("id","book_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_opname" ADD CONSTRAINT "stock_opname_shelf_id_fkey" FOREIGN KEY ("shelf_id") REFERENCES "public"."shelf"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_opname" ADD CONSTRAINT "stock_opname_started_by_fkey" FOREIGN KEY ("started_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_opname_scan" ADD CONSTRAINT "stock_opname_scan_scanned_by_fkey" FOREIGN KEY ("scanned_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_opname_scan" ADD CONSTRAINT "stock_opname_scan_opname_id_fkey" FOREIGN KEY ("opname_id") REFERENCES "public"."stock_opname"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_opname_scan" ADD CONSTRAINT "stock_opname_scan_copy_id_fkey" FOREIGN KEY ("copy_id") REFERENCES "public"."book_copy"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visit" ADD CONSTRAINT "visit_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_entity_idx" ON "audit_log" USING btree ("entity","entity_id");--> statement-breakpoint
CREATE INDEX "book_category_idx" ON "book" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "book_title_trgm" ON "book" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "book_author_author_idx" ON "book_author" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "book_copy_book_idx" ON "book_copy" USING btree ("book_id","status");--> statement-breakpoint
CREATE INDEX "conversation_member_idx" ON "conversation" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "conversation_recent_idx" ON "conversation" USING btree ("last_message_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "fine_unpaid_idx" ON "fine" USING btree ("member_id") WHERE (status = 'unpaid'::fine_status);--> statement-breakpoint
CREATE INDEX "fine_payment_fine_idx" ON "fine_payment" USING btree ("fine_id");--> statement-breakpoint
CREATE INDEX "loan_due_idx" ON "loan" USING btree ("due_on") WHERE (status = 'active'::loan_status);--> statement-breakpoint
CREATE INDEX "loan_member_idx" ON "loan" USING btree ("member_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "loan_one_active_per_copy" ON "loan" USING btree ("copy_id") WHERE (status = 'active'::loan_status);--> statement-breakpoint
CREATE INDEX "member_name_trgm" ON "member" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "message_outbox_idx" ON "message" USING btree ("send_after") WHERE (status = 'queued'::message_status);--> statement-breakpoint
CREATE INDEX "message_thread_idx" ON "message" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE INDEX "notification_user_idx" ON "notification" USING btree ("user_id","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE UNIQUE INDEX "reservation_one_hold" ON "reservation" USING btree ("copy_id") WHERE (status = 'ready'::reservation_status);--> statement-breakpoint
CREATE UNIQUE INDEX "reservation_one_open" ON "reservation" USING btree ("book_id","member_id") WHERE (status = ANY (ARRAY['waiting'::reservation_status, 'ready'::reservation_status]));--> statement-breakpoint
CREATE INDEX "reservation_queue_idx" ON "reservation" USING btree ("book_id","created_at") WHERE (status = 'waiting'::reservation_status);--> statement-breakpoint
CREATE INDEX "session_user_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "visit_time_idx" ON "visit" USING btree ("visited_at");