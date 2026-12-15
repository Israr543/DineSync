# Relational model

PostgreSQL is authoritative. The [Prisma schema](../prisma/schema.prisma) and [first migration](../prisma/migrations/202612150001_initial/migration.sql) define keys, indexes and checks. Prisma timestamps represent UTC instants. The interface uses Pakistan time. Prices and payments are integer paisa. A basis point is 0.01 percent.

```mermaid
erDiagram
 Restaurant ||--o{ Branch : operates
 Restaurant ||--o{ RestaurantMembership : grants
 Branch ||--o{ RestaurantMembership : scopes
 User ||--o{ RestaurantMembership : holds
 User ||--o{ StaffSession : authenticates
 User ||--o{ AuditLog : performs
 Branch o|--o{ AuditLog : scopes
 Branch ||--|| Subscription : has
 SubscriptionPlan ||--o{ Subscription : defines
 Branch ||--o{ Table : contains
 Table ||--o{ DiningSession : hosts
 DiningSession ||--o{ GuestSession : authorizes
 Branch ||--o{ MenuCategory : offers
 MenuCategory ||--o{ MenuItem : groups
 MenuItem ||--o{ ModifierGroup : supports
 ModifierGroup ||--|{ ModifierOption : offers
 DiningSession ||--o{ Order : places
 Order ||--|{ OrderItem : includes
 MenuItem ||--o{ OrderItem : snapshots
 OrderItem ||--o{ OrderItemModifier : snapshots
 Order ||--|{ OrderStatusHistory : records
 DiningSession ||--o{ ServiceRequest : requests
 User o|--o{ ServiceRequest : handles
 DiningSession ||--o| Bill : combines
 Bill ||--o| Payment : settles
 User ||--o{ Payment : confirms
 DiningSession ||--o| Feedback : receives
```

DemoRequest records leads independently. RateLimit holds expiring hashed counters. The active-visit and open-request partial unique indexes are maintained in SQL. Keep them when generating future migrations. Serializable writes retry serialization and uniqueness races up to three times. A unique (visitId, key) identifies a guest submission. A unique bill per visit and payment per bill make settlement retries safe.

When a guest orders, menu selections must belong to the branch and to their modifier groups. The order stores a price inclusive of extras, a quantity, original names, category, selected modifier surcharges, fees and status history. A menu edit replaces the option catalogue. Old option identifiers must be reselected. Archiving retains foreign keys and receipt history.

Financial reporting recognizes non-refunded Payment.amount at settlement. Average order value divides that revenue by the number of completed orders on those bills. Category revenue excludes charges. Counts and timing metrics use order creation dates, so periods crossing midnight can differ from settlement counts. Session length and request resolution exclude unfinished work. Live occupancy and outstanding balances reflect the present time. Forecasting uses up to 56 calendar days ending yesterday, with zeros on missing days after the first order.
