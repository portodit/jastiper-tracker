CREATE TABLE "jastipers" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"destination" text NOT NULL,
	"departure_date" date NOT NULL,
	"purchase_date" date,
	"shipping_date" date,
	"return_date" date,
	"tracking_number" text,
	"notes" text,
	"status" text DEFAULT 'deal' NOT NULL,
	"iphone_model" text,
	"iphone_quantity" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "jastiper_profiles" (
	"id" serial PRIMARY KEY NOT NULL,
	"jastiper_code" text NOT NULL,
	"name" text NOT NULL,
	"whatsapp" text,
	"instagram" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jastiper_profiles_jastiper_code_unique" UNIQUE("jastiper_code")
);
--> statement-breakpoint
CREATE TABLE "jastiper_batches" (
	"id" serial PRIMARY KEY NOT NULL,
	"profile_id" integer NOT NULL,
	"batch_name" text NOT NULL,
	"batch_order" integer DEFAULT 1 NOT NULL,
	"batch_code" text,
	"country" text,
	"city" text,
	"departure_date" date NOT NULL,
	"return_date" date NOT NULL,
	"total_days" integer,
	"total_unit" integer DEFAULT 0 NOT NULL,
	"procurement_method" text,
	"status" text DEFAULT 'deal' NOT NULL,
	"notes" text,
	"optional_events" jsonb,
	"close_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "units" (
	"id" serial PRIMARY KEY NOT NULL,
	"batch_id" integer NOT NULL,
	"model" text NOT NULL,
	"region" text,
	"imei" text,
	"color" text,
	"purchase_price" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "servis" (
	"id" serial PRIMARY KEY NOT NULL,
	"unit_id" integer NOT NULL,
	"type" text NOT NULL,
	"price" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cost_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"batch_id" integer NOT NULL,
	"unit_id" integer,
	"individu_id" integer,
	"category" text NOT NULL,
	"item_name" text NOT NULL,
	"amount" integer DEFAULT 0 NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"paid_amount" integer DEFAULT 0 NOT NULL,
	"is_paid" boolean DEFAULT false NOT NULL,
	"paid_date" date
);
--> statement-breakpoint
CREATE TABLE "sellers" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales" (
	"id" serial PRIMARY KEY NOT NULL,
	"unit_id" integer NOT NULL,
	"seller_id" integer NOT NULL,
	"selling_price" integer DEFAULT 0 NOT NULL,
	"paid_amount" integer DEFAULT 0 NOT NULL,
	"payment_status" text DEFAULT 'lunas' NOT NULL,
	"profit" integer,
	"sale_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "targets" (
	"id" serial PRIMARY KEY NOT NULL,
	"month" text NOT NULL,
	"monthly_target" integer DEFAULT 30 NOT NULL,
	"weekly_target" integer DEFAULT 8 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "targets_month_unique" UNIQUE("month")
);
--> statement-breakpoint
CREATE TABLE "iphone_models" (
	"id" serial PRIMARY KEY NOT NULL,
	"series" text NOT NULL,
	"variant" text NOT NULL,
	"storage" text NOT NULL,
	"colors" text[],
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "suppliers" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"location" text NOT NULL,
	"country" text NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "offline_stores" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"location" text NOT NULL,
	"country" text NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "service_master" (
	"id" serial PRIMARY KEY NOT NULL,
	"service_name" text NOT NULL,
	"series_group" text NOT NULL,
	"price" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "individues" (
	"id" serial PRIMARY KEY NOT NULL,
	"batch_id" integer NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
