# Submission Checklist

Use this checklist before the final demo for the BTL AI System Engineering project.

## Required items

- GitHub repository is private and all team members are collaborators.
- Instructor GitHub accounts have read access.
- `README.md` includes architecture, services, environment variables, and run commands.
- `.env.example` contains non-secret placeholders only.
- Docker Compose starts the full system with:

```bash
docker compose up -d --build
```

- Frontend user UI works at `http://localhost`.
- Real-time monitor works at `http://localhost/live`.
- Admin UI works at `http://localhost/admin`.
- API docs work at `http://localhost:8000/docs`.
- MinIO console works at `http://localhost:9001`.
- Prometheus works at `http://localhost:9090`.
- Grafana works at `http://localhost:3000`.

## Docker Hub

Create Docker Hub access token and add these GitHub repository secrets:

- `DOCKERHUB_USERNAME`
- `DOCKERHUB_TOKEN`

The workflow `.github/workflows/docker-ci.yml` builds and pushes:

- `DOCKERHUB_USERNAME/license_plate_group5:backend`
- `DOCKERHUB_USERNAME/license_plate_group5:frontend`

To run from pushed images, set:

```env
DOCKERHUB_NAMESPACE=DOCKERHUB_USERNAME
IMAGE_TAG=latest
```

Then run:

```bash
docker compose pull
docker compose up -d
```

## Demo script

1. Open `http://localhost/live`, start webcam mode, and show live plate detection overlay.
2. Open `http://localhost`, upload `test_image/3.jpg`, and show async queue status.
3. Show detected plate, confidence, owner status, and fuzzy suggestions if the plate is unknown.
4. Open `http://localhost/admin`, log in, show history, filter history, and open the stored MinIO image.
5. Add a new owner, then upload or query that plate again to show `known` status.
6. Open `http://localhost:9001` and show original/crop images in the `license-plates` bucket.
7. Open `http://localhost:3000` and show both dashboards:
   - `Plate Recognition Monitoring`
   - `Plate Recognition Business`
8. Open `http://localhost:9090` and query:

```promql
license_plate_detection_jobs_total
license_plate_detection_queue_depth
```

## Video evidence

Record a 3-5 minute video showing:

- Docker Compose startup.
- Live camera page.
- Upload detection page.
- Admin owner/history page.
- MinIO stored image.
- Grafana monitoring and business dashboard.
- GitHub Actions workflow and Docker Hub images.
