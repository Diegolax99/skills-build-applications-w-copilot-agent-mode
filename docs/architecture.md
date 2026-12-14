# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |

## Implementation decisions

- Presentation tier decision: Implement route-specific React components with `src/api/client.ts` for URL construction and fetch behavior. Each capability will manage loading, success, empty, and error states; loading and error text must be exposed through accessible `role="status"` and `role="alert"` elements.
- Logic tier decision: Keep Express routes thin and put validation and business operations in `src/services/octofitService.ts`. Routes should translate service/domain errors into deliberate 4xx responses and avoid exposing database cast or server errors.
- Data tier decision: Define required fields and valid references in Mongoose schemas under `src/models`. Keep seed records stable and idempotent with upserts, preserving unrelated application data and moving existing demo users when their team fixture changes.
- Activity tracking approach: `createActivity` will validate `userId`, `teamId`, `type`, and `minutes`, verify that both IDs are well formed and refer to existing documents, then compute positive points and set `occurredAt`. `listActivities` will read the stored records; malformed or missing references will return a 4xx rather than a cast error or 500.
- Team management approach: `createTeam` will require a non-empty `name`, keep the submitted `mascot`, optionally accept members, and create the team before returning its stored representation. `listTeams` will expose team names, mascots, and members. Missing names will return `400`.
- Leaderboard approach: Aggregate activity `points` by team, join the team name, sort totals descending, and assign a 1-based rank in descending order. Teams with no activities may remain absent, while every returned entry contains `teamName`, `totalPoints`, and `rank`.
- Workout suggestions approach: Resolve the user case-insensitively by email, return `404` for unknown users, and determine the first suggestion from the user's fitness goal or recent activity focus. Return matching workout records with an explanatory `reason`, prioritizing goal/activity matches over arbitrary workouts.

## Test plan

Run the smallest relevant test after each tier implementation, then run both builds and the full exercise validation.

- Data-tier command: `npm run test:data --prefix octofit-tracker/backend`
  - Verifies required Mongoose fields for users, teams, activities, and workouts.
  - Verifies team member defaults and ObjectId handling.
  - Verifies stable, idempotent seeding while retaining unrelated records and reconciling an existing demo user's team membership.
  - A failure for a missing `validateSync` error means the corresponding Mongoose schema contract is incomplete; a seeding failure means fixture upserts or membership reconciliation is not preserving the expected data.
- API command: `npm run test:api --prefix octofit-tracker/backend`
  - Verifies activity and team creation/listing, 4xx handling for invalid IDs or missing teams/users, leaderboard ordering, and workout matching.
  - The current `501` activity/team failures indicate unfinished service validation. An empty leaderboard means aggregation is not implemented, and a mismatched workout means suggestion ranking is not implemented.
- Frontend command: `npm test --prefix octofit-tracker/frontend`
  - Verifies API rendering plus accessible loading, empty, success, and error states for all four routes.
  - The current `Implementation pending` text and missing route data indicate that the starter `CapabilityCard` state is still unused; failures should be fixed by implementing the route components rather than weakening the tests.
- Backend build command: `npm run build --prefix octofit-tracker/backend`
  - Catches TypeScript and Mongoose service type errors after the data and API implementations.
- Frontend build command: `npm run build --prefix octofit-tracker/frontend`
  - Catches React, routing, API client, and TypeScript integration errors after presentation implementation.
- Exercise validation command: `node --test tests/exercise-validation.test.mjs`
  - Verifies repository workflow and exercise-structure contracts outside the application tier tests.
