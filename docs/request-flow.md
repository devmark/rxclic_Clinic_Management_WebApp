# rxclic | From a click to PostgreSQL and back

[Download the illustrated Word guide](rxclic-workflow-illustrated.docx) · [Architecture](../ARCHITECTURE.md)

## 1. Sign in and fetch the dashboard

```mermaid
sequenceDiagram
    actor User
    participant View as frontend/views.js
    participant App as frontend/app.js
    participant API as backend/src/server.js
    participant DB as PostgreSQL via pg
    Note over App: frontend/index.html loads app.js and runs start()
    opt Patient URL
        App->>API: GET /api/clinic/:slug
        API-->>App: Public clinic profile
    end
    App->>API: GET /api/home
    alt No valid session
        API-->>App: 401
        App->>View: render() calls welcome()
        User->>App: Submit form #auth
        App->>API: POST /api/auth
        API->>DB: SELECT clinic owner or patient
        DB-->>API: Account and salted password hash
        Note over API: Verify password with scrypt
        alt Valid credentials
            API->>DB: INSERT session token digest and account scope
            API-->>App: Set HttpOnly session cookie
            App->>API: refresh() requests GET /api/home
        else Invalid credentials
            API-->>App: 401, show error and stay on sign-in
        end
    end
    opt Valid session on initial load or after login
        API->>DB: SELECT session JOIN clinics, check expiry
        Note over API: Check X-Workspace and set req.user
        API->>DB: Read patients, entries, doctors and tickets
        DB-->>API: Rows visible to this account
        API-->>App: JSON stored in memory as d
        App->>View: render() calls dashboard() or settings()
        View-->>User: Updated screen
    end
```

The clinic owner signs in at the root with email and password. Patients add their clinic URL and registration number. The support desk at `/?support` uses a separate `POST /api/support` flow. A successful sign-in writes a session, not a new patient record.

## 2. Save and retrieve an appointment

```mermaid
flowchart TD
    A["frontend/views.js · editor() builds the appointment form"] --> B["frontend/app.js · submit reads FormData"]
    B -->|POST /api/appointment| C["backend/src/server.js · session middleware"]
    C --> D{"Patient, doctor and slot valid?"}
    D -->|No| E["Return an error without creating the booking"]
    D -->|Yes| F["add() calls one() and query()"]
    F --> G[("PostgreSQL · INSERT entries with Pending status")]
    G --> H["Create clinic notice and return appointment ID"]
    H --> I["Patient browser · refresh()"]
    I --> J["GET /api/home · SELECT scoped rows"]
    J --> K["frontend/views.js · dashboard() shows appointment"]
    L["Clinic opens Appointments and fetches its list"] --> M["POST /api/status · approve or reject"]
    M --> N[("UPDATE entries.body.status and insert patient notice")]
    N --> O["Patient opens the tab or reloads"]
    O --> J
```

The clinic and patient use separate browser sessions. The submitter refreshes after a successful save. Other browsers see changes on their next fetch, not through a live push.

## 3. Where to look in the code

| Start here | What it does |
|---|---|
| [index.html](../frontend/index.html) | Loads the browser module and provides the app container. |
| [app.js](../frontend/app.js) | Handles submit, fetch, session errors, refresh and rendering. |
| [views.js](../frontend/views.js) | Builds login, forms and dashboard HTML. |
| [server.js](../backend/src/server.js) | Defines endpoints, checks permissions, executes parameterized SQL and returns JSON. |
| [db.js](../backend/src/db.js) | Creates the PostgreSQL connection pool at startup and applies the schema. |
| [schema.sql](../backend/src/schema.sql) | Defines tables and the unique index for approved doctor slots. |
| [Compose](../docker-compose.yaml) | Stores PostgreSQL files in the clinic_data volume across container restarts. |

For example, an appointment row has a clinic ID, patient code, kind, timestamp and JSON body. The body holds the doctor, time, reason and status. Approving updates the same row. Records and invoices also use entries, distinguished by kind. Doctor profiles and support requests use doctors and tickets respectively.

**Trace it locally.** Open browser developer tools, choose Network and filter by Fetch/XHR. With fictional test data, sign in and look for auth followed by home. Book a visit and look for appointment followed by home. Inspect the items array for the same appointment ID. Avoid sharing request payloads, cookies or patient details.
