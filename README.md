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

## Deploy on OpenShift (Helm)

The chart at [`helm/ocp-virt-wizard`](helm/ocp-virt-wizard) creates a PVC, Deployment, Service, and edge Route. Plans persist on the PVC mounted at `/data`.

**Prerequisites:** `oc` logged in, and Helm 3. Create (or choose) a project first:

```bash
oc new-project ocp-virt-wizard
# or: oc project <existing-project>
```

Pick a StorageClass and apps domain for your cluster:

```bash
oc get storageclass
oc get ingresses.config.openshift.io cluster -o jsonpath='{.spec.domain}{"\n"}'
```

**Install / upgrade** from the repo root:

```bash
helm upgrade --install ocp-virt-wizard ./helm/ocp-virt-wizard \
  --namespace ocp-virt-wizard \
  --set persistence.storageClass=ocs-storagecluster-ceph-rbd \
  --set persistence.size=1Gi \
  --set image.tag=latest \
  --set route.host=ocp-virt-wizard.apps.example.com
```

Useful overrides:

| Value | Default | Notes |
| --- | --- | --- |
| `persistence.storageClass` | _(empty)_ | Cluster default StorageClass if unset |
| `persistence.size` | `1Gi` | PVC size |
| `image.repository` | `quay.io/tomsmart42/ocp-virt-wizard` | |
| `image.tag` | `latest` | Prefer a SHA or release tag in shared clusters |
| `route.host` | _(empty)_ | Router assigns a hostname if unset |
| `route.enabled` | `true` | Set `false` to skip the Route |

**Check status:**

```bash
oc -n ocp-virt-wizard get pvc,deploy,svc,route,pods
oc -n ocp-virt-wizard rollout status deployment/ocp-virt-wizard
```

Open the Route host over HTTPS (edge TLS with HTTP redirect).

**Uninstall:**

```bash
helm uninstall ocp-virt-wizard --namespace ocp-virt-wizard
```

A static all-in-one manifest remains at [`openshift/planner.yaml`](openshift/planner.yaml) if you prefer `oc apply` over Helm.
