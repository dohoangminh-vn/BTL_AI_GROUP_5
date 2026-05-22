# Test Results Template

Fill this table after running the final demo images. Keep screenshots in `docs/screenshots/` or attach them to the report.

| Case | Input | Expected | Actual plate | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| Clear car plate | `test_image/3.jpg` | Detect plate and owner lookup | TBD | TBD | Screenshot/API response |
| Clear motorbike plate | `test_image/bien_so.jpg` | Detect plate and owner lookup | TBD | TBD | Screenshot/API response |
| Unknown plate | Custom image or edited DB | `stranger` plus Qdrant suggestions if similar | TBD | TBD | Screenshot/API response |
| No plate | Non-vehicle image | `found=false` | N/A | TBD | Screenshot/API response |
| Live webcam | `/live` webcam | BBox overlay and WebSocket result | TBD | TBD | Demo video |
| Async queue | `/api/detect/async` | queued -> processing -> done | TBD | TBD | API response |
| Admin owner CRUD | `/admin` | add, edit, delete owner | N/A | TBD | Screenshot |
| Monitoring | Grafana | request/latency/queue/business panels update | N/A | TBD | Screenshot |

Recommended API checks:

```bash
curl http://localhost/health
curl http://localhost/api/owners
curl http://localhost/api/history?limit=5
```

Recommended Prometheus checks:

```promql
license_plate_detection_jobs_total
license_plate_detection_latency_seconds_count
license_plate_detection_queue_depth
```

Acceptance target for final submission:

- At least 10 representative plate images tested.
- At least 80% plate text match on demo images used in the report.
- No failed containers in `docker compose ps`.
- Frontend build and backend compile pass in GitHub Actions.
