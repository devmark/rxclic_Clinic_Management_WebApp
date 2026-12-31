# rxclic | How a clinic works

Each clinic gets a private workspace, its own patient web address and a branded set of documents. A clinic administrator manages one practice. Patients enter through the link that practice gives them.

## Client overview

```mermaid
flowchart TB
  Admin["Clinic owner · /"] --> Setup["Create account and set up clinic"]
  Setup --> Brand["Name, logo, address and provider"]
  Setup --> Invite["Generate a patient number"]
  Invite -->|Share privately| Portal["Patient portal · /oak-clinic"]
  Portal --> Patient["Patient registers and signs in"]
  Patient --> Request["Request appointment"]
  Request --> Desk["Clinic reviews the request in its calendar"]
  Desk --> Visit["Record visit and write prescription"]
  Visit --> Bill["Issue an itemized bill and record payment"]
  Brand --> Docs["Branded PDF documents"]
  Visit --> Docs
  Bill --> Docs
  Docs --> Download["Both parties can download or print"]
```

Registration numbers identify individual patients within a clinic. Invite a patient once, then keep adding visits and bills to that patient. The number is required again when signing in. The patient uses their own email and password.

## Stage 1 deployment

```mermaid
flowchart LR
  A["Admin browser · /"] --> Web
  P["Patient browser · /clinic-name"] --> Web
  subgraph Docker Compose
    Web["rxclic · Node.js and Express · 5000"]
    Web --> Access["Session and permissions"]
    Access --> Services["Scheduling, care, articles and billing"]
    Services --> PDF["PDFKit · bills and prescriptions"]
    Services --> DB[("PostgreSQL 16")]
    DB --> Volume[("clinic_data volume")]
  end
  PDF --> Web
```

The app serves both the browser interface and API. The host publishes only the web port. Local development binds to 127.0.0.1:8080 and the EC2 HTTP test configuration binds to 0.0.0.0:80. PostgreSQL is reachable on the private Compose network. Node keeps no clinic files on disk. Logos and attachments are stored in the database.

## How separation works

- Public clinic lookup returns branding and contact information for the clinic slug. A slug alone grants no access to patient data.
- Passwords use scrypt with random salts. An opaque cookie identifies an eight-hour server session. PostgreSQL holds a digest of the token.
- Each session identifies a clinic and optionally a patient. Admin routes reject patient sessions. Patient registration claims an unused number in a single conditional update.
- The server scopes reads and writes by the session clinic. Patients see their own data and clinic articles. PDF downloads repeat the ownership check. Visibility is enforced by application queries, with shared tables across clinics.
- Approvals use a unique database index for one approved appointment per doctor per clinic per exact slot. Pending requests may overlap. Times represent the clinic's local wall clock.

## Data model

```mermaid
erDiagram
  CLINICS ||--o{ DOCTORS : manages
  CLINICS ||--o{ TICKETS : scopes
  CLINICS ||--o{ PATIENTS : registers
  CLINICS ||--o{ SESSIONS : scopes
  CLINICS ||--o{ ENTRIES : owns
  PATIENTS o|--o{ SESSIONS : uses
  PATIENTS o|--o{ ENTRIES : receives
  CLINICS {
    int id PK
    text email UK
    text slug UK
    jsonb profile
  }
  PATIENTS {
    int clinic PK
    text code PK
    text name
    text email
  }
  SESSIONS {
    text token PK
    int clinic FK
    text patient
    timestamp expires
  }
  ENTRIES {
    int id PK
    int clinic FK
    text patient
    text kind
    jsonb body
    timestamp created
  }
```

Entries contain appointments, clinical records, invoices, articles and notifications. A record supplies the prescription. An invoice stores line prices, discount, calculated tax, currency and payment status. Monetary amounts use integer hundredths. PDFs are generated on demand with current clinic branding.

## Future EKS deployment

Keep the application container, place it behind a TLS ingress and point the PostgreSQL client at a managed database. Move secrets into managed storage, configure trusted proxy behavior, use a shared rate limiter, add versioned migrations, backups and restore tests, and validate access controls across replicas. These are future tasks. Stage 1 creates no cloud resources.

[Login and database flow diagrams](docs/request-flow.md) · [Illustrated Word guide](docs/rxclic-workflow-illustrated.docx)

## Revenue and administration

frontend/finance.js groups scoped invoice data by payment month and currency. The server records paidAt on payment. The platform session uses a separate desk cookie. The directory and selected clinic requests require platform authorization. The backend checks the selected clinic before dispatching to permitted routes. admin_activity stores request metadata.
