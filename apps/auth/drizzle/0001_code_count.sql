CREATE TABLE "code_count" (
	"day" text NOT NULL,
	"of" text NOT NULL,
	"count" integer NOT NULL,
	CONSTRAINT "code_count_day_of_pk" PRIMARY KEY("day","of")
);
