# Tennis Ladder Site (Shared Data)

Basic no-auth tennis ladder tracker with a tiny backend + SQLite DB.

## What changed
- Frontend now talks to API endpoints (`/api/*`)
- Backend is `Express` (`server.js`)
- Data is stored centrally in `SQLite` (`data.sqlite`)

## Local run
1. Install dependencies:

```bash
cd /Users/dyl5051/Desktop/tennis-ladder-site
npm install
```

2. Start server:

```bash
npm start
```

3. Open:

`http://localhost:8080`

## Permanent hosting (minimal)
Use **Railway** with a persistent volume.

1. Push this folder to GitHub.
2. In Railway, create a new project from that GitHub repo.
3. Add a **Volume** mounted to `/data`.
4. Add env var:

`DB_PATH=/data/data.sqlite`

5. Deploy. Railway will run `npm start` and keep the app online.

## API
- `GET /api/state`
- `POST /api/participants` `{ "name": "Player" }`
- `DELETE /api/participants/:id`
- `POST /api/matches` `{ "winnerId": 1, "loserId": 2, "score": "6-4, 6-3" }`
- `DELETE /api/matches/:id`
