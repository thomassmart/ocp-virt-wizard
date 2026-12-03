# OpenShift Virt Wizard

Interactive PatternFly planner for designing a bare-metal OpenShift Virtualization engagement. Walk architecture-ordered sections (platform → topology → hardware → networking → storage → identity → install → virt → observability), then export an LLD, site prerequisites, configuration YAML, and architecture diagrams.

## Get started

**Run the published image** (plans persist under `./data`):

```bash
mkdir -p data/plans
podman run --rm -p 8080:8080 -v ./data:/data:Z quay.io/tomsmart42/ocp-virt-wizard:latest
```

Open http://127.0.0.1:8080/

**Local build with Compose:**

```bash
mkdir -p data/plans
podman compose up -d --build
```

**Develop with npm** (Node.js 22+):

```bash
npm install
npm run dev
```

- UI: http://localhost:5173  
- API: http://localhost:8080  

```bash
npm test
npm run build
```

Images publish from GitHub Actions to [`quay.io/tomsmart42/ocp-virt-wizard`](https://quay.io/repository/tomsmart42/ocp-virt-wizard) on pushes to `main` and on git tags (`latest`, short SHA, and tag name). Multi-arch: `linux/amd64` and `linux/arm64`.
