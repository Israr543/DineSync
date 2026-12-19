# For a fresh local cluster only. Do not replace an existing monitoring installation.
$ErrorActionPreference = 'Stop'
if ((kubectl config current-context) -ne 'docker-desktop') { throw 'Select the local docker-desktop context first' }
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo add grafana https://grafana.github.io/helm-charts
helm repo update
helm install prometheus prometheus-community/prometheus --namespace observability --create-namespace --version 27.11.0 --set alertmanager.enabled=false --set prometheus-pushgateway.enabled=false --wait
if ($LASTEXITCODE) { throw 'Check the Prometheus release' }
helm install loki grafana/loki-stack --namespace observability --version 2.10.3 --set promtail.enabled=true --set grafana.enabled=false --set loki.image.tag=2.9.10 --set promtail.image.tag=3.5.1 --wait
if ($LASTEXITCODE) { throw 'Check the Loki release' }
