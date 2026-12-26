# MediTriage | Incident dashboard

A React prototype for tracking incidents across operator, doctor and administrator views. The interface includes an incident queue, a call panel, drone status and a panel for results from an external triage service.

## Follow a simulated incident

~~~mermaid
flowchart TD
  A[Operator dashboard] --> B[Triage service]
  B --> C[External model API]
  C --> B
  B --> D[Firebase Realtime Database]
  D --> E[Doctor dashboard]
~~~

| View | What to inspect |
| --- | --- |
| [Operator](src/pages/OperatorDashboard.jsx) | Incident handling and drone assignments |
| [Doctor](src/pages/DoctorDashboard.jsx) | Call context and model results |
| [Administrator](src/pages/AdminDashboard.jsx) | Fleet status, incident logs and users |

The [service adapter](src/services/triageService.js) writes model results and transcripts under the same incident ID. This gives the dashboards a shared reference for each simulated call.

## Run locally

1. Install Node.js and run `npm install`.
2. Create an ignored `.env.local` file. Set `VITE_FIREBASE_CONFIG` to the one-line JSON web configuration for an isolated Firebase test project with Authentication, Firestore and Realtime Database. Use synthetic records only. Vite bundles client settings into browser code. Never put server credentials there.
3. Run `npm run dev` and open the local address printed by Vite.

The triage API and Firebase backend are separate dependencies. The chat request targets a local backend route that is not included. Keep provider secrets on the server. The dashboard is a student prototype and has not been validated for clinical or emergency use.

## Deployment limits

Use the interface with fictional data only. The routes are presentation views. Configure and test backend access rules separately before connecting any shared database. There is no live emergency dispatch.
