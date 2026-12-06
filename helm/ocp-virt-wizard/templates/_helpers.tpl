{{/*
Expand the name of the chart.
*/}}
{{- define "ocp-virt-wizard.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Create a default fully qualified app name.
*/}}
{{- define "ocp-virt-wizard.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{/*
Create chart name and version as used by the chart label.
*/}}
{{- define "ocp-virt-wizard.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Common labels
*/}}
{{- define "ocp-virt-wizard.labels" -}}
helm.sh/chart: {{ include "ocp-virt-wizard.chart" . }}
{{ include "ocp-virt-wizard.selectorLabels" . }}
app.kubernetes.io/version: {{ .Values.image.tag | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
app.kubernetes.io/part-of: ocp-virt-wizard
{{- end }}

{{/*
Selector labels
*/}}
{{- define "ocp-virt-wizard.selectorLabels" -}}
app: {{ include "ocp-virt-wizard.name" . }}
app.kubernetes.io/name: {{ include "ocp-virt-wizard.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{/*
ServiceAccount name
*/}}
{{- define "ocp-virt-wizard.serviceAccountName" -}}
{{- if .Values.serviceAccount.create }}
{{- default (include "ocp-virt-wizard.fullname" .) .Values.serviceAccount.name }}
{{- else }}
{{- default "default" .Values.serviceAccount.name }}
{{- end }}
{{- end }}

{{/*
PVC name
*/}}
{{- define "ocp-virt-wizard.pvcName" -}}
{{- printf "%s-data" (include "ocp-virt-wizard.fullname" .) }}
{{- end }}
