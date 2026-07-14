# Process flow

How a content request moves through the bot, from intake to a published post.
(Fictional Northstar demo; team members below are placeholders.)

```mermaid
flowchart TD
    A([Requester needs a blog or social post]) --> B{How they start}
    B -->|slash command| C["/social"]
    B -->|mention the bot| C2["@socialbot: Start a request"]
    C --> D[Intake modal:<br/>Story · Audience · Type · Timeline · Files]
    C2 --> D

    D --> E{Content type?}
    E -->|Social| F1[Social engine:<br/>grounded, best-hook draft]
    E -->|Blog| F2[Brand-voice draft<br/>from style guide]
    E -->|Both| F3[Blog draft + social pick]

    F1 --> G[[Bot posts to team channel:<br/>ticket card + full brief + AI draft in thread]]
    F2 --> G
    F3 --> G
    G --> H[[Bot DMs requester:<br/>recorded + open-the-thread link]]

    H --> J[/Content team sees the mention/]:::human
    J --> K[Pick it up<br/>react on the thread]:::human
    K --> L[Optional: mirror to external log<br/>via webhook]
    L --> M[Decide channel · frequency · posting date]:::human
    M --> N[Send status update to requester<br/>via the update modal<br/>DM + thread reply]:::human

    N --> O{Post published?}
    O -->|Not yet| N
    O -->|Published| P[Add ✅ to the request thread<br/>+ link to the live post]:::human
    P --> Q([Done — record lives in the thread])

    classDef human fill:#ffe5cc,stroke:#e8870c,color:#663300;
```
