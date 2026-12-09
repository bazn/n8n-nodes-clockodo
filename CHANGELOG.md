# Changelog

## 0.1.0

- First version
- Node *Clockodo* with the resources Clock, Time Entry, Customer, Project, Subproject, Service, Lump Sum Service, Absence, Team, Co-Worker, Work Time, Co-Worker Report and API Request
- Clock: start (also backdated), stop, change start time, get running; stop and change work on the running entry when no ID is given
- Time entries: time, lump sum value and lump sum service entries; Get Many for a period with filters and optional names and revenue
- Projects and subprojects with budget (hours or money, soft or hard), start date, deadline, complete and reopen
- Absences per year with filters for co-worker, team, status and type
- Node *Clockodo Trigger*: 47 Clockodo webhook events with token check, validation secret and optional loading of the current record
- Credentials *Clockodo API* (email and API key) and *Clockodo OAuth2 API* (authorization code with PKCE)
- Rate-limited requests (HTTP 429) are retried
- Node and credential icons use the official Clockodo logo
