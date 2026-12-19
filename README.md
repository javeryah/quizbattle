# ⚡ QuizBattle: live multiplayer quiz with a full DevOps pipeline

QuizBattle is a real-time quiz game, similar to Kahoot. A host puts a quiz on the projector, and players join from their phones with a 6-digit PIN. Faster correct answers earn more points, with bonuses for answer streaks, and a live leaderboard updates after every question.

The app is the vehicle. **The real project is the DevOps lifecycle around it**: version control, containers, Kubernetes, Infrastructure as Code, configuration management, CI/CD, automated testing, monitoring and security scanning. Everything runs on AWS EC2.

| Layer | Technology |
|---|---|
| Frontend | React 19 + Vite, served by nginx (non-root container) |
| Backend | Node.js 22, Express REST API + Socket.IO websockets |
| Database | PostgreSQL 16 (quizzes, questions, results) |
| Live state | Redis 7 (shared game state + Socket.IO pub/sub across pods) |

<p>
  <img src="docs/screenshots/lobby.png" width="49%" alt="Host lobby with game PIN">
  <img src="docs/screenshots/reveal.png" width="49%" alt="Answer reveal with leaderboard">
</p>
<p>
  <img src="docs/screenshots/home.png" width="49%" alt="Home page">
  <img src="docs/screenshots/phone-q.png" width="20%" alt="Player answering on phone">
  <img src="docs/screenshots/phone-result.png" width="20%" alt="Player result on phone">
</p>

---

## DevOps checklist

| # | Requirement | Tool used | Where in the repo |
|---|---|---|---|
| 1 | Version control | **Git + GitHub** (feature branches, PRs, webhook) | whole repo, `.gitignore` |
| 2 | Containerization | **Docker** multi-stage builds, non-root users, healthchecks, Docker Compose | `backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.yml` |
| 3 | Orchestration | **Kubernetes (k3s)**: Deployments, StatefulSet + PVC, Services, Ingress, Secrets, HPA autoscaling, probes, rolling updates | `k8s/` |
| 4a | Infrastructure as Code | **Terraform**: EC2 instances, security groups, Elastic IPs, key pair, generated Ansible inventory | `terraform/` |
| 4b | Configuration management | **Ansible**: installs Docker, Jenkins, SonarQube, Trivy, k3s, Helm, Prometheus/Grafana | `ansible/` |
| 5 | CI/CD | **Jenkins** declarative pipeline triggered by GitHub push | `Jenkinsfile` |
| 6 | Testing | **Node test runner** (39 unit/API tests) + **Playwright** E2E (8 tests, incl. a full 3-browser multiplayer game) | `backend/test/`, `e2e/` |
| 7 | Monitoring | **Prometheus + Grafana** (kube-prometheus-stack), custom app metrics, dashboard, alert rules | `backend/src/metrics.js`, `k8s/monitoring/` |
| 8 | Security | **SonarQube** (code quality + quality gate) **and Trivy** (image CVEs, IaC misconfig, secret scan) | `sonar-project.properties`, `Jenkinsfile` |

---

## Architecture

```mermaid
flowchart LR
  dev[Developer] -- git push --> gh[GitHub]
  gh -- webhook --> jenkins

  subgraph CI["EC2 #1: CI server"]
    jenkins[Jenkins] --> sonar[SonarQube]
    jenkins --> trivy[Trivy]
    jenkins --> docker[Docker build]
  end

  docker -- push --> hub[(Docker Hub)]
  jenkins -- kubectl apply --> k3s

  subgraph APP["EC2 #2: app server (k3s Kubernetes)"]
    ingress[Traefik Ingress :80] --> fe[frontend pods<br/>nginx + React]
    fe -- /api, /socket.io --> be[backend pods x2-5<br/>Node + Socket.IO]
    be --> pg[(PostgreSQL<br/>StatefulSet + PVC)]
    be --> redis[(Redis)]
    prom[Prometheus] -- scrape /metrics --> be
    graf[Grafana :30300] --> prom
  end

  hub -- pull images --> k3s((k3s))
  players[Phones & projector] --> ingress
  tf[Terraform] -. creates .-> CI & APP
  ans[Ansible] -. configures .-> CI & APP
```

### Pipeline stages

```
Checkout → Unit tests (backend) ∥ Build (frontend) → SonarQube analysis → Quality Gate
→ Docker build (2 images) → Trivy scan (CVE + IaC + secrets) → Push to Docker Hub
→ Deploy to k3s (rolling update) → Playwright E2E against the live URL → auto-rollback on failure
```

---

## Quick start (on your laptop)

```bash
docker compose up --build
# open http://localhost:8080
```

Or without Docker (needs Node 22, PostgreSQL and Redis running locally):

```bash
cd backend && npm install && npm run dev      # API on :4000
cd frontend && npm install && npm run dev     # UI on :5173
```

Run the tests:

```bash
cd backend && npm test                                   # unit + API tests with coverage
cd e2e && npm install && npx playwright install chromium
BASE_URL=http://localhost:8080 npx playwright test       # end-to-end
```

## Deploying to AWS

Follow **[docs/SETUP-GUIDE.md](docs/SETUP-GUIDE.md)**. It goes step by step from zero to a working pipeline.

In short:

```bash
cd terraform && terraform init && terraform apply     # 2 EC2 servers
cd ../ansible && ansible-playbook site.yml            # installs everything
# then: configure Jenkins + SonarQube (one-time, in the browser), push code → pipeline deploys
```

## Project structure

```
quizbattle/
├── backend/            Node.js API + Socket.IO game server, unit tests, Dockerfile
├── frontend/           React app, nginx config, Dockerfile
├── e2e/                Playwright end-to-end tests
├── k8s/                Kubernetes manifests (+ monitoring/ for Prometheus & Grafana)
├── terraform/          AWS infrastructure (EC2, security groups, EIPs)
├── ansible/            Server configuration playbooks
├── docs/               Setup guide + viva preparation
├── Jenkinsfile         CI/CD pipeline
├── sonar-project.properties
└── docker-compose.yml  Local development
```

## App features

- 4 built-in quizzes (DevOps Basics, Pakistan GK, Cricket, Tech) + **create your own** quiz in the UI
- Real-time lobby, countdown timer, live answer counter, answer-distribution chart
- **QR code** in the lobby: players scan it to join, no typing
- **Emoji reactions** 🔥😂👏 sent from phones float up on the projector screen
- **5 colour themes** (Slate, Party, Ocean, Sunset, Light) and **sound on/off**, remembered per browser
- **Confetti + sound effects** for correct answers and the final podium
- Speed-based scoring (500–1000 pts) + streak bonus 🔥
- Host and players can refresh or reconnect without losing their game
- Podium screen; results saved to PostgreSQL → all-time leaderboard
- Horizontally scalable: game state in Redis, Socket.IO Redis adapter, websocket-only transport (no sticky sessions)

## Custom Prometheus metrics

| Metric | Meaning |
|---|---|
| `quizbattle_connected_players` | players connected right now (per pod) |
| `quizbattle_active_games` | live games (global, from Redis) |
| `quizbattle_games_created_total` / `_finished_total` | game counters |
| `quizbattle_players_joined_total` | total joins |
| `quizbattle_answers_total{result}` | correct / wrong / missed answers |
| `quizbattle_reactions_total{emoji}` | emoji reactions sent by players |
| `http_request_duration_seconds` | API latency histogram by route and status |
