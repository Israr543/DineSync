# Routes and JSON API

Public pages are /, /pricing, /login and /dine/{opaqueToken}. /demo redirects to the fictional branch's table 10 when enabled. Staff pages are /staff/waiter, /staff/kitchen, /dashboard and /admin. /live checks the process. /health queries PostgreSQL and returns the version. /metrics exports Prometheus text. Protect metrics at the network boundary.

Use same-origin JSON POST with Content-Type application/json. The browser supplies Origin and HttpOnly cookies. Every response under /api is private and non-cacheable. Errors have an error string with status 400 for malformed requests, 401 for missing authentication, 403 for denied access, 404 for missing routes, 409 for state conflicts, 413 for a large body, 422 for validation or 429 for throttling.

| Request under /api | Input and result |
| --- | --- |
| POST demo | name, restaurant, email. Stores a lead |
| POST login, logout, password | email and password, empty object, or current and next. A temporary password must be changed |
| POST guest/join or guest/fresh | qr query parameter. Join the table's active visit, or start again after closure |
| GET guest/menu or guest/poll | qr and visit cookie. Full catalogue or lighter visit snapshot |
| POST guest/order | qr, UUID key, notes, lines of dish id, quantity, choice IDs in choices and notes |
| POST guest/request | qr, type Water, Cutlery, Tissues, Assistance, Extras, Cleaning or Bill. Optional method CASH, CARD or DIGITAL |
| POST guest/feedback | qr, overall, food, service from 1 to 5, optional comment. One per paid visit |
| GET staff/floor, staff/kitchen, staff/menu | Optional branch query, defaults to first active membership. Returns authorized board or menu |
| POST staff/open, manual, close | branch query, tableId, visitId except when opening. Manual ordering also takes the guest order fields |
| POST staff/stage or staff/item | branch, tableId, visitId, orderId. Send status and optional rejection reason or itemId |
| POST staff/service, bill, settle | Scope as above with requestId for acknowledgement/resolution, method for bill or existing bill for payment |
| GET manage/workspace | Branch memberships, menu, occupancy, subscription, feedback and permitted staff |
| GET manage/report, advanced | branch, from and to as inclusive YYYY-MM-DD dates within 366 days. Premium gates advanced results |
| GET manage/orders or manage/csv | Same range plus q, status, table and page. 15 rows per page or up to 5,000 CSV rows |
| GET manage/qr | branch and table id. Returns a 720px PNG using APP_URL |
| POST manage/category, removeCategory, dish, archive, table | branch plus validated entity fields and optional id for edits. Image is a catalogue index |
| POST manage/settings, staff, branch, upgrade | Owner access. Rates in basis points, scoped staff credentials, Premium branch creation or higher plan request |
| GET admin/platform | Platform account only. Tenants, subscriptions, usage totals and recent leads |
| POST admin/restaurant, activate, plan | Create with first owner and password, toggle restaurant active or update a branch plan and status |

Example order body after joining a table and retrieving real identifiers

```json
{"key":"e6eb594f-34f5-4421-a855-91b23ba43cd3","notes":"","lines":[{"id":"dish-id","quantity":1,"choices":["size-option-id"],"notes":"No onions"}]}
```

The permitted sequence is PENDING → CONFIRMED → PREPARING → READY → SERVED → COMPLETED. Rejection changes PENDING to CANCELLED and requires an explanation. Kitchen staff mark individual lines ready first. Only staff settlement closes a paid visit. No automatic payment follows a method choice.
