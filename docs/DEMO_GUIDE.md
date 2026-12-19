# Evaluation walkthrough

Use [local Kubernetes](http://localhost:31080) with Docker Desktop running, or use port 3000 for Compose. All five roles use the private DEMO_PASSWORD generated in .env. Separate profiles prevent a second staff login from replacing the first. Separate tabs within a single private profile still share staff cookies.

1. Open /dashboard as owner. Select F-7, Islamabad and Today. Note settled revenue. Under Tables & QR choose an available table, open its manual link in a separate guest window and download the PNG. The /demo shortcut opens Table 10 at the same branch. Localhost QR codes require the same computer. For a phone use a reachable LAN origin in APP_URL and regenerate the tent.
2. Sign into /staff/waiter and /staff/kitchen in two separate profiles. Select the same branch. Use fullscreen in the kitchen. Other visible tickets are fictional seeded visits.
3. On the guest menu search for Double smash. Select Large, Fries, one portion and enter No onions. The subtotal is PKR 1,320. With the seeded 5% tax and 3% service charge the bill is PKR 1,425.60. Submit the cart. Ask for water through Help.
4. On the floor, acknowledge and resolve water. Select the table and confirm its pending order. Start preparation in the kitchen. Wait up to four seconds for the active guest tab to show Preparing. Mark the dish ready, then the whole order. Have the waiter mark it served.
5. In Bill split between two diners, choose Card (simulated) and request the bill. Verify the outstanding amount before confirming payment on the floor. No real payment is sent. The guest now has a receipt and feedback form. Submit ratings, then verify owner revenue and Feedback. Review demand forecasts, order history and a receipt.
6. Submit a request from the marketing page. View it at /admin. Use a separate demo branch for any subscription or suspension experiments. Restore Premium and ACTIVE afterwards.

## Graded live verification

The project starts at v1.0.0. Keep the initial version until the scheduled demonstration. Prepare an independent reviewer and confirm CI, public image visibility and the delivery pod in advance. Record a single continuous 3–5 minute screen capture. Hide passwords, tokens and the .env file.

- 0:00–0:55 show the product, current version in /health, a guest order and a kitchen ticket.
- 0:55–1:30 on a feature branch change src/config/version.ts to v1.0.1 - Live Change Verified. Submit the PR for review. Merge only after the required checks and approval.
- 1:30–3:30 follow Actions through quality, scan, image publish and release. Watch the local delivery log and kubectl rollout status. Keep refreshing the live health URL during the rolling update.
- 3:30–5:00 show the new version in the footer and /health. Refresh Grafana and demonstrate live requests and Loki logs. If the actual pipeline is slower, agree timing with the evaluator. Do not splice footage or claim success from a local version edit.

The public repository, working live endpoint, dashboard JSON with screenshot or dashboard URL, architecture diagram, video and contribution record are separate submission items. A localhost endpoint requires the evaluator to be present on this machine.
