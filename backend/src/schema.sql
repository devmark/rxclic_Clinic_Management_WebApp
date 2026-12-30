CREATE TABLE IF NOT EXISTS clinics(
 id serial PRIMARY KEY, email text UNIQUE NOT NULL, secret text NOT NULL,
 slug text UNIQUE, profile jsonb NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS patients(
 clinic int REFERENCES clinics, code text NOT NULL, name text NOT NULL, email text, secret text,
 PRIMARY KEY(clinic,code), UNIQUE(clinic,email)
);
CREATE TABLE IF NOT EXISTS sessions(
 token text PRIMARY KEY, clinic int REFERENCES clinics NOT NULL, patient text,
 expires timestamptz DEFAULT now()+interval '8 hours',
 FOREIGN KEY(clinic,patient) REFERENCES patients
);
CREATE TABLE IF NOT EXISTS entries(
 id serial PRIMARY KEY, clinic int REFERENCES clinics NOT NULL,
 patient text, kind text NOT NULL, body jsonb NOT NULL,
 created timestamptz DEFAULT now(), FOREIGN KEY(clinic,patient) REFERENCES patients
);
CREATE INDEX IF NOT EXISTS entries_scope ON entries(clinic,patient,kind);

CREATE UNIQUE INDEX IF NOT EXISTS doctor_slot ON entries(clinic,(coalesce(body->>'doctor','0')),(body->>'slot'))
 WHERE kind='appointment' AND body->>'status'='Approved';
DROP INDEX IF EXISTS approved_slot;
CREATE TABLE IF NOT EXISTS doctors(id serial primary key,clinic int references clinics,name text not null,specialty text,bio text,available boolean);
CREATE TABLE IF NOT EXISTS tickets(id serial primary key,clinic int references clinics,patient text,category text,description text,status text default 'Open',reply text default '',created timestamptz default now(), foreign key(clinic,patient) references patients);

CREATE TABLE IF NOT EXISTS admin_activity(
 id serial primary key, clinic integer references clinics, actor text, action text, target text, created timestamptz default now()
);
