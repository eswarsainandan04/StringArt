```mermaid
flowchart TD
    subgraph LoginPhase["1. Login & Dual Token Issuance"]
        A["User enters credentials (Email + Password)"] --> B["FastAPI /login Endpoint"]
        B --> C{"Check DB & Verify bcrypt password"}
        C -- "Invalid Password" --> D["Return 401 Unauthorized"]
        C -- "Valid Password" --> E["Generate TWO Signed Tokens:<br/>• Access Token (Short: 30 mins)<br/>• Refresh Token (Long: 30 days)"]
        E --> F["Return both tokens to Client"]
        F --> G["Client stores both tokens in Secure Storage"]
    end

    subgraph ProtectedPhase["2. Calling Protected APIs"]
        G --> H["Client sends request (e.g., /string-art/generate)"]
        H --> I["Headers: Authorization: Bearer Access_Token"]
        I --> J["FastAPI Auth Dependency (get_current_user)"]
        J --> K{"Verify Signature & Expiration"}
        K -- "Valid & Active" --> L["Extract user_id & Execute Endpoint"]
        L --> M["Return 200 OK with Data"]
        K -- "Tampered / Invalid" --> N["Return 401: Invalid Token"]
        K -- "Access Token Expired" --> O["Return 401: Token Expired"]
    end

    subgraph RefreshPhase["3. Silent Auto-Refresh (No User Disruption)"]
        O --> P["Client Interceptor catches 401 Expired"]
        P --> Q["Client calls POST /api/auth/refresh with Refresh_Token"]
        Q --> R["FastAPI /refresh Endpoint"]
        R --> S{"Verify Refresh Token"}
        S -- "Refresh Token Valid" --> T["Generate BRAND NEW Access Token"]
        T --> U["Return New Access Token to Client"]
        U --> V["Client saves New Access Token"]
        V -->|Auto-retry original request| H
        S -- "Refresh Token ALSO Expired (e.g. 30 days passed)" --> W["Return 401: Session Ended"]
        W --> X["Log user out & Show Login Screen"]
    end

    style LoginPhase fill:#1e1e2f,stroke:#7c6df0,stroke-width:2px,color:#fff
    style ProtectedPhase fill:#141f2e,stroke:#38bdf8,stroke-width:2px,color:#fff
    style RefreshPhase fill:#201e14,stroke:#eab308,stroke-width:2px,color:#fff
    style D fill:#4a1515,stroke:#ef4444,color:#fff
    style N fill:#4a1515,stroke:#ef4444,color:#fff
    style O fill:#664d03,stroke:#eab308,color:#fff
    style M fill:#133e28,stroke:#22c55e,color:#fff
    style X fill:#4a1515,stroke:#ef4444,color:#fff
